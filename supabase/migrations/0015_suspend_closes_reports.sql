-- 0015_suspend_closes_reports.sql
-- Suspending a listing also closes its open reports, so they leave the admin queue.
-- (Deleting a listing already removes its reports along with it.)

create or replace function public.admin_suspend_listing(p_id uuid, p_reason text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  uid uuid := auth.uid();
  v_reason text := trim(coalesce(p_reason, ''));
  v_closed integer;
begin
  if uid is null or not public.has_role(uid, 'admin') then
    raise exception 'Only administrators can suspend listings' using errcode = '42501';
  end if;
  if char_length(v_reason) not between 3 and 500 then
    raise exception 'Reason must be 3 to 500 characters';
  end if;

  update public.listings
     set status = 'suspended',
         suspended_at = now(),
         suspension_reason = v_reason,
         updated_at = now()
   where id = p_id;

  if not found then
    raise exception 'Listing not found';
  end if;

  update public.listing_reports
     set status = 'actioned',
         reviewed_at = now()
   where listing_id = p_id and status = 'open';
  get diagnostics v_closed = row_count;

  insert into public.admin_actions (admin_id, action, details)
  values (uid, 'listing_suspended',
          jsonb_build_object('listing_id', p_id, 'reason', v_reason, 'reports_closed', v_closed));
end;
$$;