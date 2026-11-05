-- 0006_messaging.sql
-- One-to-one messaging with the child-safety rules enforced in the database.
-- Also hides unconfirmed learners from public profile reads.

-- 1. Tables
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  pair_key text not null unique,
  created_at timestamptz not null default now(),
  last_message_at timestamptz
);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  last_read_at timestamptz,
  primary key (conversation_id, user_id)
);

create index conversation_members_user_idx on public.conversation_members(user_id);

create table public.messages (
  id bigint primary key generated always as identity,
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  created_at timestamptz not null default now(),
  hidden_at timestamptz
);

create index messages_conversation_idx on public.messages(conversation_id, created_at);

create table public.blocks (
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.message_reports (
  id bigint primary key generated always as identity,
  message_id bigint not null references public.messages(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (message_id, reporter_id)
);

-- 2. Helpers
create or replace function public.is_minor(p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select coalesce((select up.is_minor from public.user_private up where up.user_id = p_user), false);
$$;

create or replace function public.is_member(p_conversation uuid, p_user uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.conversation_members cm
    where cm.conversation_id = p_conversation and cm.user_id = p_user
  );
$$;

create or replace function public.is_blocked_between(a uuid, b uuid)
returns boolean
language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.blocks
    where (blocker_id = a and blocked_id = b) or (blocker_id = b and blocked_id = a)
  );
$$;

-- The core rule. Returns true only if a and b may exchange messages.
create or replace function public.can_contact(a uuid, b uuid)
returns boolean
language plpgsql stable security definer set search_path = public
as $$
declare
  a_minor boolean;
  b_minor boolean;
begin
  if a is null or b is null or a = b then return false; end if;
  if public.is_blocked_between(a, b) then return false; end if;

  -- Both accounts must be active and have completed onboarding.
  if not exists (select 1 from public.profiles where id = a and account_status = 'active') then return false; end if;
  if not exists (select 1 from public.profiles where id = b and account_status = 'active') then return false; end if;
  if not exists (select 1 from public.user_private where user_id = a) then return false; end if;
  if not exists (select 1 from public.user_private where user_id = b) then return false; end if;

  -- An unconfirmed learner under 18 cannot message anyone.
  if public.is_restricted_minor(a) or public.is_restricted_minor(b) then return false; end if;

  a_minor := public.is_minor(a);
  b_minor := public.is_minor(b);

  -- Two adults.
  if not a_minor and not b_minor then return true; end if;

  -- Two confirmed learners (both already passed the restriction check).
  if a_minor and b_minor then return true; end if;

  -- An adult may message a learner only if that adult is the learner's confirmed guardian.
  if a_minor then
    return exists (
      select 1 from public.guardian_links gl
      where gl.guardian_id = b and gl.learner_id = a and gl.status = 'confirmed'
    );
  end if;

  return exists (
    select 1 from public.guardian_links gl
    where gl.guardian_id = a and gl.learner_id = b and gl.status = 'confirmed'
  );
end;
$$;

-- 3. Row Level Security
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.blocks enable row level security;
alter table public.message_reports enable row level security;

revoke all on public.conversations, public.conversation_members, public.messages,
  public.blocks, public.message_reports from anon, authenticated;

grant select on public.conversations, public.conversation_members, public.messages, public.blocks
  to authenticated;

create policy "members read their conversations" on public.conversations
  for select to authenticated
  using (public.is_member(id, auth.uid()));

create policy "members read conversation membership" on public.conversation_members
  for select to authenticated
  using (public.is_member(conversation_id, auth.uid()));

create policy "members read visible messages" on public.messages
  for select to authenticated
  using (
    hidden_at is null
    and public.is_member(conversation_id, auth.uid())
    and not exists (
      select 1 from public.conversation_members cm
      where cm.conversation_id = messages.conversation_id
        and cm.user_id <> auth.uid()
        and public.is_blocked_between(auth.uid(), cm.user_id)
    )
  );

create policy "users read their own blocks" on public.blocks
  for select to authenticated
  using (auth.uid() = blocker_id);

-- message_reports has no client access. It is read and written only through functions.

-- 4. Profile privacy fix: unconfirmed learners are hidden from public reads.
drop policy if exists "active profiles are public" on public.profiles;

create policy "active unrestricted profiles are public" on public.profiles
  for select to anon, authenticated
  using (account_status = 'active' and not public.is_restricted_minor(id));

create policy "users read their own profile" on public.profiles
  for select to authenticated
  using (auth.uid() = id);

-- The profiles policy calls this function, so anonymous visitors need execute permission on it.
-- It returns only true or false for a given id.
grant execute on function public.is_restricted_minor(uuid) to anon;

-- 5. Functions for clients
create or replace function public.start_conversation(p_other uuid)
returns uuid
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_key text;
  v_id uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  -- The message is deliberately generic, so it does not reveal why contact is blocked.
  if not public.can_contact(uid, p_other) then
    raise exception 'You cannot message this user';
  end if;

  v_key := least(uid::text, p_other::text) || ':' || greatest(uid::text, p_other::text);

  select id into v_id from public.conversations where pair_key = v_key;

  if v_id is null then
    insert into public.conversations (pair_key) values (v_key) returning id into v_id;
    insert into public.conversation_members (conversation_id, user_id)
      values (v_id, uid), (v_id, p_other);
  end if;

  return v_id;
end;
$$;

create or replace function public.send_message(p_conversation uuid, p_body text)
returns bigint
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_body text;
  v_other uuid;
  v_id bigint;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if not public.is_member(p_conversation, uid) then
    raise exception 'Conversation not found' using errcode = '42501';
  end if;

  v_body := trim(coalesce(p_body, ''));
  if char_length(v_body) < 1 then
    raise exception 'Message cannot be empty';
  end if;
  if char_length(v_body) > 2000 then
    raise exception 'Messages can be up to 2000 characters';
  end if;

  select cm.user_id into v_other
    from public.conversation_members cm
   where cm.conversation_id = p_conversation and cm.user_id <> uid;

  -- Checked on every send, so a link revoked later still stops new messages.
  if v_other is null or not public.can_contact(uid, v_other) then
    raise exception 'You cannot message this user';
  end if;

  insert into public.messages (conversation_id, sender_id, body)
  values (p_conversation, uid, v_body)
  returning id into v_id;

  update public.conversations set last_message_at = now() where id = p_conversation;
  update public.conversation_members set last_read_at = now()
   where conversation_id = p_conversation and user_id = uid;

  return v_id;
end;
$$;

create or replace function public.mark_read(p_conversation uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_member(p_conversation, auth.uid()) then
    raise exception 'Conversation not found' using errcode = '42501';
  end if;

  update public.conversation_members set last_read_at = now()
   where conversation_id = p_conversation and user_id = auth.uid();
end;
$$;

create or replace function public.block_user(p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if p_user = auth.uid() then
    raise exception 'You cannot block yourself';
  end if;

  insert into public.blocks (blocker_id, blocked_id)
  values (auth.uid(), p_user)
  on conflict do nothing;
end;
$$;

create or replace function public.unblock_user(p_user uuid)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  delete from public.blocks where blocker_id = auth.uid() and blocked_id = p_user;
end;
$$;

create or replace function public.report_message(p_message bigint, p_reason text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_conversation uuid;
  v_sender uuid;
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  select m.conversation_id, m.sender_id into v_conversation, v_sender
    from public.messages m where m.id = p_message;

  if v_conversation is null or not public.is_member(v_conversation, uid) then
    raise exception 'Message not found';
  end if;
  if v_sender = uid then
    raise exception 'You cannot report your own message';
  end if;

  insert into public.message_reports (message_id, reporter_id, reason)
  values (p_message, uid, v_reason)
  on conflict (message_id, reporter_id) do nothing;
end;
$$;

-- 6. Admin functions
create or replace function public.list_open_message_reports()
returns table (
  report_id bigint,
  message_id bigint,
  conversation_id uuid,
  body text,
  sender_email text,
  reporter_email text,
  reason text,
  reported_at timestamptz
)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only administrators can view reports' using errcode = '42501';
  end if;

  return query
    select r.id, m.id, m.conversation_id, m.body,
           s.email::text, rep.email::text, r.reason, r.created_at
      from public.message_reports r
      join public.messages m on m.id = r.message_id
      join auth.users s on s.id = m.sender_id
      join auth.users rep on rep.id = r.reporter_id
     where r.status = 'open'
     order by r.created_at;
end;
$$;

create or replace function public.review_message_report(p_report bigint, p_action text)
returns void
language plpgsql security definer set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_message bigint;
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can review reports' using errcode = '42501';
  end if;
  if p_action not in ('dismiss', 'hide') then
    raise exception 'Action must be dismiss or hide';
  end if;

  select r.message_id into v_message
    from public.message_reports r
   where r.id = p_report and r.status = 'open';

  if not found then
    raise exception 'No open report matches this request';
  end if;

  if p_action = 'hide' then
    update public.messages set hidden_at = now() where id = v_message;
  end if;

  update public.message_reports
     set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end,
         reviewed_at = now()
   where id = p_report;

  insert into public.admin_actions (admin_id, action, details)
  values (
    uid,
    'message_report_' || p_action,
    jsonb_build_object('report_id', p_report, 'message_id', v_message)
  );
end;
$$;

-- 7. Grants
revoke all on function public.is_minor(uuid) from public, anon, authenticated;
revoke all on function public.can_contact(uuid, uuid) from public, anon, authenticated;
revoke all on function public.is_member(uuid, uuid) from public, anon;
revoke all on function public.is_blocked_between(uuid, uuid) from public, anon;

grant execute on function public.is_member(uuid, uuid) to authenticated;
grant execute on function public.is_blocked_between(uuid, uuid) to authenticated;

revoke all on function public.start_conversation(uuid) from public, anon;
revoke all on function public.send_message(uuid, text) from public, anon;
revoke all on function public.mark_read(uuid) from public, anon;
revoke all on function public.block_user(uuid) from public, anon;
revoke all on function public.unblock_user(uuid) from public, anon;
revoke all on function public.report_message(bigint, text) from public, anon;
revoke all on function public.list_open_message_reports() from public, anon;
revoke all on function public.review_message_report(bigint, text) from public, anon;

grant execute on function public.start_conversation(uuid) to authenticated;
grant execute on function public.send_message(uuid, text) to authenticated;
grant execute on function public.mark_read(uuid) to authenticated;
grant execute on function public.block_user(uuid) to authenticated;
grant execute on function public.unblock_user(uuid) to authenticated;
grant execute on function public.report_message(bigint, text) to authenticated;
grant execute on function public.list_open_message_reports() to authenticated;
grant execute on function public.review_message_report(bigint, text) to authenticated;