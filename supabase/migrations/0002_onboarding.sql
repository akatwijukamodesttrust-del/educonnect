-- 0002_onboarding.sql
-- Onboarding: roles, locations, private contact and minor status, role-specific profiles,
-- guardian links, and one transactional function that completes onboarding.

-- 1. New roles
insert into public.roles (code, label) values
  ('stationery_dealer', 'Stationery dealer'),
  ('lab_supplier', 'Lab supplies and lab specimen dealer'),
  ('school_transport', 'School transport provider'),
  ('study_trip_organizer', 'Study trip organiser'),
  ('school_mdd_coach', 'School MDD coach'),
  ('school_sports_coach', 'School sports coach'),
  ('career_expert', 'Career expert')
on conflict (code) do nothing;

-- 2. Locations: regions and districts
create table public.regions (
  id smallint primary key generated always as identity,
  name text not null unique
);

create table public.districts (
  id integer primary key generated always as identity,
  region_id smallint not null references public.regions(id) on delete restrict,
  name text not null,
  unique (region_id, name)
);

create index districts_region_idx on public.districts(region_id);

insert into public.regions (name) values ('Central'), ('Eastern'), ('Northern'), ('Western')
on conflict (name) do nothing;

-- Central region districts. Verify the full national list against UBOS, then add the others.
insert into public.districts (region_id, name)
select r.id, d.name
from public.regions r
join (values
  ('Kalangala'), ('Kampala'), ('Kiboga'), ('Luwero'), ('Lyantonde'), ('Masaka'),
  ('Mpigi'), ('Mubende'), ('Mukono'), ('Nakaseke'), ('Nakasongola'), ('Rakai'),
  ('Sembabule'), ('Wakiso')
) d(name) on true
where r.name = 'Central'
on conflict do nothing;

-- 3. Link profiles to a district and record when onboarding finished
alter table public.profiles
  add column district_id integer references public.districts(id) on delete set null,
  add column onboarding_completed_at timestamptz;

-- 4. Private account data (never publicly readable)
create table public.user_private (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  is_minor boolean not null,
  guardian_consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.user_contacts (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  phone text check (phone ~ '^\+?[0-9 ]{7,20}$'),
  whatsapp text check (whatsapp ~ '^\+?[0-9 ]{7,20}$'),
  share_with_connections boolean not null default false,
  updated_at timestamptz not null default now()
);

-- 5. Guardian links: a parent or guardian approved for a learner
create table public.guardian_links (
  guardian_id uuid not null references public.profiles(id) on delete cascade,
  learner_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'confirmed', 'revoked')),
  created_at timestamptz not null default now(),
  primary key (guardian_id, learner_id),
  check (guardian_id <> learner_id)
);

create index guardian_links_learner_idx on public.guardian_links(learner_id);

-- 6. Role-specific profiles
create table public.teacher_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  subjects text[] not null default '{}',
  qualifications text,
  years_experience smallint check (years_experience between 0 and 60),
  current_school text,
  employment_status text not null default 'open_to_employment'
    check (employment_status in ('open_to_employment', 'employed_open', 'employed_not_looking')),
  willing_to_relocate boolean not null default false,
  updated_at timestamptz not null default now()
);

create table public.tutor_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  subjects text[] not null default '{}',
  education_levels text[] not null default '{}',
  teaching_mode text not null check (teaching_mode in ('online', 'physical', 'both')),
  areas_served text,
  availability text,
  price_min integer check (price_min >= 0),
  price_max integer check (price_max >= price_min),
  updated_at timestamptz not null default now()
);

create table public.learner_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  education_level text not null,
  school_name text,
  subjects_of_interest text[] not null default '{}',
  learning_goals text,
  updated_at timestamptz not null default now()
);

create table public.intern_profiles (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  programme text not null,
  institution text not null,
  skills text[] not null default '{}',
  placement_district_ids integer[] not null default '{}',
  availability text,
  updated_at timestamptz not null default now()
);

-- Everything else (parent, dealers, transport, trip organiser, coaches, career expert, school, business)
-- is stored as a validated JSON object per role.
create table public.role_details (
  user_id uuid not null references public.profiles(id) on delete cascade,
  role_code text not null references public.roles(code) on delete restrict,
  details jsonb not null default '{}'::jsonb check (jsonb_typeof(details) = 'object'),
  updated_at timestamptz not null default now(),
  primary key (user_id, role_code)
);

-- 7. Lock down grants. Supabase grants new tables to anon and authenticated by default,
--    so revoke everything first, then grant back only what each table needs.
revoke all on public.regions, public.districts from anon, authenticated;
revoke all on public.user_private, public.user_contacts, public.guardian_links from anon, authenticated;
revoke all on public.teacher_profiles, public.tutor_profiles, public.learner_profiles,
  public.intern_profiles, public.role_details from anon, authenticated;

grant select on public.regions, public.districts to anon, authenticated;
grant select on public.teacher_profiles, public.tutor_profiles to anon, authenticated;
grant select on public.user_private, public.user_contacts, public.guardian_links,
  public.learner_profiles, public.intern_profiles, public.role_details to authenticated;

-- 8. Row Level Security
alter table public.regions enable row level security;
alter table public.districts enable row level security;
alter table public.user_private enable row level security;
alter table public.user_contacts enable row level security;
alter table public.guardian_links enable row level security;
alter table public.teacher_profiles enable row level security;
alter table public.tutor_profiles enable row level security;
alter table public.learner_profiles enable row level security;
alter table public.intern_profiles enable row level security;
alter table public.role_details enable row level security;

create policy "regions are public" on public.regions for select to anon, authenticated using (true);
create policy "districts are public" on public.districts for select to anon, authenticated using (true);

create policy "active teachers are public" on public.teacher_profiles for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.id = teacher_profiles.user_id and p.account_status = 'active'));

create policy "active tutors are public" on public.tutor_profiles for select to anon, authenticated
  using (exists (select 1 from public.profiles p where p.id = tutor_profiles.user_id and p.account_status = 'active'));

create policy "owners read private data" on public.user_private for select to authenticated
  using (auth.uid() = user_id);

create policy "owners read their contacts" on public.user_contacts for select to authenticated
  using (auth.uid() = user_id);

create policy "owners read their learner profile" on public.learner_profiles for select to authenticated
  using (auth.uid() = user_id);

create policy "owners read their intern profile" on public.intern_profiles for select to authenticated
  using (auth.uid() = user_id);

create policy "owners read their role details" on public.role_details for select to authenticated
  using (auth.uid() = user_id);

create policy "guardians and learners read their links" on public.guardian_links for select to authenticated
  using (auth.uid() in (guardian_id, learner_id));

-- No insert, update or delete policies on these tables. Writes happen only through complete_onboarding.

-- 9. The onboarding function: one transaction, runs with elevated rights,
--    but only for the signed-in user and only for allowed values.
create or replace function public.complete_onboarding(
  p_full_name text,
  p_district_id integer,
  p_is_minor boolean,
  p_phone text,
  p_whatsapp text,
  p_roles text[],
  p_role_data jsonb default '{}'::jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  minor_allowed_roles constant text[] := array['student'];
begin
  if uid is null then
    raise exception 'You must be signed in to complete onboarding' using errcode = '42501';
  end if;

  if (select onboarding_completed_at from public.profiles where id = uid) is not null then
    raise exception 'Onboarding is already complete';
  end if;

  if p_full_name is null or char_length(trim(p_full_name)) < 2 or char_length(p_full_name) > 120 then
    raise exception 'Full name must be between 2 and 120 characters';
  end if;

  if not exists (select 1 from public.districts where id = p_district_id) then
    raise exception 'Choose a valid district';
  end if;

  if p_roles is null or cardinality(p_roles) = 0 then
    raise exception 'Choose at least one role';
  end if;

  if exists (select 1 from unnest(p_roles) r where r not in (select code from public.roles)) then
    raise exception 'One or more roles are not valid';
  end if;

  if 'admin' = any(p_roles) then
    raise exception 'That role cannot be selected';
  end if;

  -- Learners under 18: only the student role, and no phone or WhatsApp stored.
  if p_is_minor then
    if exists (select 1 from unnest(p_roles) r where r <> all(minor_allowed_roles)) then
      raise exception 'Learners under 18 can only choose the student role';
    end if;
    p_phone := null;
    p_whatsapp := null;
  end if;

  update public.profiles
     set full_name = trim(p_full_name),
         district_id = p_district_id,
         onboarding_completed_at = now()
   where id = uid;

  insert into public.user_private (user_id, is_minor)
  values (uid, p_is_minor);

  insert into public.user_contacts (user_id, phone, whatsapp)
  values (
    uid,
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_whatsapp, '')), '')
  );

  insert into public.user_roles (user_id, role_code)
  select distinct uid, r from unnest(p_roles) r
  on conflict do nothing;

  if 'teacher' = any(p_roles) then
    insert into public.teacher_profiles (
      user_id, subjects, qualifications, years_experience, current_school,
      employment_status, willing_to_relocate
    ) values (
      uid,
      array(select jsonb_array_elements_text(coalesce(p_role_data->'teacher'->'subjects', '[]'::jsonb))),
      nullif(p_role_data->'teacher'->>'qualifications', ''),
      nullif(p_role_data->'teacher'->>'years_experience', '')::smallint,
      nullif(p_role_data->'teacher'->>'current_school', ''),
      coalesce(nullif(p_role_data->'teacher'->>'employment_status', ''), 'open_to_employment'),
      coalesce((p_role_data->'teacher'->>'willing_to_relocate')::boolean, false)
    );
  end if;

  if 'tutor' = any(p_roles) then
    insert into public.tutor_profiles (
      user_id, subjects, education_levels, teaching_mode, areas_served,
      availability, price_min, price_max
    ) values (
      uid,
      array(select jsonb_array_elements_text(coalesce(p_role_data->'tutor'->'subjects', '[]'::jsonb))),
      array(select jsonb_array_elements_text(coalesce(p_role_data->'tutor'->'education_levels', '[]'::jsonb))),
      coalesce(nullif(p_role_data->'tutor'->>'teaching_mode', ''), 'both'),
      nullif(p_role_data->'tutor'->>'areas_served', ''),
      nullif(p_role_data->'tutor'->>'availability', ''),
      nullif(p_role_data->'tutor'->>'price_min', '')::integer,
      nullif(p_role_data->'tutor'->>'price_max', '')::integer
    );
  end if;

  if 'student' = any(p_roles) then
    insert into public.learner_profiles (
      user_id, education_level, school_name, subjects_of_interest, learning_goals
    ) values (
      uid,
      coalesce(nullif(p_role_data->'student'->>'education_level', ''), 'not_stated'),
      nullif(p_role_data->'student'->>'school_name', ''),
      array(select jsonb_array_elements_text(coalesce(p_role_data->'student'->'subjects_of_interest', '[]'::jsonb))),
      nullif(p_role_data->'student'->>'learning_goals', '')
    );
  end if;

  if 'intern' = any(p_roles) then
    insert into public.intern_profiles (
      user_id, programme, institution, skills, placement_district_ids, availability
    ) values (
      uid,
      coalesce(nullif(p_role_data->'intern'->>'programme', ''), 'not_stated'),
      coalesce(nullif(p_role_data->'intern'->>'institution', ''), 'not_stated'),
      array(select jsonb_array_elements_text(coalesce(p_role_data->'intern'->'skills', '[]'::jsonb))),
      array(select (jsonb_array_elements_text(coalesce(p_role_data->'intern'->'placement_district_ids', '[]'::jsonb)))::integer),
      nullif(p_role_data->'intern'->>'availability', '')
    );
  end if;

  -- Roles stored as JSON objects: parent, dealers, transport, trip organiser, coaches, career expert, school, business.
  insert into public.role_details (user_id, role_code, details)
  select uid, r, coalesce(p_role_data->r, '{}'::jsonb)
  from unnest(p_roles) r
  where r not in ('general', 'teacher', 'tutor', 'student', 'intern')
  on conflict (user_id, role_code) do update
    set details = excluded.details, updated_at = now();
end;
$$;

revoke all on function public.complete_onboarding(text, integer, boolean, text, text, text[], jsonb) from public, anon;
grant execute on function public.complete_onboarding(text, integer, boolean, text, text, text[], jsonb) to authenticated;