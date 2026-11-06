-- 0009_public_profiles.sql
-- Public profile lookup by username. Returns only safe fields.
-- Returns no rows (shown as "Profile not found") when the profile must stay hidden:
-- inactive, not onboarded, unconfirmed learner under 18, or blocked in either direction.
-- Never returns school names, contact details, or districts for anyone under 18.

create or replace function public.get_public_profile(p_username text)
returns table (
  user_id uuid,
  username text,
  full_name text,
  bio text,
  roles text[],
  subjects text[],
  teaching_mode text,
  years_experience smallint,
  district_name text,
  minor boolean,
  can_message boolean
)
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_id uuid;
  v_minor boolean;
begin
  select p.id into v_id
    from public.profiles p
   where p.username = lower(trim(coalesce(p_username, '')))
     and p.account_status = 'active'
     and p.onboarding_completed_at is not null;

  if v_id is null then return; end if;
  if public.is_restricted_minor(v_id) then return; end if;
  if auth.uid() is not null and public.is_blocked_between(auth.uid(), v_id) then return; end if;

  v_minor := public.is_minor(v_id);

  return query
    select
      p.id,
      p.username,
      p.full_name,
      p.bio,
      coalesce((select array_agg(ur.role_code order by ur.role_code)
                  from public.user_roles ur
                 where ur.user_id = p.id
                   and ur.role_code not in ('general', 'admin')), '{}'::text[]),
      array(select distinct s from unnest(
          coalesce((select tp.subjects from public.teacher_profiles tp where tp.user_id = p.id), '{}'::text[])
       || coalesce((select tu.subjects from public.tutor_profiles tu where tu.user_id = p.id), '{}'::text[])
       || coalesce((select lp.subjects_of_interest from public.learner_profiles lp where lp.user_id = p.id), '{}'::text[])
      ) s),
      (select tu.teaching_mode from public.tutor_profiles tu where tu.user_id = p.id),
      (select tch.years_experience from public.teacher_profiles tch where tch.user_id = p.id),
      case when v_minor then null else d.name end,
      v_minor,
      public.can_message_person(p.id)
    from public.profiles p
    left join public.districts d on d.id = p.district_id
    where p.id = v_id;
end;
$$;

revoke all on function public.get_public_profile(text) from public;
grant execute on function public.get_public_profile(text) to anon, authenticated;