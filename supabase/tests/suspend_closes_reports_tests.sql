-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any message starting with FAIL tells you which check broke.
do $$
declare
  seller uuid;
  buyer uuid;
  adm uuid;
  cat integer;
  lid uuid;
  n int;
  closed_n int;
  logged text;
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
  lid := public.create_listing('Report closing test listing',
    'Listing used to test that suspending closes reports.', cat, 'product', 15000);

  -- The buyer reports it
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  perform public.report_listing(lid, 'Testing report closing');

  -- The admin sees one open report for it
  perform set_config('request.jwt.claims',
    json_build_object('sub', adm, 'role', 'authenticated')::text, true);
  select count(*) into n from public.list_open_listing_reports() where listing_id = lid;
  if n <> 1 then raise exception 'FAIL: expected 1 open report before suspend, got %', n; end if;

  -- Suspending closes it
  perform public.admin_suspend_listing(lid, 'Suspended while testing');
  select count(*) into n from public.list_open_listing_reports() where listing_id = lid;
  if n <> 0 then raise exception 'FAIL: report still open after suspend (%)', n; end if;

  -- Restoring does not reopen it
  perform public.admin_restore_listing(lid);
  select count(*) into n from public.list_open_listing_reports() where listing_id = lid;
  if n <> 0 then raise exception 'FAIL: report reopened after restore (%)', n; end if;

  -- The report is kept as actioned, and the audit log records how many were closed
  reset role;
  select count(*) into closed_n from public.listing_reports
   where listing_id = lid and status = 'actioned' and reviewed_at is not null;
  if closed_n <> 1 then raise exception 'FAIL: expected 1 actioned report, got %', closed_n; end if;

  select details->>'reports_closed' into logged from public.admin_actions
   where action = 'listing_suspended' and details->>'listing_id' = lid::text;
  if logged is distinct from '1' then
    raise exception 'FAIL: audit log should show 1 report closed, got %', logged;
  end if;

  -- A non-admin still cannot suspend
  set local role authenticated;
  perform set_config('request.jwt.claims',
    json_build_object('sub', buyer, 'role', 'authenticated')::text, true);
  begin
    perform public.admin_suspend_listing(lid, 'Not allowed to do this');
    raise exception 'FAIL: non-admin could suspend';
  exception when insufficient_privilege then
    null;
  end;

  reset role;
  raise exception 'ALL PASS (rolled back on purpose)';
end $$;