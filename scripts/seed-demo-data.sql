-- Database-only AYATI usability fixtures.
-- Run only in an isolated demo project after all migrations.
-- Use `npm run pilot:bootstrap` when Auth users and caregiver consent are required.

begin;

insert into public.clinics (
  accessibility_notes,
  area,
  claims_to_verify,
  description,
  emirate,
  helps_with,
  is_demo,
  missing_information,
  name,
  preparation_notes,
  profile_controlled,
  slug,
  status,
  suitable_for
) values (
  '{}',
  'Al Barsha',
  '{}',
  'Fictional facility used only for AYATI usability testing.',
  'Dubai',
  array['Pilot appointment coordination'],
  true,
  '{}',
  'AYATI Pilot Care Centre',
  '{}',
  true,
  'ayati-pilot-care-centre',
  'approved',
  array['AYATI usability testing']
)
on conflict (slug) do update set
  description = excluded.description,
  is_demo = true,
  name = excluded.name,
  status = excluded.status,
  updated_at = now();

select public.create_ayati_pilot_inquiry(
  jsonb_build_object(
    'clinic_slug', 'ayati-pilot-care-centre',
    'contact_value', '+971500009101',
    'insurance_provider', 'Basic network plan',
    'is_demo', true,
    'patient_name', 'Mariam Noor (Demo)',
    'preferred_language', 'Arabic',
    'reference', 'AYATI-DEMO-9101',
    'service_interest', 'Dental appointment enquiry',
    'summary', 'Fictional non-clinical enquiry for AYATI usability testing.'
  ),
  'seed:AYATI-DEMO-9101'
);

select public.create_ayati_pilot_inquiry(
  jsonb_build_object(
    'clinic_slug', 'ayati-pilot-care-centre',
    'contact_value', '+971500009102',
    'insurance_provider', 'Employer insurance',
    'is_demo', true,
    'patient_name', 'Omar Rahman (Demo)',
    'preferred_language', 'English',
    'reference', 'AYATI-DEMO-9102',
    'service_interest', 'Eye check appointment enquiry',
    'summary', 'Fictional non-clinical enquiry for AYATI usability testing.'
  ),
  'seed:AYATI-DEMO-9102'
);

select public.create_ayati_pilot_inquiry(
  jsonb_build_object(
    'clinic_slug', 'ayati-pilot-care-centre',
    'contact_value', '+971500009103',
    'insurance_provider', 'Self-pay',
    'is_demo', true,
    'patient_name', 'Sana Mehta (Demo)',
    'preferred_language', 'Hindi',
    'reference', 'AYATI-DEMO-9103',
    'service_interest', 'General clinic appointment enquiry',
    'summary', 'Fictional non-clinical enquiry for AYATI usability testing.'
  ),
  'seed:AYATI-DEMO-9103'
);

commit;
