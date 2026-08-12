create or replace function public.reset_ayati_demo_environment()
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_journeys integer;
  v_inquiries integer;
  v_patients integer;
  v_clinics integer;
begin
  select count(*) into v_journeys from public.journeys where is_demo = true;
  select count(*) into v_inquiries from public.inquiries where is_demo = true;
  select count(*) into v_patients from public.patients where is_demo = true;

  delete from public.pilot_product_events
  where journey_id in (select id from public.journeys where is_demo = true)
     or inquiry_reference in (select public_reference from public.inquiries where is_demo = true);

  delete from public.audit_log_events
  where patient_id in (select id from public.patients where is_demo = true)
     or clinic_id in (select id from public.clinics where is_demo = true)
     or metadata ->> 'is_demo' = 'true';

  -- Appointments restrict clinic deletion, so remove only appointments that
  -- belong to explicitly marked demo journeys or inquiries before parents.
  delete from public.appointments
  where journey_id in (select id from public.journeys where is_demo = true)
     or inquiry_id in (select id from public.inquiries where is_demo = true);

  delete from public.care_actions
  where patient_id in (select id from public.patients where is_demo = true)
     or inquiry_id in (select id from public.inquiries where is_demo = true)
     or organization_id in (select id from public.clinics where is_demo = true);

  delete from public.caregiver_links
  where dependent_patient_id in (select id from public.patients where is_demo = true);

  delete from public.caregiver_consents
  where patient_id in (select id from public.patients where is_demo = true);

  delete from public.pre_visit_forms
  where inquiry_id in (select id from public.inquiries where is_demo = true);

  delete from public.journeys where is_demo = true;
  delete from public.inquiries where is_demo = true;
  delete from public.patients where is_demo = true;

  -- Retain any demo-labelled clinic that still owns non-demo operational data.
  -- This prevents a reset from deleting or detaching a real pilot journey.
  with deleted as (
    delete from public.clinics clinic
    where clinic.is_demo = true
      and not exists (select 1 from public.appointments where clinic_id = clinic.id)
      and not exists (select 1 from public.inquiries where clinic_id = clinic.id)
      and not exists (select 1 from public.journeys where clinic_id = clinic.id)
    returning 1
  )
  select count(*) into v_clinics from deleted;

  return jsonb_build_object(
    'journeys_deleted', v_journeys,
    'inquiries_deleted', v_inquiries,
    'patients_deleted', v_patients,
    'clinics_deleted', v_clinics
  );
end;
$$;

revoke all on function public.reset_ayati_demo_environment()
from public, anon, authenticated;
grant execute on function public.reset_ayati_demo_environment()
to service_role;
