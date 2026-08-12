-- Pending is an operational inquiry projection, not a second journey state
-- machine. Project information events onto the queue status after the
-- canonical journey transition is recorded.

create or replace function public.project_information_event_to_inquiry_status()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.event_type = 'INFORMATION_REQUESTED' then
    update public.inquiries as inquiry
    set status = 'needs_more_info',
        booking_status = 'contacted',
        updated_at = now()
    from public.journeys as journey
    where journey.id = new.journey_id
      and inquiry.id = journey.inquiry_id;
  elsif new.event_type = 'INFORMATION_PROVIDED' then
    update public.inquiries as inquiry
    set status = 'contacted',
        booking_status = 'contacted',
        updated_at = now()
    from public.journeys as journey
    where journey.id = new.journey_id
      and inquiry.id = journey.inquiry_id;
  end if;

  return new;
end;
$$;

revoke all on function public.project_information_event_to_inquiry_status()
from public, anon, authenticated;
grant execute on function public.project_information_event_to_inquiry_status()
to service_role;

drop trigger if exists project_information_event_to_inquiry_status
on public.journey_events;

create trigger project_information_event_to_inquiry_status
after insert on public.journey_events
for each row execute function public.project_information_event_to_inquiry_status();
