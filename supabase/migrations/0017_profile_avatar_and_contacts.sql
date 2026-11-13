-- 0017_profile_avatar_and_contacts.sql
-- 1) Avatar path on profiles + public 'avatars' storage bucket (user writes
--    only into their own folder).
-- 2) update_my_contacts() RPC. Direct writes to user_contacts are blocked by
--    the policies in 0002, so this is the only way a user can edit phone and
--    WhatsApp. Learners under 18 are rejected: their numbers are never stored.

-- 1. Avatar column on profiles
alter table public.profiles add column if not exists avatar_path text;
grant update (avatar_path) on public.profiles to authenticated;

-- 2. Avatars bucket (public read, users write their own folder)
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

drop policy if exists "avatars are publicly readable" on storage.objects;
drop policy if exists "users can upload their own avatar" on storage.objects;
drop policy if exists "users can update their own avatar" on storage.objects;
drop policy if exists "users can delete their own avatar" on storage.objects;

create policy "avatars are publicly readable"
  on storage.objects for select
  using (bucket_id = 'avatars');

create policy "users can upload their own avatar"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users can update their own avatar"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy "users can delete their own avatar"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 3. Contacts RPC
create or replace function public.update_my_contacts(p_phone text, p_whatsapp text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  if exists (select 1 from public.user_private up where up.user_id = uid and up.is_minor) then
    raise exception 'Phone and WhatsApp numbers are not stored for learners under 18';
  end if;

  if p_phone is not null and trim(p_phone) <> '' and trim(p_phone) !~ '^\+?[0-9 ]{7,20}$' then
    raise exception 'Enter a valid phone number (digits, optional +)';
  end if;
  if p_whatsapp is not null and trim(p_whatsapp) <> '' and trim(p_whatsapp) !~ '^\+?[0-9 ]{7,20}$' then
    raise exception 'Enter a valid WhatsApp number (digits, optional +)';
  end if;

  insert into public.user_contacts (user_id, phone, whatsapp)
  values (
    uid,
    nullif(trim(coalesce(p_phone, '')), ''),
    nullif(trim(coalesce(p_whatsapp, '')), '')
  )
  on conflict (user_id) do update
    set phone = excluded.phone,
        whatsapp = excluded.whatsapp,
        updated_at = now();
end;
$$;

revoke all on function public.update_my_contacts(text, text) from public, anon;
grant execute on function public.update_my_contacts(text, text) to authenticated;