-- Expected result: an "error" saying ALL PASS (rolled back on purpose).
-- Any other message starting with FAIL means a check did not pass.
do $$
declare
  learner uuid;
  parent uuid;
  c text;
  r text;
  i int;
  failed_n int;
  ok_n int;
begin
  select id into learner from public.profiles where username = 'learner_two';
  select id into parent from public.profiles where username = 'parent_test';
  if learner is null or parent is null then
    raise exception 'FAIL: test accounts not found';
  end if;

  set local role authenticated;

  perform set_config('request.jwt.claims',
    json_build_object('sub', learner, 'role', 'authenticated')::text, true);
  select t.link_code into c from public.create_guardian_link_code() t;

  perform set_config('request.jwt.claims',
    json_build_object('sub', parent, 'role', 'authenticated')::text, true);

  for i in 1..4 loop
    r := public.request_guardian_link(lpad((i * 111111)::text, 6, '0'));
    if r <> 'invalid' then
      raise exception 'FAIL: wrong code % returned %', i, r;
    end if;
  end loop;

  r := public.request_guardian_link(c);
  if r <> 'ok' then
    raise exception 'FAIL: correct code after 4 misses returned %', r;
  end if;

  r := public.request_guardian_link('555555');
  if r <> 'invalid' then
    raise exception 'FAIL: 5th wrong code returned %', r;
  end if;

  r := public.request_guardian_link('666666');
  if r <> 'locked' then
    raise exception 'FAIL: 6th attempt should be locked, returned %', r;
  end if;

  reset role;

  select count(*) filter (where not succeeded),
         count(*) filter (where succeeded)
    into failed_n, ok_n
    from public.guardian_link_attempts
   where user_id = parent;

  if failed_n <> 5 or ok_n <> 1 then
    raise exception 'FAIL: expected 5 failed and 1 ok, got % and %', failed_n, ok_n;
  end if;

  raise exception 'ALL PASS (rolled back on purpose)';
end $$;