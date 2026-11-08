-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any message starting with FAIL tells you which check broke.
do $$
declare
  seller uuid;
  buyer uuid;
  adm uuid;
  cat integer;
  lid uuid;
  img uuid;
  n int;
  ok boolean;
  v boolean;
  st text;
  rsn text;
  paths text[];
  base text;
begin
  select id into seller from public.profiles where username = 'uncle';
  select id into buyer  from public.profiles where username = 'parent_test';
  select id into adm    from public.profiles where username = 'admin_test';
  if seller is null or buyer is null or adm is null then
    raise exception 'FAIL: test accounts not found';
  end if;

  select id into cat from public.marketplace_categories order by sort_order limit 1;

  -- Test-only setup (rolled back): supplier role, clean slate
  insert into public.user_roles (user_id, role_code)
  values (seller, 'stationery_dealer') on conflict do nothing;
  delete from public.listings where seller_id = seller;

  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  lid := public.create_listing('Admin control test listing',
    'Listing used to test admin controls.', cat, 'product', 25000);
  reset role;

  base := seller::text || '/' || lid::text || '/';
  insert into storage.objects (bucket_id, name) values ('listing-images', base || 'pic1.jpg');

  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  perform public.add_listing_image(lid, base || 'pic1.jpg');

  -- 1. Non-admins cannot use any admin function
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);

  ok := false;
  begin perform * from public.admin_list_listings();
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin could list listings'; end if;

  ok := false;
  begin perform public.admin_set_listing_flag(lid, true, 'x');
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin could flag'; end if;

  ok := false;
  begin perform public.admin_suspend_listing(lid, 'Not allowed to do this');
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin could suspend'; end if;

  ok := false;
  begin perform public.admin_set_listing_verified(lid, true);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin could verify'; end if;

  ok := false;
  begin perform public.admin_delete_listing(lid, 'Not allowed to do this');
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: non-admin could delete'; end if;

  -- The seller cannot verify their own listing either
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  ok := false;
  begin perform public.admin_set_listing_verified(lid, true);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: seller could verify their own listing'; end if;

  -- 2. Admin verifies; the public sees the tick
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_listing_verified(lid, true);

  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select is_verified into v from public.search_listings('Admin control test') limit 1;
  if v is distinct from true then raise exception 'FAIL: public should see the tick, got %', v; end if;

  -- 3. An edit that changes nothing important keeps the tick; a title change removes it
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  perform public.update_listing(lid, 'Admin control test listing',
    'Listing used to test admin controls.', cat, 'product', 25000, null);
  select is_verified into v from public.list_my_listings() where id = lid;
  if v is distinct from true then raise exception 'FAIL: tick should stay after a no-change edit'; end if;

  perform public.update_listing(lid, 'Admin control test listing edited',
    'Listing used to test admin controls.', cat, 'product', 25000, null);
  select is_verified into v from public.list_my_listings() where id = lid;
  if v is distinct from false then raise exception 'FAIL: tick should be removed after a title change'; end if;

  -- 4. Flag: admin sets and clears it, filter works
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_set_listing_flag(lid, true, 'Check the price');
  select count(*) into n from public.admin_list_listings('Admin control test', null, true, null);
  if n <> 1 then raise exception 'FAIL: flagged filter expected 1, got %', n; end if;
  select flag_note into rsn from public.admin_list_listings('Admin control test') limit 1;
  if rsn is distinct from 'Check the price' then raise exception 'FAIL: flag note wrong: %', rsn; end if;
  perform public.admin_set_listing_flag(lid, false, null);
  select count(*) into n from public.admin_list_listings('Admin control test', null, true, null);
  if n <> 0 then raise exception 'FAIL: flag not cleared'; end if;

  -- 5. Suspend: short reason refused, then suspend
  ok := false;
  begin perform public.admin_suspend_listing(lid, 'ab');
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: too short a reason accepted'; end if;

  perform public.admin_suspend_listing(lid, 'Misleading price information');

  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.search_listings('Admin control test');
  if n <> 0 then raise exception 'FAIL: suspended listing still in search (%)', n; end if;
  select count(*) into n from public.get_listing(lid);
  if n <> 0 then raise exception 'FAIL: suspended listing readable by buyer (%)', n; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select status, suspension_reason into st, rsn from public.list_my_listings() where id = lid;
  if st is distinct from 'suspended' or rsn is distinct from 'Misleading price information' then
    raise exception 'FAIL: owner should see suspended with reason, got % / %', st, rsn;
  end if;

  ok := false;
  begin perform public.update_listing(lid, 'Another title', 'Trying to edit while suspended.', cat, 'product', 1000, null);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: owner edited a suspended listing'; end if;

  ok := false;
  begin perform public.set_listing_status(lid, 'active');
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: owner reactivated a suspended listing'; end if;

  select id into img from public.list_my_listing_images(lid) limit 1;
  ok := false;
  begin perform public.remove_listing_image(img);
  exception when others then ok := true; end;
  if not ok then raise exception 'FAIL: owner removed a picture on a suspended listing'; end if;

  -- 6. Restore: visible again
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.admin_restore_listing(lid);

  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.search_listings('Admin control test');
  if n <> 1 then raise exception 'FAIL: restored listing missing from search (%)', n; end if;

  -- 7. Delete: returns the picture paths; listing and pictures are gone; action is logged
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  paths := public.admin_delete_listing(lid, 'Deleted during testing');
  if paths is null or array_length(paths, 1) <> 1 or paths[1] <> base || 'pic1.jpg' then
    raise exception 'FAIL: delete returned wrong paths: %', paths;
  end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select count(*) into n from public.list_my_listings() where id = lid;
  if n <> 0 then raise exception 'FAIL: listing still exists after delete'; end if;

  reset role;
  select count(*) into n from public.listing_images where listing_id = lid;
  if n <> 0 then raise exception 'FAIL: picture rows remain after delete (%)', n; end if;

  select count(*) into n from public.admin_actions
   where action = 'listing_deleted' and details->>'listing_id' = lid::text;
  if n <> 1 then raise exception 'FAIL: delete not logged (%)', n; end if;

  select count(*) into n from public.admin_actions
   where details->>'listing_id' = lid::text
     and action in ('listing_verified', 'listing_flagged', 'listing_unflagged',
                    'listing_suspended', 'listing_restored', 'listing_deleted');
  if n < 6 then raise exception 'FAIL: expected at least 6 logged actions, got %', n; end if;

  raise exception 'ALL PASS (rolled back on purpose)';
end $$;