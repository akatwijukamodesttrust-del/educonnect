-- 0001_profiles_roles.sql
-- Identity foundation: profiles, roles, user_roles, with RLS.

-- Roles: fixed catalogue. Clients can read it, never write it.
create table public.roles (
  code text primary key,
  label text not null,
  created_at timestamptz not null default now()
);

insert into public.roles (code, label) values
  ('general', 'General user'),
  ('teacher', 'Teacher'),
  ('tutor', 'Tutor'),
  ('student', 'Student or learner'),
  ('parent', 'Parent or guardian'),
  ('education_professional', 'Education professional'),
  ('intern', 'Student teacher or intern'),
  ('content_creator', 'Education content creator'),
  ('researcher', 'Researcher'),
  ('business', 'Business or supplier'),
  ('school', 'School or institution'),
  ('admin', 'Administrator')
on conflict (code) do nothing;

-- Profiles: one row per auth user. Id is the Supabase Auth UUID.
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique check (username ~ '^[a-z0-9_]{3,30}$'),
  full_name text check (char_length(full_name) <= 120),
  bio text check (char_length(bio) <= 1000),
  account_status text not null default 'active'
    check (account_status in ('active', 'suspended', 'deleted')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Many-to-many: one account can hold several roles.
create table public.user_roles (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null references public.roles(code) on delete restrict,
  assigned_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

create index user_roles_role_code_idx on public.user_roles(role_code);

-- Keep updated_at current.
create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- On sign-up, create the profile and give the default 'general' role.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id) values (new.id);
  insert into public.user_roles (user_id, role_code) values (new.id, 'general');
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Column-level privileges: users can edit only their own safe fields.
-- They cannot change account_status, and they cannot touch user_roles.
revoke all on public.roles from anon, authenticated;
revoke all on public.profiles from anon, authenticated;
revoke all on public.user_roles from anon, authenticated;

grant select on public.roles to anon, authenticated;
grant select on public.profiles to anon, authenticated;
grant update (username, full_name, bio) on public.profiles to authenticated;
grant select on public.user_roles to authenticated;

alter table public.roles enable row level security;
alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;

create policy "roles are readable by everyone"
  on public.roles for select
  to anon, authenticated
  using (true);

create policy "active profiles are public"
  on public.profiles for select
  to anon, authenticated
  using (account_status = 'active');

create policy "users update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "users read their own roles"
  on public.user_roles for select
  to authenticated
  using (auth.uid() = user_id);