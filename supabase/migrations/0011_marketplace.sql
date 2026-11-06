-- 0011_marketplace.sql
-- Marketplace v1: text-only listings from supplier-role adults, enquiries through
-- messaging, reports reviewed by admins. No payments, no images.
-- All writes go through functions. Learners under 18 can never sell.

-- 1. Categories (public read)
create table public.marketplace_categories (
  id smallint primary key generated always as identity,
  name text not null unique,
  sort_order smallint not null default 0
);

insert into public.marketplace_categories (name, sort_order) values
  ('Stationery and books', 1),
  ('Laboratory equipment and chemicals', 2),
  ('School uniforms', 3),
  ('School transport', 4),
  ('Study trips and tours', 5),
  ('Sports, music, dance and drama equipment', 6),
  ('Learning materials and resources', 7),
  ('School furniture and supplies', 8),
  ('Other products', 9),
  ('Other services', 10);

alter table public.marketplace_categories enable row level security;
revoke all on public.marketplace_categories from anon, authenticated;
grant select on public.marketplace_categories to anon, authenticated;
create policy "categories are public" on public.marketplace_categories
  for select to anon, authenticated using (true);

-- 2. Listings (no client access; organization_id is reserved for the future directory)
create table public.listings (
  id uuid primary key default gen_random_uuid(),
  seller_id uuid not null references public.profiles(id) on delete cascade,
  organization_id uuid,
  title text not null check (char_length(title) between 3 and 120),
  description text not null check (char_length(description) between 10 and 2000),
  category_id smallint not null references public.marketplace_categories(id),
  listing_type text not null check (listing_type in ('product', 'service')),
  price_ugx bigint check (price_ugx is null or (price_ugx >= 0 and price_ugx <= 100000000000)),
  district_id integer references public.districts(id),
  status text not null default 'active'
    check (status in ('draft', 'active', 'hidden', 'sold', 'ended')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index listings_status_created_idx on public.listings(status, created_at desc);
create index listings_seller_idx on public.listings(seller_id);
create index listings_category_idx on public.listings(category_id);

alter table public.listings enable row level security;
revoke all on public.listings from anon, authenticated;

-- 3. Listing reports (no client access)
create table public.listing_reports (
  id bigint primary key generated always as identity,
  listing_id uuid not null references public.listings(id) on delete cascade,
  reporter_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (char_length(reason) between 3 and 500),
  status text not null default 'open' check (status in ('open', 'dismissed', 'actioned')),
  created_at timestamptz not null default now(),
  reviewed_at timestamptz,
  unique (listing_id, reporter_id)
);

alter table public.listing_reports enable row level security;
revoke all on public.listing_reports from anon, authenticated;

-- 4. Who may sell: active, onboarded, adult, and holding a supplier-type role
create or replace function public.can_sell(p_user uuid)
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
    )
    and not public.is_minor(p_user)
    and exists (
      select 1 from public.user_roles ur
       where ur.user_id = p_user
         and ur.role_code = any (array[
           'stationery_dealer', 'lab_supplier', 'school_uniform_supplier',
           'school_uniform_maker', 'school_transport', 'study_trip_organizer',
           'business', 'school'
         ])
    );
$$;

create or replace function public.i_can_sell()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select public.can_sell(auth.uid());
$$;

-- 5. Shared field validation (internal)
create or replace function public.listing_validate(
  p_title text,
  p_description text,
  p_category_id integer,
  p_listing_type text,
  p_price_ugx bigint,
  p_district_id integer
)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if char_length(p_title) not between 3 and 120 then
    raise exception 'Title must be 3 to 120 characters';
  end if;
  if char_length(p_description) not between 10 and 2000 then
    raise exception 'Description must be 10 to 2000 characters';
  end if;
  if coalesce(p_listing_type, '') not in ('product', 'service') then
    raise exception 'Choose product or service';
  end if;
  if p_price_ugx is not null and (p_price_ugx < 0 or p_price_ugx > 100000000000) then
    raise exception 'Price is out of range';
  end if;
  if not exists (select 1 from public.marketplace_categories c where c.id = p_category_id) then
    raise exception 'Choose a valid category';
  end if;
  if p_district_id is not null
     and not exists (select 1 from public.districts d where d.id = p_district_id) then
    raise exception 'Choose a valid district';
  end if;
end;
$$;

-- 6. Seller functions
create or replace function public.create_listing(
  p_title text,
  p_description text,
  p_category_id integer,
  p_listing_type text,
  p_price_ugx bigint default null,
  p_district_id integer default null,
  p_status text default 'active'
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
    (seller_id, title, description, category_id, listing_type, price_ugx, district_id, status)
  values
    (uid, v_title, v_desc, p_category_id, p_listing_type, p_price_ugx, p_district_id, v_status)
  returning id into v_id;

  return v_id;
end;
$$;

create or replace function public.update_listing(
  p_id uuid,
  p_title text,
  p_description text,
  p_category_id integer,
  p_listing_type text,
  p_price_ugx bigint default null,
  p_district_id integer default null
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
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if not public.can_sell(uid) then
    raise exception 'Your account type cannot edit listings';
  end if;

  select l.status into v_status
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

  update public.listings
     set title = v_title,
         description = v_desc,
         category_id = p_category_id,
         listing_type = p_listing_type,
         price_ugx = p_price_ugx,
         district_id = p_district_id,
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
  if v_status = 'hidden' then
    raise exception 'This listing was hidden by an administrator';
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

create or replace function public.list_my_listings()
returns table (
  id uuid,
  title text,
  description text,
  category_id integer,
  category_name text,
  listing_type text,
  price_ugx bigint,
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
         l.listing_type, l.price_ugx, l.district_id, d.name, l.status,
         l.created_at, l.updated_at
    from public.listings l
    join public.marketplace_categories c on c.id = l.category_id
    left join public.districts d on d.id = l.district_id
   where l.seller_id = auth.uid()
   order by l.created_at desc;
$$;

-- 7. Public reads: only active listings from active sellers, blocked pairs excluded
create or replace function public.search_listings(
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
         l.listing_type, l.price_ugx, d.name, l.seller_id, p.username, p.full_name,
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

create or replace function public.get_listing(p_id uuid)
returns table (
  id uuid,
  title text,
  description text,
  category_id integer,
  category_name text,
  listing_type text,
  price_ugx bigint,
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
         l.listing_type, l.price_ugx, l.district_id, d.name, l.status,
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

-- 8. Reporting and admin review
create or replace function public.report_listing(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_seller uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'Reason must be 3 to 500 characters';
  end if;

  select l.seller_id into v_seller from public.listings l where l.id = p_id;
  if not found then
    raise exception 'Listing not found';
  end if;
  if v_seller = uid then
    raise exception 'You cannot report your own listing';
  end if;

  insert into public.listing_reports (listing_id, reporter_id, reason)
  values (p_id, uid, v_reason)
  on conflict (listing_id, reporter_id) do nothing;
end;
$$;

create or replace function public.list_open_listing_reports()
returns table (
  report_id bigint,
  listing_id uuid,
  listing_title text,
  listing_status text,
  seller_email text,
  reporter_email text,
  reason text,
  reported_at timestamptz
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
    select r.id, l.id, l.title, l.status, s.email::text, rep.email::text, r.reason, r.created_at
      from public.listing_reports r
      join public.listings l on l.id = r.listing_id
      join auth.users s on s.id = l.seller_id
      join auth.users rep on rep.id = r.reporter_id
     where r.status = 'open'
     order by r.created_at;
end;
$$;

create or replace function public.review_listing_report(p_report bigint, p_action text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_listing uuid;
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can review reports' using errcode = '42501';
  end if;
  if coalesce(p_action, '') not in ('dismiss', 'hide') then
    raise exception 'Action must be dismiss or hide';
  end if;

  select r.listing_id into v_listing
    from public.listing_reports r
   where r.id = p_report and r.status = 'open';

  if not found then
    raise exception 'No open report matches this request';
  end if;

  if p_action = 'hide' then
    update public.listings set status = 'hidden', updated_at = now() where id = v_listing;
  end if;

  update public.listing_reports
     set status = case when p_action = 'hide' then 'actioned' else 'dismissed' end,
         reviewed_at = now()
   where id = p_report;

  insert into public.admin_actions (admin_id, action, details)
  values (
    uid,
    'listing_report_' || p_action,
    jsonb_build_object('report_id', p_report, 'listing_id', v_listing)
  );
end;
$$;

-- 9. Grants
revoke all on function public.can_sell(uuid) from public, anon, authenticated;
revoke all on function public.listing_validate(text, text, integer, text, bigint, integer) from public, anon, authenticated;
revoke all on function public.i_can_sell() from public, anon;
revoke all on function public.create_listing(text, text, integer, text, bigint, integer, text) from public, anon;
revoke all on function public.update_listing(uuid, text, text, integer, text, bigint, integer) from public, anon;
revoke all on function public.set_listing_status(uuid, text) from public, anon;
revoke all on function public.list_my_listings() from public, anon;
revoke all on function public.report_listing(uuid, text) from public, anon;
revoke all on function public.list_open_listing_reports() from public, anon;
revoke all on function public.review_listing_report(bigint, text) from public, anon;
revoke all on function public.search_listings(text, integer, text, integer, integer, integer) from public;
revoke all on function public.get_listing(uuid) from public;

grant execute on function public.i_can_sell() to authenticated;
grant execute on function public.create_listing(text, text, integer, text, bigint, integer, text) to authenticated;
grant execute on function public.update_listing(uuid, text, text, integer, text, bigint, integer) to authenticated;
grant execute on function public.set_listing_status(uuid, text) to authenticated;
grant execute on function public.list_my_listings() to authenticated;
grant execute on function public.report_listing(uuid, text) to authenticated;
grant execute on function public.list_open_listing_reports() to authenticated;
grant execute on function public.review_listing_report(bigint, text) to authenticated;
grant execute on function public.search_listings(text, integer, text, integer, integer, integer) to anon, authenticated;
grant execute on function public.get_listing(uuid) to anon, authenticated;