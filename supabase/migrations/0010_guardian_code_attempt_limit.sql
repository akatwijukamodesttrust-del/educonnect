-- 0010_guardian_code_attempt_limit.sql
-- Limits guesses of guardian link codes per account.
-- Wrong codes are recorded and returned as a result (not raised), because an
-- exception would roll back the record of the failed attempt.

create table public.guardian_link_attempts (
  id bigint primary key generated always as identity,
  user_id uuid not null references public.profiles(id) on delete cascade,
  succeeded boolean not null,
  created_at timestamptz not null default now()
);

create index guardian_link_attempts_user_idx
  on public.guardian_link_attempts(user_id, created_at desc);

alter table public.guardian_link_attempts enable row level security;
revoke all on public.guardian_link_attempts from anon, authenticated;

-- Return type changes from void to text, so the old function must be dropped.
drop function public.request_guardian_link(text);

create function public.request_guardian_link(p_code text)
returns text
language plpgsql
security definer
set search_path = public, extensions
as $$
declare
  uid uuid := auth.uid();
  code_row public.guardian_link_codes%rowtype;
  hour_fails int;
  day_fails int;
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

  -- Lock check: 5 failures in 1 hour, or 10 in 24 hours.
  select count(*) filter (where created_at > now() - interval '1 hour'),
         count(*)
    into hour_fails, day_fails
    from public.guardian_link_attempts
   where user_id = uid
     and not succeeded
     and created_at > now() - interval '24 hours';

  if hour_fails >= 5 or day_fails >= 10 then
    return 'locked';
  end if;

  select * into code_row
    from public.guardian_link_codes
   where code_hash = encode(extensions.digest(p_code, 'sha256'), 'hex')
     and used_at is null
     and expires_at > now()
   for update;

  if not found then
    insert into public.guardian_link_attempts (user_id, succeeded) values (uid, false);
    return 'invalid';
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

  insert into public.guardian_link_attempts (user_id, succeeded) values (uid, true);
  return 'ok';
end;
$$;

revoke all on function public.request_guardian_link(text) from public, anon;
grant execute on function public.request_guardian_link(text) to authenticated;