-- Run after a clean local migration reset.
-- This script is read-only and inserts no patient, clinic, or demo data.

do $$
declare
  missing_tables text[];
  required_tables constant text[] := array[
    'clinics',
    'clinic_memberships',
    'patients',
    'patient_insurance',
    'caregiver_consents',
    'caregiver_links',
    'inquiries',
    'journeys',
    'journey_events',
    'appointments',
    'journey_requirements',
    'care_actions',
    'care_action_events',
    'inquiry_status_events',
    'pilot_product_events',
    'audit_log_events'
  ];
begin
  select array_agg(table_name order by table_name)
  into missing_tables
  from unnest(required_tables) as table_name
  where to_regclass(format('public.%I', table_name)) is null;

  if missing_tables is not null then
    raise exception 'Missing AYATI foundation tables: %', missing_tables;
  end if;

  if exists (
    select 1
    from pg_class c
    where c.relnamespace = 'public'::regnamespace
      and c.relname = any(required_tables)
      and not c.relrowsecurity
  ) then
    raise exception 'RLS is not enabled on every AYATI foundation table';
  end if;

  if exists (
    select 1
    from information_schema.role_table_grants g
    where g.table_schema = 'public'
      and g.table_name = any(required_tables)
      and g.grantee in ('anon', 'authenticated')
      and g.privilege_type in ('INSERT', 'UPDATE', 'DELETE', 'TRUNCATE', 'TRIGGER', 'REFERENCES')
  ) then
    raise exception 'A browser role has write privileges on an AYATI foundation table';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'caregiver_consents'
  ) then
    raise exception 'caregiver_consents has no RLS policy';
  end if;

  if position(
    'caregiver_consents'
    in pg_get_functiondef('public.ayati_caregiver_has_permission(uuid,text)'::regprocedure)
  ) = 0 then
    raise exception 'Caregiver authorization is not consent-backed';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'inquiry_status_events'
      and policyname in (
        'Patients read patient visible status history',
        'Caregivers read patient visible status history'
      )
      and qual ilike '%patient_visible%'
  ) then
    raise exception 'Patient status history is not visibility-filtered';
  end if;

  if not exists (
    select 1
    from pg_policies
    where schemaname = 'public'
      and tablename = 'care_action_events'
      and policyname in (
        'Patients read own care action events',
        'Caregivers read dependent care action events'
      )
      and qual ilike '%patient_visible%'
  ) then
    raise exception 'Care Action history is not visibility-filtered';
  end if;

  if has_function_privilege('anon', 'public.transition_ayati_journey(text,text,text,uuid,jsonb,text)', 'execute')
     or has_function_privilege('authenticated', 'public.transition_ayati_journey(text,text,text,uuid,jsonb,text)', 'execute') then
    raise exception 'Canonical journey transition is callable by a browser role';
  end if;

  if not has_function_privilege('service_role', 'public.transition_ayati_journey(text,text,text,uuid,jsonb,text)', 'execute') then
    raise exception 'Service role cannot execute canonical journey transitions';
  end if;
end $$;

select
  'AYATI staging Supabase foundation verified' as result,
  now() as verified_at;
