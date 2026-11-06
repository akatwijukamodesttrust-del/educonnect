-- 0008_can_message_person.sql
-- Lets the signed-in user ask whether they may message another person.
-- Returns only true or false. The rule itself is still can_contact.

create or replace function public.can_message_person(p_user uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select auth.uid() is not null and public.can_contact(auth.uid(), p_user);
$$;

revoke all on function public.can_message_person(uuid) from public, anon;
grant execute on function public.can_message_person(uuid) to authenticated;