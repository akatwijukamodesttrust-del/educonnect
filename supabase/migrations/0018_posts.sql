-- 0018_posts.sql
-- Posts: text and/or image, public, reportable, admin-removable.
-- Under-18 learners cannot post.
-- Rate limit: 5 posts per rolling 24 hours.
-- Images go to the 'post-images' storage bucket.

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  body text,
  image_path text,
  created_at timestamptz not null default now(),
  removed_at timestamptz,
  removed_by uuid references public.profiles(id) on delete set null,
  removal_reason text,
  check ((body is not null and trim(body) <> '') or image_path is not null),
  check (body is null or char_length(body) <= 2000)
);

create index posts_author_created_idx on public.posts(author_id, created_at desc);
create index posts_created_idx on public.posts(created_at desc) where removed_at is null;

alter table public.posts enable row level security;

create policy "non-removed posts are public"
  on public.posts for select
  to anon, authenticated
  using (removed_at is null);

create policy "admins read all posts"
  on public.posts for select
  to authenticated
  using (public.has_role(auth.uid(), 'admin'));

-- No direct insert, update or delete grants: all writes go through functions.

insert into storage.buckets (id, name, public)
values ('post-images', 'post-images', true)
on conflict (id) do nothing;

drop policy if exists "post images are publicly readable" on storage.objects;
drop policy if exists "users upload their own post images" on storage.objects;
drop policy if exists "users update their own post images" on storage.objects;
drop policy if exists "users delete their own post images" on storage.objects;

create policy "post images are publicly readable"
  on storage.objects for select
  using (bucket_id = 'post-images');

create policy "users upload their own post images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users update their own post images"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users delete their own post images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'post-images'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create or replace function public.create_post(p_body text, p_image_path text)
returns uuid
language plpgsql
security definer
set search_path = public, storage
as $$
declare
  uid uuid := auth.uid();
  normalized_body text := nullif(trim(coalesce(p_body, '')), '');
  normalized_path text := nullif(trim(coalesce(p_image_path, '')), '');
  daily_limit constant integer := 5;
  recent_count integer;
  new_id uuid;
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if exists (select 1 from public.user_private up where up.user_id = uid and up.is_minor) then
    raise exception 'Learners under 18 cannot create posts';
  end if;

  if normalized_body is null and normalized_path is null then
    raise exception 'A post needs text or a picture';
  end if;

  if normalized_body is not null and char_length(normalized_body) > 2000 then
    raise exception 'Posts must be 2000 characters or fewer';
  end if;

  if normalized_path is not null and (storage.foldername(normalized_path))[1] <> uid::text then
    raise exception 'Invalid image path';
  end if;

  select count(*) into recent_count
    from public.posts
   where author_id = uid
     and created_at > now() - interval '24 hours';

  if recent_count >= daily_limit then
    raise exception 'You have used your % posts for today. Try again tomorrow.', daily_limit;
  end if;

  insert into public.posts (author_id, body, image_path)
  values (uid, normalized_body, normalized_path)
  returning id into new_id;

  return new_id;
end;
$$;

revoke all on function public.create_post(text, text) from public, anon;
grant execute on function public.create_post(text, text) to authenticated;

create or replace function public.remove_post(p_post_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can remove posts' using errcode = '42501';
  end if;

  update public.posts
     set removed_at = now(),
         removed_by = uid,
         removal_reason = p_reason
   where id = p_post_id
     and removed_at is null;

  if not found then
    raise exception 'Post not found or already removed';
  end if;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, 'post_removed', jsonb_build_object('post_id', p_post_id, 'reason', p_reason));
end;
$$;

revoke all on function public.remove_post(uuid, text) from public, anon;
grant execute on function public.remove_post(uuid, text) to authenticated;