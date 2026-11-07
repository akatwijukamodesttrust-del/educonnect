-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any message starting with FAIL tells you which check broke.
do $$
declare
  seller uuid;
  buyer uuid;
  learner uuid;
  adm uuid;
  cat integer;
  lid uuid;
  rid bigint;
  n int;
  i int;
  ok boolean;
  st text;
begin
  select id into seller  from public.profiles where username = 'uncle';
  select id into buyer   from public.profiles where username = 'parent_test';
  select id into learner from public.profiles where username = 'learner_test';
  select id into adm     from public.profiles where username = 'admin_test';
  if seller is null or buyer is null or learner is null or adm is null then
    raise exception 'FAIL: test accounts not found';
  end if;

  select id into cat from public.marketplace_categories order by sort_order limit 1;

  -- Test-only: give the seller a supplier role (rolled back at the end)
  insert into public.user_roles (user_id, role_code)
  values (seller, 'stationery_dealer')
  on conflict do nothing;

  -- Start from a clean slate (rolled back at the end, real data is untouched)
  delete from public.listings where seller_id = seller;

  set local role authenticated;

  -- 1. A confirmed learner under 18 cannot sell
  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.create_listing('Learner listing', 'A learner should not sell', cat, 'product');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: learner was able to create a listing'; end if;

  -- 2. An adult without a supplier role cannot sell
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.create_listing('Buyer listing', 'No supplier role here', cat, 'product');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: non-supplier was able to create a listing'; end if;

  -- 3. The seller can create a listing; bad input is rejected
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);

  if not public.i_can_sell() then
    raise exception 'FAIL: seller should be allowed to sell (is the account onboarded?)';
  end if;

  ok := false;
  begin
    perform public.create_listing('ab', 'Title is too short here', cat, 'product');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: short title accepted'; end if;

  ok := false;
  begin
    perform public.create_listing('Negative price', 'Price must not be negative', cat, 'product', -5);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: negative price accepted'; end if;

  lid := public.create_listing(
    'Pens and exercise books bundle',
    'Box of pens and a dozen exercise books for primary and secondary classes.',
    cat, 'product', 45000);
  if lid is null then raise exception 'FAIL: listing was not created'; end if;

  -- 4. The public (signed out) can find it
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.search_listings('exercise books');
  if n <> 1 then raise exception 'FAIL: anon search expected 1, got %', n; end if;
  select count(*) into n from public.get_listing(lid);
  if n <> 1 then raise exception 'FAIL: anon get_listing expected 1, got %', n; end if;

  -- 5. Signed-in people cannot touch the tables directly
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform count(*) from public.listings;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: direct table read was allowed'; end if;

  -- 6. A non-owner cannot edit the listing
  ok := false;
  begin
    perform public.update_listing(lid, 'Hijacked title', 'Someone else is editing this', cat, 'product');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: non-owner could edit a listing'; end if;

  -- 7. The 20 active listing limit
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  for i in 1..19 loop
    perform public.create_listing('Test listing ' || i, 'Filler listing number ' || i, cat, 'product');
  end loop;
  ok := false;
  begin
    perform public.create_listing('Listing 21', 'This one should be refused', cat, 'product');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: 21st active listing was accepted'; end if;

  -- 8. Reporting: the buyer can report, the owner cannot report their own listing
  ok := false;
  begin
    perform public.report_listing(lid, 'Reporting my own listing');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: owner could report their own listing'; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  perform public.report_listing(lid, 'Looks like a scam');

  -- 9. Admin sees the report and hides the listing
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select report_id into rid from public.list_open_listing_reports() where listing_id = lid;
  if rid is null then raise exception 'FAIL: report not in the admin queue'; end if;
  perform public.review_listing_report(rid, 'hide');

  -- 10. A hidden listing disappears for the buyer but stays visible to the owner
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.search_listings('exercise books');
  if n <> 0 then raise exception 'FAIL: hidden listing still in search (%)', n; end if;
  select count(*) into n from public.get_listing(lid);
  if n <> 0 then raise exception 'FAIL: hidden listing still readable by buyer (%)', n; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select status into st from public.list_my_listings() where id = lid;
  if st is distinct from 'hidden' then
    raise exception 'FAIL: owner should see status hidden, got %', st;
  end if;

  ok := false;
  begin
    perform public.set_listing_status(lid, 'active');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: owner could re-activate an admin-hidden listing'; end if;

  -- 11. Non-admins cannot read the report queue
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform * from public.list_open_listing_reports();
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: non-admin could read the report queue'; end if;

  reset role;
  raise exception 'ALL PASS (rolled back on purpose)';
end $$;