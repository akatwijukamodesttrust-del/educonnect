-- 0021_connections.sql
-- Two-way connections: request -> accept. One row per pair.
-- Gate: can_contact() (same rules as messaging: both onboarded, not restricted
-- minors, adults<->adults OK, learner<->learner OK, adult<->learner only if that
-- adult is the learner's confirmed guardian).
-- Decline = delete row. Rate limit: 20 outgoing pending per rolling 24h.
-- block_user now also deletes any pending/accepted connections between two users.

create table public.connections (
  id uuid primary key default gen_random_uuid(),
  requester_id uuid not null references public.profiles(id) on delete cascade,
  recipient_id uuid not null references public.profiles(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending', 'accepted')),
  created_at timestamptz not null default now(),
  responded_at timestamptz,
  check (requester_id <> recipient_id)
);

create unique index connections_pair_idx on public.connections (
  least(requester_id, recipient_id),
  greatest(requester_id, recipient_id)
);

create index connections_recipient_pending_idx
  on public.connections(recipient_id) where status = 'pending';
create index connections_requester_pending_idx
  on public.connections(requester_id) where status = 'pending';

alter table public.connections enable row level security;
revoke all on public.connections from anon, authenticated;
grant select on public.connections to authenticated;

-- No function calls in the RLS predicate: avoids the has_role trap from 0018.
create policy "users read their own connections"
  on public.connections for select
  to authenticated
  using (auth.uid() in (requester_id, recipient_id));

create or replace function public.can_connect_person(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.can_contact(auth.uid(), p_user);
$$;

revoke all on function public.can_connect_person(uuid) from public, anon;
grant execute on function public.can_connect_person(uuid) to authenticated;

create or replace function public.send_connection_request(p_user uuid)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  existing public.connections%rowtype;
  new_id uuid;
  outgoing_count integer;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if p_user = uid then
    raise exception 'You cannot connect with yourself';
  end if;

  if not public.can_contact(uid, p_user) then
    raise exception 'You cannot connect with this user';
  end if;

  select * into existing
    from public.connections
   where least(requester_id, recipient_id) = least(uid, p_user)
     and greatest(requester_id, recipient_id) = greatest(uid, p_user)
   limit 1;

  if found then
    if existing.status = 'accepted' then
      raise exception 'You are already connected';
    end if;
    if existing.requester_id = uid then
      raise exception 'You have already sent a request';
    end if;
    -- Reverse pending: both sides want it, auto-accept.
    update public.connections
       set status = 'accepted', responded_at = now()
     where id = existing.id
     returning id into new_id;
    return new_id;
  end if;

  select count(*) into outgoing_count
    from public.connections
   where requester_id = uid
     and status = 'pending'
     and created_at > now() - interval '24 hours';

  if outgoing_count >= 20 then
    raise exception 'You have sent too many connection requests today. Try again tomorrow.';
  end if;

  insert into public.connections (requester_id, recipient_id)
  values (uid, p_user)
  returning id into new_id;

  return new_id;
end;
$$;

revoke all on function public.send_connection_request(uuid) from public, anon;
grant execute on function public.send_connection_request(uuid) to authenticated;

create or replace function public.respond_to_connection_request(p_connection_id uuid, p_accept boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if p_accept then
    update public.connections
       set status = 'accepted', responded_at = now()
     where id = p_connection_id
       and recipient_id = uid
       and status = 'pending';

    if not found then
      raise exception 'No pending request matches this action';
    end if;
  else
    delete from public.connections
     where id = p_connection_id
       and recipient_id = uid
       and status = 'pending';

    if not found then
      raise exception 'No pending request matches this action';
    end if;
  end if;
end;
$$;

revoke all on function public.respond_to_connection_request(uuid, boolean) from public, anon;
grant execute on function public.respond_to_connection_request(uuid, boolean) to authenticated;

create or replace function public.remove_connection(p_connection_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  delete from public.connections
   where id = p_connection_id
     and (
       (status = 'accepted' and auth.uid() in (requester_id, recipient_id))
       or (status = 'pending' and requester_id = auth.uid())
     );
end;
$$;

revoke all on function public.remove_connection(uuid) from public, anon;
grant execute on function public.remove_connection(uuid) to authenticated;

-- Override block_user to also drop any pending or accepted connection between the pair.
create or replace function public.block_user(p_user uuid)
returns void
language plpgsql
security definer
set search_path = public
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

  delete from public.connections
   where (requester_id = auth.uid() and recipient_id = p_user)
      or (requester_id = p_user and recipient_id = auth.uid());
end;
$$;