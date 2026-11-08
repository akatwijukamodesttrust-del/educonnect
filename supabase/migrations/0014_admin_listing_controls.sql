-- 0014_admin_listing_controls.sql
-- Admin controls for marketplace listings: verified tick, internal flag, suspend/restore, delete.
-- Every admin action is logged in admin_actions.

-- 1. New columns
alter table public.listings
  add column if not exists verified_at timestamptz,
  add column if not exists verified_by uuid references public.profiles(id) on delete set null,
  add column if not exists flagged_at timestamptz,
  add column if not exists flagged_by uuid references public.profiles(id) on delete set null,
  add column if not exists flag_note text check (flag_note is null or char_length(flag_note) <= 500),
  add column if not exists suspended_at timestamptz,
  add column if not exists suspension_reason text
    check (suspension_reason is null or char_length(suspension_reason) <= 500);

-- 2. Allow the 'suspended' status
do $$
declare c text;
begin
  for c in
    select conname from pg_constraint
     where conrelid = 'public.listings'::regclass
       and contype = 'c'
       and pg_get_constraintdef(oid) like '%status%'
  loop
    execute format('alter table public.listings drop constraint %I', c);
  end loop;
end $$;

alter table public.listings
  add constraint listings_status_check
  check (status in ('draft', 'active', 'hidden', 'suspended', 'sold', 'ended'));

-- 3. Admin check usable inside storage policies
create or replace function public.i_am_marketplace_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.has_role(auth.uid(), 'admin');
$$;

revoke all on function public.i_am_marketplace_admin() from public, anon;
grant execute on function public.i_am_marketplace_admin() to authenticated;

drop policy if exists "admins delete listing images" on storage.objects;
create policy "admins delete listing images" on storage.objects
  for delete to authenticated
  using (bucket_id = 'listing-images' and public.i_am_marketplace_admin());

-- 4. Seller functions: suspended listings are locked like hidden ones.
-- update_listing also removes the verified tick when verified content changes.
create or replace function public.update_listing(
  p_id uuid,
  p_title text,
  p_description text,
  p_category_id integer,
  p_listing_type text,
  p_price_ugx bigint default null,
  p_district_id integer default null,
  p_offers_delivery boolean default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_title text := trim(coalesce(p_title, ''));
  v_desc text := trim(coalesce(p_description, ''));
  v_status text;
  v_delivery boolean;
  v_old_title text;
  v_old_desc text;
  v_old_price bigint;
  v_old_type text;
  v_changed boolean;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.can_sell(uid) then
    raise exception 'Your account type cannot edit listings';
  end if;

  select l.status, l.offers_delivery, l.title, l.description, l.price_ugx, l.listing_type
    into v_status, v_delivery, v_old_title, v_old_desc, v_old_price, v_old_type
    from public.listings l
   where l.id = p_id and l.seller_id = uid
   for update;

  if not found then
    raise exception 'Listing not found';
  end if;
  if v_status in ('hidden', 'suspended') then
    raise exception 'This listing was % by an administrator', case when v_status = 'hidden' then 'hidden' else 'suspended' end;
  end if;

  perform public.listing_validate(v_title, v_desc, p_category_id, p_listing_type, p_price_ugx, p_district_id);

  v_delivery := case when p_listing_type = 'product' then coalesce(p_offers_delivery, v_delivery) else false end;

  v_changed := v_title is distinct from v_old_title
            or v_desc is distinct from v_old_desc
            or p_price_ugx is distinct from v_old_price
            or p_listing_type is distinct from v_old_type;

  update public.listings
     set title = v_title,
         description = v_desc,
         category_id = p_category_id,
         listing_type = p_listing_type,
         price_ugx = p_price_ugx,
         offers_delivery = v_delivery,
         district_id = p_district_id,
         verified_at = case when v_changed then null else verified_at end,
         verified_by = case when v_changed then null else verified_by end,
         updated_at = now()
   where id = p_id;
end;
$$;

create or replace function public.set_listing_status(p_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_status text;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if coalesce(p_status, '') not in ('draft', 'active', 'sold', 'ended') then
    raise exception 'Status must be draft, active, sold or ended';
  end if;

  select l.status into v_status
    from public.listings l
   where l.id = p_id and l.seller_id = uid
   for update;

  if not found then
    raise exception 'Listing not found';
  end if;
  if v_status in ('hidden', 'suspended') then
    raise exception 'This listing was % by an administrator', case when v_status = 'hidden' then 'hidden' else 'suspended' end;
  end if;

  if p_status = 'active' and v_status <> 'active' then
    if not public.can_sell(uid) then
      raise exception 'Your account type cannot create listings';
    end if;
    if (select count(*) from public.listings l
         where l.seller_id = uid and l.status = 'active') >= 20 then
      raise exception 'You can have at most 20 active listings';
    end if;
  end if;

  update public.listings set status = p_status, updated_at = now() where id = p_id;
end;
$$;

create or replace function public.add_listing_image(p_listing uuid, p_path text)
returns uuid
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  uid uuid := auth.uid();
  v_status text;
  v_next smallint;
  v_id uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.can_sell(uid) then
    raise exception 'Your account type cannot add pictures';
  end if;

  select l.status into v_status
    from public.listings l
   where l.id = p_listing and l.seller_id = uid
   for update;

  if not found then
    raise exception 'Listing not found';
  end if;
  if v_status in ('hidden', 'suspended') then
    raise exception 'This listing was hidden or suspended by an administrator';
  end if;

  if p_path is null
     or p_path !~ ('^' || uid::text || '/' || p_listing::text || '/[A-Za-z0-9._-]{1,100}$') then
    raise exception 'Invalid picture path';
  end if;

  if not exists (
    select 1 from storage.objects o
     where o.bucket_id = 'listing-images' and o.name = p_path
  ) then
    raise exception 'Picture file was not uploaded';
  end if;

  if (select count(*) from public.listing_images li where li.listing_id = p_listing) >= 5 then
    raise exception 'A listing can have at most 5 pictures';
  end if;

  select coalesce(max(li.sort_order), 0) + 1 into v_next
    from public.listing_images li where li.listing_id = p_listing;

  insert into public.listing_images (listing_id, path, sort_order)
  values (p_listing, p_path, v_next)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.remove_listing_image(p_image uuid)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_listing uuid;
  v_path text;
  v_status text;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  select li.listing_id, li.path, l.status
    into v_listing, v_path, v_status
    from public.listing_images li
    join public.listings l on l.id = li.listing_id
   where li.id = p_image and l.seller_id = uid;

  if not found then
    raise exception 'Picture not found';
  end if;
  if v_status in ('hidden', 'suspended') then
    raise exception 'This listing was hidden or suspended by an administrator';
  end if;

  delete from public.listing_images where id = p_image;
  return v_path;
end;
$$;

create or replace function public.set_listing_cover(p_image uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_listing uuid;
  v_status text;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  select li.listing_id, l.status into v_listing, v_status
    from public.listing_images li
    join public.listings l on l.id = li.listing_id
   where li.id = p_image and l.seller_id = uid;

  if not found then
    raise exception 'Picture not found';
  end if;
  if v_status in ('hidden', 'suspended') then
    raise exception 'This listing was hidden or suspended by an administrator';
  end if;

  update public.listing_images
     set sort_order = (select coalesce(min(x.sort_order), 0) - 1
                         from public.listing_images x
                        where x.listing_id = v_listing)
   where id = p_image;
end;
$$;

-- 5. Reads, recreated from 0013 with is_verified (and suspension_reason for owners)
drop function if exists public.list_my_listings();
drop function if exists public.search_listings(text, integer, text, integer, integer, integer);
drop function if exists public.get_listing(uuid);

create function public.list_my_listings()
returns table (
  id uuid,
  title text,
  description text,
  category_id integer,
  category_name text,
  listing_type text,
  price_ugx bigint,
  offers_delivery boolean,
  district_id integer,
  district_name text,
  status text,
  created_at timestamptz,
  updated_at timestamptz,
  cover_path text,
  is_verified boolean,
  suspension_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.title, l.description, l.category_id::integer, c.name,
         l.listing_type, l.price_ugx, l.offers_delivery, l.district_id, d.name, l.status,
         l.created_at, l.updated_at,
         (select li.path from public.listing_images li
           where li.listing_id = l.id
           order by li.sort_order, li.created_at limit 1),
         (l.verified_at is not null),
         l.suspension_reason
    from public.listings l
    join public.marketplace_categories c on c.id = l.category_id
    left join public.districts d on d.id = l.district_id
   where l.seller_id = auth.uid()
   order by l.created_at desc;
$$;

create function public.search_listings(
  p_query text default '',
  p_category_id integer default null,
  p_listing_type text default null,
  p_district_id integer default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  snippet text,
  category_id integer,
  category_name text,
  listing_type text,
  price_ugx bigint,
  offers_delivery boolean,
  district_name text,
  seller_id uuid,
  seller_username text,
  seller_name text,
  created_at timestamptz,
  cover_path text,
  is_verified boolean
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.title, left(l.description, 200), l.category_id::integer, c.name,
         l.listing_type, l.price_ugx, l.offers_delivery, d.name, l.seller_id, p.username, p.full_name,
         l.created_at,
         (select li.path from public.listing_images li
           where li.listing_id = l.id
           order by li.sort_order, li.created_at limit 1),
         (l.verified_at is not null)
    from public.listings l
    join public.profiles p on p.id = l.seller_id
    join public.marketplace_categories c on c.id = l.category_id
    left join public.districts d on d.id = l.district_id
   where l.status = 'active'
     and p.account_status = 'active'
     and not exists (
       select 1 from public.blocks b
        where auth.uid() is not null
          and ((b.blocker_id = auth.uid() and b.blocked_id = l.seller_id)
            or (b.blocker_id = l.seller_id and b.blocked_id = auth.uid()))
     )
     and (coalesce(p_query, '') = ''
          or l.title ilike '%' || p_query || '%'
          or l.description ilike '%' || p_query || '%')
     and (p_category_id is null or l.category_id = p_category_id)
     and (p_listing_type is null or l.listing_type = p_listing_type)
     and (p_district_id is null or l.district_id = p_district_id)
   order by l.created_at desc
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

create function public.get_listing(p_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  category_id integer,
  category_name text,
  listing_type text,
  price_ugx bigint,
  offers_delivery boolean,
  district_id integer,
  district_name text,
  status text,
  seller_id uuid,
  seller_username text,
  seller_name text,
  is_owner boolean,
  created_at timestamptz,
  updated_at timestamptz,
  image_paths text[],
  is_verified boolean,
  suspension_reason text
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.title, l.description, l.category_id::integer, c.name,
         l.listing_type, l.price_ugx, l.offers_delivery, l.district_id, d.name, l.status,
         l.seller_id, p.username, p.full_name,
         coalesce(l.seller_id = auth.uid(), false),
         l.created_at, l.updated_at,
         coalesce((select array_agg(li.path order by li.sort_order, li.created_at)
                     from public.listing_images li
                    where li.listing_id = l.id), '{}'::text[]),
         (l.verified_at is not null),
         case when l.seller_id = auth.uid() then l.suspension_reason else null end
    from public.listings l
    join public.profiles p on p.id = l.seller_id
    join public.marketplace_categories c on c.id = l.category_id
    left join public.districts d on d.id = l.district_id
   where l.id = p_id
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
     );
$$;

revoke all on function public.list_my_listings() from public, anon;
revoke all on function public.search_listings(text, integer, text, integer, integer, integer) from public;
revoke all on function public.get_listing(uuid) from public;

grant execute on function public.list_my_listings() to authenticated;
grant execute on function public.search_listings(text, integer, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.get_listing(uuid) to anon, authenticated;

-- 6. Admin functions
create or replace function public.admin_list_listings(
  p_query text default '',
  p_status text default null,
  p_flagged boolean default null,
  p_verified boolean default null,
  p_limit integer default 30,
  p_offset integer default 0
)
returns table (
  id uuid,
  title text,
  status text,
  price_ugx bigint,
  seller_username text,
  seller_email text,
  is_verified boolean,
  is_flagged boolean,
  flag_note text,
  suspension_reason text,
  open_reports bigint,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.has_role(auth.uid(), 'admin') then
    raise exception 'Only administrators can view this list' using errcode = '42501';
  end if;

  return query
    select l.id, l.title, l.status, l.price_ugx, p.username, u.email::text,
           (l.verified_at is not null),
           (l.flagged_at is not null),
           l.flag_note,
           l.suspension_reason,
           (select count(*) from public.listing_reports r
             where r.listing_id = l.id and r.status = 'open'),
           l.created_at
      from public.listings l
      join public.profiles p on p.id = l.seller_id
      join auth.users u on u.id = l.seller_id
     where (coalesce(p_query, '') = ''
            or l.title ilike '%' || p_query || '%'
            or p.username ilike '%' || p_query || '%'
            or u.email ilike '%' || p_query || '%')
       and (p_status is null or l.status = p_status)
       and (p_flagged is null or (l.flagged_at is not null) = p_flagged)
       and (p_verified is null or (l.verified_at is not null) = p_verified)
     order by l.created_at desc
     limit least(greatest(coalesce(p_limit, 30), 1), 100)
    offset greatest(coalesce(p_offset, 0), 0);
end;
$$;

create or replace function public.admin_set_listing_flag(
  p_id uuid,
  p_flagged boolean,
  p_note text default null
)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_note text := nullif(trim(coalesce(p_note, '')), '');
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can flag listings' using errcode = '42501';
  end if;
  if v_note is not null and char_length(v_note) > 500 then
    raise exception 'Note must be 500 characters or fewer';
  end if;

  update public.listings
     set flagged_at = case when p_flagged then now() else null end,
         flagged_by = case when p_flagged then uid else null end,
         flag_note = case when p_flagged then v_note else null end
   where id = p_id;

  if not found then
    raise exception 'Listing not found';
  end if;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, case when p_flagged then 'listing_flagged' else 'listing_unflagged' end,
          jsonb_build_object('listing_id', p_id, 'note', v_note));
end;
$$;

create or replace function public.admin_suspend_listing(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can suspend listings' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'Reason must be 3 to 500 characters';
  end if;

  update public.listings
     set status = 'suspended',
         suspended_at = now(),
         suspension_reason = v_reason,
         updated_at = now()
   where id = p_id;

  if not found then
    raise exception 'Listing not found';
  end if;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, 'listing_suspended', jsonb_build_object('listing_id', p_id, 'reason', v_reason));
end;
$$;

-- Restores a suspended or hidden listing to active
create or replace function public.admin_restore_listing(p_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can restore listings' using errcode = '42501';
  end if;

  update public.listings
     set status = 'active',
         suspended_at = null,
         suspension_reason = null,
         updated_at = now()
   where id = p_id and status in ('suspended', 'hidden');

  if not found then
    raise exception 'No suspended or hidden listing matches this request';
  end if;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, 'listing_restored', jsonb_build_object('listing_id', p_id));
end;
$$;

create or replace function public.admin_set_listing_verified(p_id uuid, p_verified boolean)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can verify listings' using errcode = '42501';
  end if;

  update public.listings
     set verified_at = case when p_verified then now() else null end,
         verified_by = case when p_verified then uid else null end
   where id = p_id;

  if not found then
    raise exception 'Listing not found';
  end if;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, case when p_verified then 'listing_verified' else 'listing_unverified' end,
          jsonb_build_object('listing_id', p_id));
end;
$$;

-- Deletes a listing for good. Returns its picture paths so the page can delete the files.
create or replace function public.admin_delete_listing(p_id uuid, p_reason text)
returns text[]
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_title text;
  v_seller uuid;
  v_paths text[];
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can delete listings' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'Reason must be 3 to 500 characters';
  end if;

  select l.title, l.seller_id into v_title, v_seller
    from public.listings l where l.id = p_id for update;

  if not found then
    raise exception 'Listing not found';
  end if;

  select coalesce(array_agg(li.path), '{}'::text[]) into v_paths
    from public.listing_images li where li.listing_id = p_id;

  delete from public.listings where id = p_id;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, 'listing_deleted',
          jsonb_build_object('listing_id', p_id, 'title', v_title,
                             'seller_id', v_seller, 'reason', v_reason));

  return v_paths;
end;
$$;

-- 7. Grants
revoke all on function public.admin_list_listings(text, text, boolean, boolean, integer, integer) from public, anon;
revoke all on function public.admin_set_listing_flag(uuid, boolean, text) from public, anon;
revoke all on function public.admin_suspend_listing(uuid, text) from public, anon;
revoke all on function public.admin_restore_listing(uuid) from public, anon;
revoke all on function public.admin_set_listing_verified(uuid, boolean) from public, anon;
revoke all on function public.admin_delete_listing(uuid, text) from public, anon;

grant execute on function public.admin_list_listings(text, text, boolean, boolean, integer, integer) to authenticated;
grant execute on function public.admin_set_listing_flag(uuid, boolean, text) to authenticated;
grant execute on function public.admin_suspend_listing(uuid, text) to authenticated;
grant execute on function public.admin_restore_listing(uuid) to authenticated;
grant execute on function public.admin_set_listing_verified(uuid, boolean) to authenticated;
grant execute on function public.admin_delete_listing(uuid, text) to authenticated;