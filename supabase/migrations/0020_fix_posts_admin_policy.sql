-- 0020_fix_posts_admin_policy.sql

-- Drop the broken policy from 0018 that references has_role (revoked from
-- authenticated in 0005; RLS expressions execute as the querying user).
drop policy if exists "admins read all posts" on public.posts;

-- Replace it with one that checks user_roles directly. Users can already read
-- their own rows (RLS on user_roles: auth.uid() = user_id), so this needs no
-- extra grants.
create policy "admins read all posts"
  on public.posts for select
  to authenticated
  using (
    exists (
      select 1
        from public.user_roles ur
       where ur.user_id = auth.uid()
         and ur.role_code = 'admin'
    )
  );

-- Lock down the surplus grants Supabase gave by default. Writes are done via
-- create_post() / remove_post() (SECURITY DEFINER), so authenticated and anon
-- only need SELECT at the table level.
revoke all on public.posts from anon, authenticated;
grant select on public.posts to anon, authenticated;