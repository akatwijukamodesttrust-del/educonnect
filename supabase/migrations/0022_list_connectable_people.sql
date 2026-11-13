-- 0022_list_connectable_people.sql
-- Discover people: returns users the signed-in user can send a connection
-- request to. Respects the same rules as can_contact() (unconfirmed minors
-- hidden, blocked pairs excluded, only active onboarded profiles).
-- Excludes yourself and anyone you already have a pending/accepted connection
-- with. Search matches full_name or username, case-insensitive. Cap 50.

create or replace function public.list_connectable_people(p_search text default null)
returns table (
  id uuid,
  full_name text,
  username text,
  role_labels text[],
  district_name text,
  joined_at timestamptz
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  pattern text := nullif(trim(coalesce(p_search, '')), '');
begin
  if uid is null then
    raise exception 'You must be signed in' using errcode = '42501';
  end if;

  return query
    select
      p.id,
      p.full_name,
      p.username,
      coalesce((
        select array_agg(r.label order by r.code)
          from public.user_roles ur
          join public.roles r on r.code = ur.role_code
         where ur.user_id = p.id
           and ur.role_code not in ('general', 'admin')
      ), '{}'::text[]) as role_labels,
      d.name as district_name,
      p.onboarding_completed_at as joined_at
    from public.profiles p
    left join public.districts d on d.id = p.district_id
    where p.id <> uid
      and p.account_status = 'active'
      and p.onboarding_completed_at is not null
      and public.can_contact(uid, p.id)
      and not exists (
        select 1 from public.connections c
        where least(c.requester_id, c.recipient_id) = least(uid, p.id)
          and greatest(c.requester_id, c.recipient_id) = greatest(uid, p.id)
      )
      and (
        pattern is null
        or p.full_name ilike '%' || pattern || '%'
        or p.username ilike '%' || pattern || '%'
      )
    order by p.onboarding_completed_at desc nulls last
    limit 50;
end;
$$;

revoke all on function public.list_connectable_people(text) from public, anon;
grant execute on function public.list_connectable_people(text) to authenticated;