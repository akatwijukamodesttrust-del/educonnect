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
  hid uuid;
  c1 bigint;
  c2 bigint;
  c3 bigint;
  c4 bigint;
  c5 bigint;
  v_lc bigint;
  v_cc bigint;
  v_il boolean;
  n int;
  i int;
  ok boolean;
begin
  select id into seller  from public.profiles where username = 'uncle';
  select id into buyer   from public.profiles where username = 'parent_test';
  select id into learner from public.profiles where username = 'learner_test';
  select id into adm     from public.profiles where username = 'admin_test';
  if seller is null or buyer is null or learner is null or adm is null then
    raise exception 'FAIL: test accounts not found';
  end if;

  select id into cat from public.marketplace_categories order by sort_order limit 1;

  -- Test-only listings (rolled back at the end)
  insert into public.listings (seller_id, title, description, category_id, listing_type, status)
  values (seller, 'Engagement test listing', 'A listing used only by the reactions test.', cat, 'product', 'active')
  returning id into lid;
  insert into public.listings (seller_id, title, description, category_id, listing_type, status)
  values (seller, 'Hidden test listing', 'A hidden listing used only by the reactions test.', cat, 'product', 'hidden')
  returning id into hid;

  -- 1. Signed-out users cannot like or comment
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  ok := false;
  begin
    perform public.set_listing_reaction(lid, true);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: anon was able to like'; end if;
  ok := false;
  begin
    perform public.add_listing_comment(lid, 'Anon comment');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: anon was able to comment'; end if;

  -- 2. An adult can like; liking twice still counts once
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  perform public.set_listing_reaction(lid, true);
  perform public.set_listing_reaction(lid, true);
  select like_count, i_liked into v_lc, v_il
    from public.get_listing_engagement(array[lid]) where listing_id = lid;
  if v_lc is distinct from 1 then raise exception 'FAIL: expected 1 like, got %', v_lc; end if;
  if v_il is distinct from true then raise exception 'FAIL: i_liked should be true for the buyer'; end if;

  -- 3. A confirmed learner can like (proves the account is active)
  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  perform public.set_listing_reaction(lid, true);
  select like_count into v_lc
    from public.get_listing_engagement(array[lid]) where listing_id = lid;
  if v_lc is distinct from 2 then raise exception 'FAIL: expected 2 likes, got %', v_lc; end if;

  -- 4. Unlike works
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  perform public.set_listing_reaction(lid, false);
  select like_count, i_liked into v_lc, v_il
    from public.get_listing_engagement(array[lid]) where listing_id = lid;
  if v_lc is distinct from 1 then raise exception 'FAIL: expected 1 like after unlike, got %', v_lc; end if;
  if v_il is distinct from false then raise exception 'FAIL: i_liked should be false after unlike'; end if;

  -- 5. Cannot like or comment on a hidden listing
  ok := false;
  begin
    perform public.set_listing_reaction(hid, true);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: liked a hidden listing'; end if;
  ok := false;
  begin
    perform public.add_listing_comment(hid, 'Comment on hidden listing');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: commented on a hidden listing'; end if;

  -- 6. A learner under 18 cannot comment
  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.add_listing_comment(lid, 'Learner comment');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: learner under 18 was able to comment'; end if;

  -- 7. An adult can comment; empty and over-long comments are refused
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.add_listing_comment(lid, '   ');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: empty comment accepted'; end if;
  ok := false;
  begin
    perform public.add_listing_comment(lid, repeat('x', 501));
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: 501-character comment accepted'; end if;

  c1 := public.add_listing_comment(lid, 'Is this still available?');
  if c1 is null then raise exception 'FAIL: comment was not created'; end if;
  select comment_count into v_cc
    from public.get_listing_engagement(array[lid]) where listing_id = lid;
  if v_cc is distinct from 1 then raise exception 'FAIL: expected 1 comment, got %', v_cc; end if;

  -- 8. The public can read comments but cannot remove any
  reset role;
  set local role anon;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  select count(*) into n from public.list_listing_comments(lid);
  if n <> 1 then raise exception 'FAIL: anon should see 1 comment, got %', n; end if;
  select can_remove into ok from public.list_listing_comments(lid) where id = c1;
  if ok is distinct from false then raise exception 'FAIL: anon should not be able to remove'; end if;

  -- 9. A stranger (the learner) cannot remove someone else's comment
  reset role;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.remove_listing_comment(c1);
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: a stranger removed a comment'; end if;

  -- 10. The author can remove their own comment
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  c2 := public.add_listing_comment(lid, 'A comment I will delete');
  perform public.remove_listing_comment(c2);
  select count(*) into n from public.list_listing_comments(lid);
  if n <> 1 then raise exception 'FAIL: expected 1 visible comment after author removal, got %', n; end if;

  -- 11. The seller can remove a comment on their own listing
  c3 := public.add_listing_comment(lid, 'A comment the seller will remove');
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select can_remove into ok from public.list_listing_comments(lid) where id = c1;
  if ok is distinct from true then raise exception 'FAIL: seller should be able to remove comments'; end if;
  perform public.remove_listing_comment(c3);
  select count(*) into n from public.list_listing_comments(lid);
  if n <> 1 then raise exception 'FAIL: expected 1 visible comment after seller removal, got %', n; end if;

  -- 12. An admin can remove any comment, and it is logged
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  c4 := public.add_listing_comment(lid, 'A comment the admin will remove');
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  perform public.remove_listing_comment(c4);
  reset role;
  select count(*) into n from public.admin_actions
   where admin_id = adm and action = 'comment_remove'
     and (details->>'comment_id')::bigint = c4;
  if n <> 1 then raise exception 'FAIL: admin comment removal was not logged (found %)', n; end if;
  set local role authenticated;

  -- 13. Blocked pairs do not see each other's comments
  reset role;
  insert into public.blocks (blocker_id, blocked_id)
  values (buyer, adm)
  on conflict do nothing;
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  c5 := public.add_listing_comment(lid, 'A comment from the admin account');
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  select count(*) into n from public.list_listing_comments(lid) where author_id = adm;
  if n <> 0 then raise exception 'FAIL: blocked user comment was visible to the blocker'; end if;
  perform set_config('request.jwt.claims',
    json_build_object('sub', seller, 'role', 'authenticated')::text, true);
  select count(*) into n from public.list_listing_comments(lid) where author_id = adm;
  if n <> 1 then raise exception 'FAIL: seller should still see the admin comment, got %', n; end if;

  -- 14. Reporting a comment
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.report_comment(c1, 'Reporting my own comment');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: reported own comment'; end if;

  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  ok := false;
  begin
    perform public.report_comment(c1, 'x');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: too-short report reason accepted'; end if;
  perform public.report_comment(c1, 'Looks like spam');
  perform public.report_comment(c1, 'Looks like spam');
  reset role;
  select count(*) into n from public.comment_reports where comment_id = c1;
  if n <> 1 then raise exception 'FAIL: expected 1 comment report, got %', n; end if;
  set local role authenticated;

  -- 15. Hourly limit: the buyer has made 4 comments so far; 16 more reach 20, the 21st is refused
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  for i in 1..16 loop
    perform public.add_listing_comment(lid, 'Limit test comment ' || i);
  end loop;
  ok := false;
  begin
    perform public.add_listing_comment(lid, 'Comment number 21');
  exception when others then ok := true;
  end;
  if not ok then raise exception 'FAIL: hourly comment limit not enforced'; end if;

  raise exception 'ALL PASS (rolled back on purpose)';
end;
$$;