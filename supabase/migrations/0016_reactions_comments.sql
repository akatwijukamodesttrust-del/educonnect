-- 0016_reactions_comments.sql
-- Likes and comments on marketplace listings. No client access to tables;
-- all reads and writes go through functions.
-- Likes: any active onboarded user. Comments: active onboarded ADULTS only.

-- 1. Tables
create table public.listing_reactions (
  listing_id uuid not null references public.listings(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (listing_id, user_id)
);
create index listing_reactions_user_idx on public.listing_reactions(user_id);

create table public.listing_comments (
  id bigint primary key generated always as identity,
  listing_id uuid not null references public.listings(id) on delete cascade,
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500),
  status text not null default 'visible' check (status in ('visible', 'removed')),
  removed_by uuid references public.profiles(id) on delete set null,
  removed_at timestamptz,
  created_at timestamptz not null default now()
);
create index listing_comments_listing_idx on public.listing_comments(listing_id, created_at);
create index listing_comments_author_idx on public.listing_comments(author_id, created_at desc);

create table public.comment_reports (
  id bigint primary key generated always as identity,
  comment_id bigint not null references public.listing_comments(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (comment_id, reporter_id)
);

alter table public.listing_reactions enable row level security;
alter table public.listing_comments enable row level security;
alter table public.comment_reports enable row level security;
revoke all on public.listing_reactions from anon, authenticated;
revoke all on public.listing_comments from anon, authenticated;
revoke all on public.comment_reports from anon, authenticated;

-- 2. Internal helpers
-- Can the caller see this listing? (same rules as get_listing)
create or replace function public.can_view_listing(p_listing uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
      from public.listings l
      join public.profiles p on p.id = l.seller_id
     where l.id = p_listing
       and (
         l.seller_id = auth.uid()
         or (
           l.status = 'active'
           and p.account_status = 'active'
           and not exists (
             select 1 from public.blocks b
              where auth.uid() is not null
                and ((b.blocker_id = auth.uid() and b.blocked_id = l.seller_id)
                  or (b.blocker_id = l.seller_id and b.blocked_id = auth.uid()))
           )
         )
       )
  );
$$;

-- Is this user an active, onboarded account?
create or replace function public.is_active_member(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select p_user is not null
    and exists (
      select 1 from public.profiles p
       where p.id = p_user
         and p.account_status = 'active'
         and p.onboarding_completed_at is not null
    );
$$;

-- 3. Likes
create or replace function public.set_listing_reaction(p_listing uuid, p_liked boolean)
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
  if not public.is_active_member(uid) then
    raise exception 'Finish setting up your account first';
  end if;
  if not public.can_view_listing(p_listing)
     or not exists (select 1 from public.listings l where l.id = p_listing and l.status = 'active') then
    raise exception 'Listing not found';
  end if;

  if coalesce(p_liked, false) then
    insert into public.listing_reactions (listing_id, user_id)
    values (p_listing, uid)
    on conflict do nothing;
  else
    delete from public.listing_reactions
     where listing_id = p_listing and user_id = uid;
  end if;
end;
$$;

-- 4. Counts for feed cards and the detail page (up to 50 listings per call)
create or replace function public.get_listing_engagement(p_ids uuid[])
returns table (
  listing_id uuid,
  like_count bigint,
  comment_count bigint,
  i_liked boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id,
         (select count(*) from public.listing_reactions r where r.listing_id = l.id),
         (select count(*) from public.listing_comments c
           where c.listing_id = l.id and c.status = 'visible'),
         exists (select 1 from public.listing_reactions r
                  where r.listing_id = l.id and r.user_id = auth.uid())
    from public.listings l
   where l.id = any (p_ids[1:50])
     and public.can_view_listing(l.id);
$$;

-- 5. Comments
create or replace function public.add_listing_comment(p_listing uuid, p_body text)
returns bigint
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_body text := trim(coalesce(p_body, ''));
  v_id bigint;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.is_active_member(uid) then
    raise exception 'Finish setting up your account first';
  end if;
  if public.is_minor(uid) then
    raise exception 'Comments are only available to adult accounts';
  end if;
  if char_length(v_body) not between 1 and 500 then
    raise exception 'A comment must be 1 to 500 characters';
  end if;
  if not public.can_view_listing(p_listing)
     or not exists (select 1 from public.listings l where l.id = p_listing and l.status = 'active') then
    raise exception 'Listing not found';
  end if;
  if (select count(*) from public.listing_comments c
       where c.author_id = uid and c.created_at > now() - interval '1 hour') >= 20 then
    raise exception 'You are commenting too fast. Please try again later';
  end if;

  insert into public.listing_comments (listing_id, author_id, body)
  values (p_listing, uid, v_body)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.list_listing_comments(
  p_listing uuid,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id bigint,
  author_id uuid,
  author_username text,
  author_name text,
  body text,
  created_at timestamptz,
  can_remove boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select c.id, c.author_id, p.username, p.full_name, c.body, c.created_at,
         (
           auth.uid() is not null
           and (
             c.author_id = auth.uid()
             or l.seller_id = auth.uid()
             or public.has_role(auth.uid(), 'admin')
           )
         )
    from public.listing_comments c
    join public.listings l on l.id = c.listing_id
    join public.profiles p on p.id = c.author_id
   where c.listing_id = p_listing
     and c.status = 'visible'
     and p.account_status = 'active'
     and public.can_view_listing(p_listing)
     and not exists (
       select 1 from public.blocks b
        where auth.uid() is not null
          and ((b.blocker_id = auth.uid() and b.blocked_id = c.author_id)
            or (b.blocker_id = c.author_id and b.blocked_id = auth.uid()))
     )
   order by c.created_at asc
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create or replace function public.remove_listing_comment(p_comment bigint)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_author uuid;
  v_seller uuid;
  v_listing uuid;
  v_admin boolean;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  select c.author_id, c.listing_id, l.seller_id
    into v_author, v_listing, v_seller
    from public.listing_comments c
    join public.listings l on l.id = c.listing_id
   where c.id = p_comment and c.status = 'visible'
   for update of c;

  if not found then
    raise exception 'Comment not found';
  end if;

  v_admin := public.has_role(uid, 'admin');
  if not (uid = v_author or uid = v_seller or v_admin) then
    raise exception 'You cannot remove this comment' using errcode = '42501';
  end if;

  update public.listing_comments
     set status = 'removed', removed_by = uid, removed_at = now()
   where id = p_comment;

  if v_admin and uid <> v_author then
    insert into public.admin_actions (admin_id, action, details)
    values (
      uid,
      'comment_remove',
      jsonb_build_object('comment_id', p_comment, 'listing_id', v_listing, 'author_id', v_author)
    );
  end if;
end;
$$;

create or replace function public.report_comment(p_comment bigint, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_author uuid;
  v_listing uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'Reason must be 3 to 500 characters';
  end if;

  select c.author_id, c.listing_id into v_author, v_listing
    from public.listing_comments c
   where c.id = p_comment and c.status = 'visible';

  if not found or not public.can_view_listing(v_listing) then
    raise exception 'Comment not found';
  end if;
  if v_author = uid then
    raise exception 'You cannot report your own comment';
  end if;

  insert into public.comment_reports (comment_id, reporter_id, reason)
  values (p_comment, uid, v_reason)
  on conflict (comment_id, reporter_id) do nothing;
end;
$$;

-- 6. Grants
revoke all on function public.can_view_listing(uuid) from public, anon, authenticated;
revoke all on function public.is_active_member(uuid) from public, anon, authenticated;
revoke all on function public.set_listing_reaction(uuid, boolean) from public, anon;
revoke all on function public.get_listing_engagement(uuid[]) from public;
revoke all on function public.add_listing_comment(uuid, text) from public, anon;
revoke all on function public.list_listing_comments(uuid, integer, integer) from public;
revoke all on function public.remove_listing_comment(bigint) from public, anon;
revoke all on function public.report_comment(bigint, text) from public, anon;

grant execute on function public.set_listing_reaction(uuid, boolean) to authenticated;
grant execute on function public.get_listing_engagement(uuid[]) to anon, authenticated;
grant execute on function public.add_listing_comment(uuid, text) to authenticated;
grant execute on function public.list_listing_comments(uuid, integer, integer) to anon, authenticated;
grant execute on function public.remove_listing_comment(bigint) to authenticated;
grant execute on function public.report_comment(bigint, text) to authenticated;