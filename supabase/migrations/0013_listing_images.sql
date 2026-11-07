-- 0013_listing_images.sql
-- Pictures on marketplace listings: up to 5 per listing, stored in Supabase Storage.
-- Uploads are limited to the seller's own folder. Rows are written only through functions.

-- 1. Public bucket: JPEG, PNG and WebP, 2 MB each
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('listing-images', 'listing-images', true, 2097152,
        array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true,
      file_size_limit = 2097152,
      allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

-- 2. Storage rules: adult sellers write only inside their own folder
drop policy if exists "sellers upload to own folder" on storage.objects;
drop policy if exists "sellers delete from own folder" on storage.objects;

create policy "sellers upload to own folder" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = auth.uid()::text
    and public.i_can_sell()
  );

create policy "sellers delete from own folder" on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'listing-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Picture rows (no client access)
create table public.listing_images (
  id uuid primary key default gen_random_uuid(),
  listing_id uuid not null references public.listings(id) on delete cascade,
  path text not null unique,
  sort_order smallint not null default 0,
  created_at timestamptz not null default now()
);

create index listing_images_listing_idx on public.listing_images(listing_id, sort_order);

alter table public.listing_images enable row level security;
revoke all on public.listing_images from anon, authenticated;

-- 4. Seller functions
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
  if v_status = 'hidden' then
    raise exception 'This listing was hidden by an administrator';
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

-- Returns the file path so the page can delete the file from storage as well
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
  if v_status = 'hidden' then
    raise exception 'This listing was hidden by an administrator';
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
  if v_status = 'hidden' then
    raise exception 'This listing was hidden by an administrator';
  end if;

  update public.listing_images
     set sort_order = (select coalesce(min(x.sort_order), 0) - 1
                         from public.listing_images x
                        where x.listing_id = v_listing)
   where id = p_image;
end;
$$;

create or replace function public.list_my_listing_images(p_listing uuid)
returns table (id uuid, path text, sort_order smallint)
language sql
stable
security definer
set search_path = public
as $$
  select li.id, li.path, li.sort_order
    from public.listing_images li
    join public.listings l on l.id = li.listing_id
   where li.listing_id = p_listing and l.seller_id = auth.uid()
   order by li.sort_order, li.created_at;
$$;

-- 5. Reads: recreated from 0012 with picture fields added (delivery is kept)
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
  cover_path text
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
           order by li.sort_order, li.created_at limit 1)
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
  cover_path text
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
           order by li.sort_order, li.created_at limit 1)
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
  image_paths text[]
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
                    where li.listing_id = l.id), '{}'::text[])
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

-- 6. Grants
revoke all on function public.add_listing_image(uuid, text) from public, anon;
revoke all on function public.remove_listing_image(uuid) from public, anon;
revoke all on function public.set_listing_cover(uuid) from public, anon;
revoke all on function public.list_my_listing_images(uuid) from public, anon;
revoke all on function public.list_my_listings() from public, anon;
revoke all on function public.search_listings(text, integer, text, integer, integer, integer) from public;
revoke all on function public.get_listing(uuid) from public;

grant execute on function public.add_listing_image(uuid, text) to authenticated;
grant execute on function public.remove_listing_image(uuid) to authenticated;
grant execute on function public.set_listing_cover(uuid) to authenticated;
grant execute on function public.list_my_listing_images(uuid) to authenticated;
grant execute on function public.list_my_listings() to authenticated;
grant execute on function public.search_listings(text, integer, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.get_listing(uuid) to anon, authenticated;