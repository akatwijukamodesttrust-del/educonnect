-- 0005_guardian_links.sql
-- Guardian link flow: a learner creates a code, a parent requests a link with it,
-- and an admin confirms or rejects the request. Only a confirmed link lifts restrictions.

-- 1. Link codes: stored as SHA-256 hashes, single use, 24-hour expiry
create table public.guardian_link_codes (
  id uuid primary key default gen_random_uuid(),
  learner_id uuid not null references public.profiles(id) on delete cascade,
  code_hash text not null unique,
  expires_at timestamptz not null,
  used_at timestamptz,
  created_at timestamptz not null default now()
);

create index guardian_link_codes_learner_idx on public.guardian_link_codes(learner_id);

-- 2. Audit log for every admin decision
create table public.admin_actions (
  id bigint primary key generated always as identity,
  admin_id uuid not null references public.profiles(id) on delete restrict,
  action text not null,
  guardian_id uuid references public.profiles(id) on delete set null,
  learner_id uuid references public.profiles(id) on delete set null,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index admin_actions_created_idx on public.admin_actions(created_at desc);

-- No client access to either table. All reads and writes go through the functions below.
alter table public.guardian_link_codes enable row level security;
alter table public.admin_actions enable row level security;
revoke all on public.guardian_link_codes, public.admin_actions from anon, authenticated;

-- 3. Role helper (internal use only)
create or replace function public.has_role(p_user uuid, p_role text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_roles
    where user_id = p_user and role_code = p_role
  );
$$;

-- 4. Learner creates a code. Any earlier unused code is retired, so only the newest works.
create or replace function public.create_guardian_link_code()
returns table (link_code text, link_expires_at timestamptz)
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  raw_bytes bytea;
  random_number bigint;
  new_code text;
  new_expiry timestamptz := now() + interval '24 hours';
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if not public.has_role(uid, 'student') then
    raise exception 'Only learner accounts can create a link code';
  end if;

  if not exists (select 1 from public.user_private up where up.user_id = uid and up.is_minor) then
    raise exception 'Only learner accounts under 18 need a guardian link';
  end if;

  update public.guardian_link_codes
     set expires_at = now()
   where learner_id = uid and used_at is null and expires_at > now();

  raw_bytes := extensions.gen_random_bytes(4);
  random_number := (get_byte(raw_bytes, 0)::bigint * 16777216
                  + get_byte(raw_bytes, 1) * 65536
                  + get_byte(raw_bytes, 2) * 256
                  + get_byte(raw_bytes, 3)) % 1000000;
  new_code := lpad(random_number::text, 6, '0');

  insert into public.guardian_link_codes (learner_id, code_hash, expires_at)
  values (uid, encode(extensions.digest(new_code, 'sha256'), 'hex'), new_expiry);

  return query select new_code, new_expiry;
end;
$$;

-- 5. Parent uses a code. Creates a pending link for admin review.
create or replace function public.request_guardian_link(p_code text)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  code_row public.guardian_link_codes%rowtype;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if not public.has_role(uid, 'parent') then
    raise exception 'Only parent or guardian accounts can link a learner';
  end if;

  if p_code is null or p_code !~ '^[0-9]{6}$' then
    raise exception 'Enter the 6-digit code';
  end if;

  select * into code_row
    from public.guardian_link_codes
   where code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex')
     and used_at is null
     and expires_at > now()
   for update;

  if not found then
    raise exception 'That code is invalid or has expired';
  end if;

  if code_row.learner_id = uid then
    raise exception 'You cannot link your own account';
  end if;

  insert into public.guardian_links (guardian_id, learner_id, status)
  values (uid, code_row.learner_id, 'pending')
  on conflict (guardian_id, learner_id) do update
    set status = 'pending'
    where guardian_links.status = 'revoked';

  update public.guardian_link_codes
     set used_at = now()
   where id = code_row.id;
end;
$$;

-- 6. Admin confirms or rejects a pending link. Every decision is logged.
create or replace function public.respond_guardian_link(
  p_guardian_id uuid,
  p_learner_id uuid,
  p_accept boolean
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  new_status text := case when p_accept then 'confirmed' else 'revoked' end;
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can review guardian links' using errcode = '42501';
  end if;

  update public.guardian_links
     set status = new_status
   where guardian_id = p_guardian_id
     and learner_id = p_learner_id
     and status = 'pending';

  if not found then
    raise exception 'No pending link matches this request';
  end if;

  insert into public.admin_actions (admin_id, action, guardian_id, learner_id, details)
  values (
    uid,
    case when p_accept then 'guardian_link_confirmed' else 'guardian_link_rejected' end,
    p_guardian_id,
    p_learner_id,
    jsonb_build_object('new_status', new_status)
  );
end;
$$;

-- 7. Admin queue: pending links with names and emails for review.
create or replace function public.list_pending_guardian_links()
returns table (
  guardian_id uuid,
  guardian_email text,
  learner_id uuid,
  learner_name text,
  requested_at timestamptz
)
language plpgsql
security definer
set search_path = public, auth
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only administrators can view this queue' using errcode = '42501';
  end if;

  return query
    select gl.guardian_id,
           u.email::text,
           gl.learner_id,
           p.full_name,
           gl.created_at
      from public.guardian_links gl
      join auth.users u on u.id = gl.guardian_id
      join public.profiles p on p.id = gl.learner_id
     where gl.status = 'pending'
     order by gl.created_at;
end;
$$;

-- 8. Restriction check for future messaging and search policies.
-- True for a learner under 18 until a confirmed guardian link exists.
create or replace function public.is_restricted_minor(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_private up
    where up.user_id = p_user and up.is_minor
  )
  and not exists (
    select 1 from public.guardian_links gl
    where gl.learner_id = p_user and gl.status = 'confirmed'
  );
$$;

-- 9. Grants: only the intended functions are callable by signed-in users.
revoke all on function public.has_role(uuid, text) from public, anon, authenticated;
revoke all on function public.create_guardian_link_code() from public, anon;
revoke all on function public.request_guardian_link(text) from public, anon;
revoke all on function public.respond_guardian_link(uuid, uuid, boolean) from public, anon;
revoke all on function public.list_pending_guardian_links() from public, anon;
revoke all on function public.is_restricted_minor(uuid) from public, anon;

grant execute on function public.create_guardian_link_code() to authenticated;
grant execute on function public.request_guardian_link(text) to authenticated;
grant execute on function public.respond_guardian_link(uuid, uuid, boolean) to authenticated;
grant execute on function public.list_pending_guardian_links() to authenticated;
grant execute on function public.is_restricted_minor(uuid) to authenticated;