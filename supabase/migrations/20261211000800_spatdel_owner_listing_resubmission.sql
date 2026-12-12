begin;

-- Members may edit only their own listings after review requests changes or rejection.
drop policy if exists "Members can update own listings needing changes" on public.properties;
create policy "Members can update own listings needing changes"
on public.properties for update to authenticated
using (
  submitted_by = (select auth.uid())
  and approval_status in ('rejected', 'changes_requested')
  and verified is false
)
with check (
  submitted_by = (select auth.uid())
  and approval_status = 'pending'
  and verified is false
);

grant update (
  title, price, beds, baths, sqm, image, images, flood, flood_risk,
  power, power_hours, location, type, listing_purpose, description, approval_status
) on public.properties to authenticated;

-- Preserve admin-controlled review metadata. A member can only resubmit a listing
-- from rejected/changes_requested to pending, while all moderation fields stay intact.
create or replace function public.spatdel_enforce_property_approval()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if public.spatdel_is_admin() then
    if new.approval_status is null then
      new.approval_status := 'pending';
    end if;

    new.verified := (new.approval_status = 'approved');

    if tg_op = 'UPDATE'
      and (
        new.approval_status is distinct from old.approval_status
        or new.verified is distinct from old.verified
      )
    then
      new.reviewed_by := auth.uid();
      new.reviewed_at := now();
    end if;
  else
    if tg_op = 'INSERT' then
      new.approval_status := 'pending';
      new.verified := false;
      new.reviewed_by := null;
      new.reviewed_at := null;
      new.review_note := null;
    else
      if new.approval_status is distinct from old.approval_status then
        if old.approval_status not in ('rejected', 'changes_requested')
          or new.approval_status <> 'pending'
        then
          raise exception 'Only listings needing changes can be resubmitted.';
        end if;
      end if;

      if new.verified is distinct from old.verified
        or new.reviewed_by is distinct from old.reviewed_by
        or new.reviewed_at is distinct from old.reviewed_at
        or new.review_note is distinct from old.review_note
      then
        raise exception 'Only SPATDEL administrators can change property review fields';
      end if;

      new.verified := false;
    end if;
  end if;

  return new;
end;
$$;

commit;
