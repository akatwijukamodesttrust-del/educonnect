-- 0007_search.sql
-- Public people search. Restricted learners are excluded in the database.
-- Confirmed learners appear with name, username and subjects only.
-- Districts and contact details are never returned for anyone under 18.

create or replace function public.search_people(
  p_query text default '',
  p_role text default null,
  p_district_id integer default null,
  p_subject text default null,
  p_limit integer default 20,
  p_offset integer default 0
)
returns table (
  user_id uuid,
  username text,
  full_name text,
  roles text[],
  subjects text[],
  district_name text
)
language sql
stable
security definer
set search_path = public
as $$
  with candidates as (
    select p.id, p.username, p.full_name, p.district_id,
           public.is_minor(p.id) as minor
      from public.profiles p
     where p.account_status = 'active'
       and p.onboarding_completed_at is not null
       and not public.is_restricted_minor(p.id)
       and p.id is distinct from auth.uid()
       and not exists (
         select 1 from public.blocks b
          where auth.uid() is not null
            and ((b.blocker_id = auth.uid() and b.blocked_id = p.id)
              or (b.blocker_id = p.id and b.blocked_id = auth.uid()))
       )
       and (coalesce(p_query, '') = ''
            or p.full_name ilike '%' || p_query || '%'
            or p.username ilike '%' || p_query || '%')
       and (p_district_id is null
            or (p.district_id = p_district_id and not public.is_minor(p.id)))
       and (p_role is null or exists (
            select 1 from public.user_roles ur
             where ur.user_id = p.id and ur.role_code = p_role))
  ),
  enriched as (
    select c.id, c.username, c.full_name, c.minor,
           coalesce((select array_agg(ur.role_code order by ur.role_code)
                       from public.user_roles ur
                      where ur.user_id = c.id
                        and ur.role_code not in ('general', 'admin')), '{}'::text[]) as roles,
           array(select distinct s from unnest(
               coalesce((select tp.subjects from public.teacher_profiles tp where tp.user_id = c.id), '{}'::text[])
            || coalesce((select tu.subjects from public.tutor_profiles tu where tu.user_id = c.id), '{}'::text[])
            || coalesce((select lp.subjects_of_interest from public.learner_profiles lp where lp.user_id = c.id), '{}'::text[])
           ) s) as subjects,
           case when c.minor then null else d.name end as district_name
      from candidates c
      left join public.districts d on d.id = c.district_id
  )
  select e.id, e.username, e.full_name, e.roles, e.subjects, e.district_name
    from enriched e
   where (p_subject is null or p_subject = '' or p_subject = any(e.subjects))
   order by e.full_name nulls last
   limit least(greatest(coalesce(p_limit, 20), 1), 50)
  offset greatest(coalesce(p_offset, 0), 0);
$$;

revoke all on function public.search_people(text, text, integer, text, integer, integer) from public;
grant execute on function public.search_people(text, text, integer, text, integer, integer) to anon, authenticated;