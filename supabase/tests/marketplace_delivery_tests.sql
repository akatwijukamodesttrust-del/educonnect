-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any message starting with FAIL tells you which check broke.
do $$
declare
  seller uuid;
  cat integer;
  pid uuid;
  sid uuid;
  v_flag boolean;
  n int;
begin
  select id into seller from public.profiles where username = 'uncle';
  if seller is null then
    raise exception 'FAIL: test account uncle not found';
  end if;

  select id into cat from public.marketplace_categories order by sort_order limit 1;

  -- Test-only: give the seller a supplier role (rolled back at the end)
  insert into public.user_roles (user_id, role_code)
  values (seller, 'stationery_dealer')
  on conflict do nothing;

  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);

  -- 1. A product created with delivery turned on keeps it
  pid := public.create_listing('Delivered pens box', 'Box of pens delivered to your door.',
                               cat, 'product', 20000, null, 'active', true);
  select offers_delivery into v_flag from public.get_listing(pid);
  if v_flag is distinct from true then
    raise exception 'FAIL: product with delivery should read true, got %', v_flag;
  end if;

  -- 2. A product created without the flag defaults to no delivery
  sid := public.create_listing('Collection only rulers', 'Rulers available for collection only.',
                               cat, 'product');
  select offers_delivery into v_flag from public.get_listing(sid);
  if v_flag is distinct from false then
    raise exception 'FAIL: product without the flag should read false, got %', v_flag;
  end if;

  -- 3. A service can never carry the delivery flag, even if asked
  sid := public.create_listing('Bus hire service', 'Bus hire for school trips and tours.',
                               cat, 'service', null, null, 'active', true);
  select offers_delivery into v_flag from public.get_listing(sid);
  if v_flag is distinct from false then
    raise exception 'FAIL: service should never offer delivery, got %', v_flag;
  end if;

  -- 4. Updating without the flag keeps the current value
  perform public.update_listing(pid, 'Delivered pens box', 'Box of pens delivered to your door.',
                                cat, 'product', 25000, null);
  select offers_delivery into v_flag from public.get_listing(pid);
  if v_flag is distinct from true then
    raise exception 'FAIL: update without the flag should keep true, got %', v_flag;
  end if;

  -- 5. Updating with the flag set to false turns delivery off
  perform public.update_listing(pid, 'Delivered pens box', 'Box of pens delivered to your door.',
                                cat, 'product', 25000, null, false);
  select offers_delivery into v_flag from public.get_listing(pid);
  if v_flag is distinct from false then
    raise exception 'FAIL: update with false should turn delivery off, got %', v_flag;
  end if;

  -- 6. Switching a product to a service forces delivery off
  perform public.update_listing(pid, 'Delivered pens box', 'Box of pens delivered to your door.',
                                cat, 'product', 25000, null, true);
  perform public.update_listing(pid, 'Pens and printing service', 'Pens supplied with a printing service.',
                                cat, 'service', 25000, null, true);
  select offers_delivery into v_flag from public.get_listing(pid);
  if v_flag is distinct from false then
    raise exception 'FAIL: switching to a service should force false, got %', v_flag;
  end if;

  -- 7. The owner's own list shows the flag
  perform public.update_listing(pid, 'Delivered pens box', 'Box of pens delivered to your door.',
                                cat, 'product', 25000, null, true);
  select offers_delivery into v_flag from public.list_my_listings() where id = pid;
  if v_flag is distinct from true then
    raise exception 'FAIL: list_my_listings should show true, got %', v_flag;
  end if;

  -- 8. The public (signed out) sees the flag in search and detail
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select offers_delivery into v_flag from public.search_listings('Delivered pens') where id = pid;
  if v_flag is distinct from true then
    raise exception 'FAIL: anon search should show true, got %', v_flag;
  end if;
  select count(*) into n from public.get_listing(pid) where offers_delivery = true;
  if n <> 1 then
    raise exception 'FAIL: anon get_listing should show delivery, got % rows', n;
  end if;

  reset role;
  raise exception 'ALL PASS (rolled back on purpose)';
end $$;