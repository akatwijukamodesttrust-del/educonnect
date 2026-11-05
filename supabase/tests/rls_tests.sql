-- RLS tests. Runs in one transaction and rolls back, so no test data remains.
begin;

insert into auth.users (id, email, aud, role) values
  ('11111111-1111-1111-1111-111111111111', 'alice@test.local', 'authenticated', 'authenticated'),
  ('22222222-2222-2222-2222-222222222222', 'bob@test.local', 'authenticated', 'authenticated');

-- Test 1: sign-up trigger created profiles and default roles.
do $$
begin
  assert (select count(*) from public.profiles
          where id in ('11111111-1111-1111-1111-111111111111',
                       '22222222-2222-2222-2222-222222222222')) = 2,
    'FAIL 1: profiles were not created by the trigger';
  assert (select count(*) from public.user_roles where role_code = 'general') >= 2,
    'FAIL 1: default general role was not assigned';
  raise notice 'PASS 1: sign-up trigger';
end $$;

-- Act as Alice (authenticated).
set local role authenticated;
select set_config('request.jwt.claims',
  '{"sub":"11111111-1111-1111-1111-111111111111","role":"authenticated"}', true);

-- Test 2: Alice can edit her own profile.
do $$
begin
  update public.profiles set username = 'alice_01'
    where id = '11111111-1111-1111-1111-111111111111';
  raise notice 'PASS 2: user edits own profile';
end $$;

-- Test 3: Alice cannot edit Bob's profile (0 rows affected, no error).
do $$
declare n int;
begin
  update public.profiles set username = 'bob_hacked'
    where id = '22222222-2222-2222-2222-222222222222';
  get diagnostics n = row_count;
  assert n = 0, 'FAIL 3: user edited another user''s profile';
  raise notice 'PASS 3: cannot edit another user''s profile';
end $$;

-- Test 4: Alice cannot change her own account_status (column privilege).
do $$
begin
  update public.profiles set account_status = 'active'
    where id = '11111111-1111-1111-1111-111111111111';
  raise exception 'FAIL 4: account_status was writable';
exception when insufficient_privilege then
  raise notice 'PASS 4: account_status is protected';
end $$;

-- Test 5: Alice cannot grant herself the admin role.
do $$
begin
  insert into public.user_roles (user_id, role_code)
    values ('11111111-1111-1111-1111-111111111111', 'admin');
  raise exception 'FAIL 5: user self-assigned admin';
exception when insufficient_privilege then
  raise notice 'PASS 5: cannot self-assign admin';
end $$;

-- Test 6: Alice cannot read Bob's roles.
do $$
declare n int;
begin
  select count(*) into n from public.user_roles
    where user_id = '22222222-2222-2222-2222-222222222222';
  assert n = 0, 'FAIL 6: user read another user''s roles';
  raise notice 'PASS 6: cannot read another user''s roles';
end $$;

rollback;