-- 0012_listing_delivery.sql
-- Products show whether the seller delivers. Services never carry a delivery flag.
-- Functions whose arguments or output change are dropped and recreated.

alter table public.listings
  add column if not exists offers_delivery boolean not null default false;

drop function if exists public.create_listing(text, text, integer, text, bigint, integer, text);
drop function if exists public.update_listing(uuid, text, text, integer, text, bigint, integer);
drop function if exists public.list_my_listings();
drop function if exists public.search_listings(text, integer, text, integer, integer, integer);
drop function if exists public.get_listing(uuid);

create function public.create_listing(
  p_title text,
  p_description text,
  p_category_id integer,
  p_listing_type text,
  p_price_ugx bigint default null,
  p_district_id integer default null,
  p_status text default 'active',
  p_offers_delivery boolean default false
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_title text := trim(coalesce(p_title, ''));
  v_desc text := trim(coalesce(p_description, ''));
  v_status text := coalesce(p_status, 'active');
  v_delivery boolean := (coalesce(p_listing_type, '') = 'product' and coalesce(p_offers_delivery, false));
  v_id uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.can_sell(uid) then
    raise exception 'Your account type cannot create listings';
  end if;
  if v_status not in ('draft', 'active') then
    raise exception 'A new listing must be a draft or active';
  end if;

  perform public.listing_validate(v_title, v_desc, p_category_id, p_listing_type, p_price_ugx, p_district_id);

  if v_status = 'active'
     and (select count(*) from public.listings l
           where l.seller_id = uid and l.status = 'active') >= 20 then
    raise exception 'You can have at most 20 active listings';
  end if;

  insert into public.listings
    (seller_id, title, description, category_id, listing_type, price_ugx, offers_delivery, district_id, status)
  values
    (uid, v_title, v_desc, p_category_id, p_listing_type, p_price_ugx, v_delivery, p_district_id, v_status)
  returning id into v_id;

  return v_id;
end;
$$;

create function public.update_listing(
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
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.can_sell(uid) then
    raise exception 'Your account type cannot edit listings';
  end if;

  select l.status, l.offers_delivery into v_status, v_delivery
    from public.listings l
   where l.id = p_id and l.seller_id = uid
   for update;

  if not found then
    raise exception 'Listing not found';
  end if;
  if v_status = 'hidden' then
    raise exception 'This listing was hidden by an administrator';
  end if;

  perform public.listing_validate(v_title, v_desc, p_category_id, p_listing_type, p_price_ugx, p_district_id);

  -- Omitting the flag keeps the current value; services are always false.
  v_delivery := case when p_listing_type = 'product' then coalesce(p_offers_delivery, v_delivery) else false end;

  update public.listings
     set title = v_title,
         description = v_desc,
         category_id = p_category_id,
         listing_type = p_listing_type,
         price_ugx = p_price_ugx,
         offers_delivery = v_delivery,
         district_id = p_district_id,
         updated_at = now()
   where id = p_id;
end;
$$;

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
  updated_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.title, l.description, l.category_id::integer, c.name,
         l.listing_type, l.price_ugx, l.offers_delivery, l.district_id, d.name, l.status,
         l.created_at, l.updated_at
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
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select l.id, l.title, left(l.description, 200), l.category_id::integer, c.name,
         l.listing_type, l.price_ugx, l.offers_delivery, d.name, l.seller_id, p.username, p.full_name,
         l.created_at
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
  updated_at timestamptz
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
         l.created_at, l.updated_at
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

-- Grants (dropping a function removes its old grants)
revoke all on function public.create_listing(text, text, integer, text, bigint, integer, text, boolean) from public, anon;
revoke all on function public.update_listing(uuid, text, text, integer, text, bigint, integer, boolean) from public, anon;
revoke all on function public.list_my_listings() from public, anon;
revoke all on function public.search_listings(text, integer, text, integer, integer, integer) from public;
revoke all on function public.get_listing(uuid) from public;

grant execute on function public.create_listing(text, text, integer, text, bigint, integer, text, boolean) to authenticated;
grant execute on function public.update_listing(uuid, text, text, integer, text, bigint, integer, boolean) to authenticated;
grant execute on function public.list_my_listings() to authenticated;
grant execute on function public.search_listings(text, integer, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.get_listing(uuid) to anon, authenticated;