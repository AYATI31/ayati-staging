-- Keep browser roles read-only. Supabase's historical default grants include
-- TRUNCATE, REFERENCES, and TRIGGER even when DML grants are later revoked.

revoke insert, update, delete, truncate, references, trigger
on table
  public.clinics,
  public.clinic_memberships,
  public.patients,
  public.patient_insurance,
  public.caregiver_consents,
  public.caregiver_links,
  public.inquiries,
  public.journeys,
  public.journey_events,
  public.appointments,
  public.journey_requirements,
  public.care_actions,
  public.care_action_events,
  public.inquiry_status_events,
  public.pilot_product_events,
  public.audit_log_events
from anon, authenticated;

-- Server routes remain the only mutation surface. RLS still applies to direct
-- authenticated reads granted by earlier migrations.
grant select, insert, update, delete, truncate, references, trigger
on table
  public.clinics,
  public.clinic_memberships,
  public.patients,
  public.patient_insurance,
  public.caregiver_consents,
  public.caregiver_links,
  public.inquiries,
  public.journeys,
  public.journey_events,
  public.appointments,
  public.journey_requirements,
  public.care_actions,
  public.care_action_events,
  public.inquiry_status_events,
  public.pilot_product_events,
  public.audit_log_events
to service_role;

grant usage, select on all sequences in schema public to service_role;
