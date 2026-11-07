-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any message starting with FAIL tells you which check broke.
do $$
declare
  seller uuid;
  buyer uuid;
  learner uuid;
  cat integer;
  lid uuid;
  i int;
  ok boolean;
  n int;
  img3 uuid;
  img2 uuid;
  removed text;
  paths text[];
  cover text;
begin
  select id into seller  from public.profiles where username = 'uncle';
  select id into buyer   from public.profiles where username = 'parent_test';
  select id into learner from public.profiles where username = 'learner_test';
  if seller is null or buyer is null or learner is null then
    raise exception 'FAIL: test accounts not found';
  end if;

  select id into cat from public.marketplace_categories order by sort_order limit 1;

  -- Test-only setup (rolled back): supplier role and a clean slate for the seller
  insert into public.user_roles (user_id, role_code)
  values (seller, 'stationery_dealer') on conflict do nothing;
  delete from public.listings where seller_id = seller;

  -- Create a listing as the seller
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  lid := public.create_listing('Listing with pictures',
    'A listing used to test picture uploads and covers.', cat, 'product', 10000);
  reset role;

  -- Pretend six files were uploaded (as the database owner)
  for i in 1..6 loop
    insert into storage.objects (bucket_id, name)
    values ('listing-images', seller::text || '/' || lid::text || '/f' || i || '.jpg');
  end loop;

  set local role authenticated;

  -- 1. Pictures cannot be added by someone who is not the owner
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.add_listing_image(lid, seller::text || '/' || lid::text || '/f1.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: non-owner added a picture'; end if;

  -- 2. Bad paths and missing files are rejected
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);

  ok := false;
  begin
    perform public.add_listing_image(lid, buyer::text || '/' || lid::text || '/f1.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: path in another user folder accepted'; end if;

  ok := false;
  begin
    perform public.add_listing_image(lid, seller::text || '/' || lid::text || '/missing.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: picture that was never uploaded accepted'; end if;

  -- 3. Five pictures are accepted, the sixth is refused
  for i in 1..5 loop
    perform public.add_listing_image(lid, seller::text || '/' || lid::text || '/f' || i || '.jpg');
  end loop;

  ok := false;
  begin
    perform public.add_listing_image(lid, seller::text || '/' || lid::text || '/f6.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: sixth picture accepted'; end if;

  -- 4. The public sees five pictures, in order, with f1 as the cover
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  select image_paths into paths from public.get_listing(lid);
  if paths is null or array_length(paths, 1) <> 5 then
    raise exception 'FAIL: expected 5 image paths, got %', coalesce(array_length(paths, 1), 0);
  end if;
  if paths[1] <> seller::text || '/' || lid::text || '/f1.jpg' then
    raise exception 'FAIL: first picture should be f1, got %', paths[1];
  end if;

  -- 5. Setting a cover moves that picture to the front
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);

  select id into img3 from public.list_my_listing_images(lid) where path like '%/f3.jpg';
  if img3 is null then raise exception 'FAIL: f3 not found in my pictures'; end if;
  perform public.set_listing_cover(img3);

  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);

  select image_paths into paths from public.get_listing(lid);
  if paths[1] <> seller::text || '/' || lid::text || '/f3.jpg' then
    raise exception 'FAIL: cover should be f3, got %', paths[1];
  end if;

  select cover_path into cover from public.search_listings('Listing with pictures') limit 1;
  if cover is distinct from seller::text || '/' || lid::text || '/f3.jpg' then
    raise exception 'FAIL: search cover should be f3, got %', cover;
  end if;

  -- 6. Removing: non-owner refused, owner gets the path back
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select id into img2 from public.list_my_listing_images(lid) where path like '%/f2.jpg';

  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.remove_listing_image(img2);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: non-owner removed a picture'; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  removed := public.remove_listing_image(img2);
  if removed is distinct from seller::text || '/' || lid::text || '/f2.jpg' then
    raise exception 'FAIL: removed path wrong: %', removed;
  end if;
  select count(*) into n from public.list_my_listing_images(lid);
  if n <> 4 then raise exception 'FAIL: expected 4 pictures after removal, got %', n; end if;

  -- 7. The picture table cannot be read directly
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform count(*) from public.listing_images;
  exception when insufficient_privilege then ok := true;
  end;
  if not ok then raise exception 'FAIL: direct read of listing_images allowed'; end if;

  -- 8. Storage rules: sellers write only in their own folder; learners cannot upload
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  insert into storage.objects (bucket_id, name)
  values ('listing-images', seller::text || '/' || lid::text || '/policy_ok.jpg');

  ok := false;
  begin
    insert into storage.objects (bucket_id, name)
    values ('listing-images', buyer::text || '/' || lid::text || '/intruder.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: seller wrote into another user folder'; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    insert into storage.objects (bucket_id, name)
    values ('listing-images', learner::text || '/' || lid::text || '/learner.jpg');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: learner under 18 could upload a picture'; end if;

  reset role;
  raise exception 'ALL PASS (rolled back on purpose)';
end $$;