-- AYATI pilot journey orchestration.
-- Canonical state lives in journeys; journey_events is the immutable transition log.
-- Product boundary: operational healthcare coordination only. Do not store diagnoses,
-- treatment notes, prescriptions, raw identity documents, or raw insurance cards here.

create extension if not exists "pgcrypto";

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

alter table public.clinics
  add column if not exists is_demo boolean not null default false;

alter table public.patients
  add column if not exists is_demo boolean not null default false;

alter table public.inquiries
  add column if not exists is_demo boolean not null default false;

alter table public.journeys
  add column if not exists public_reference text,
  add column if not exists current_stage text not null default 'received',
  add column if not exists responsible_party text not null default 'clinic',
  add column if not exists blocking_reason text,
  add column if not exists action_status text not null default 'pending',
  add column if not exists current_action_id uuid,
  add column if not exists is_demo boolean not null default false;

alter table public.journey_events
  add column if not exists event_key text,
  add column if not exists previous_stage text,
  add column if not exists new_stage text,
  add column if not exists patient_visible boolean not null default false,
  add column if not exists patient_copy_en text,
  add column if not exists patient_copy_ar text,
  add column if not exists idempotency_key text;

do $$
begin
  if exists (
    select 1 from pg_constraint
    where conrelid = 'public.journey_events'::regclass
      and conname = 'journey_events_actor_type_check'
  ) then
    alter table public.journey_events drop constraint journey_events_actor_type_check;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journey_events'::regclass
      and conname = 'journey_events_actor_type_check'
  ) then
    alter table public.journey_events
      add constraint journey_events_actor_type_check
      check (actor_type in ('patient', 'caregiver', 'clinic_staff', 'ayati_admin', 'system'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journeys'::regclass
      and conname = 'journeys_current_stage_check'
  ) then
    alter table public.journeys
      add constraint journeys_current_stage_check
      check (current_stage in ('received', 'reviewing', 'appointment_offered', 'appointment_confirmed', 'care_completed'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journeys'::regclass
      and conname = 'journeys_responsible_party_check'
  ) then
    alter table public.journeys
      add constraint journeys_responsible_party_check
      check (responsible_party in ('patient', 'caregiver', 'clinic', 'insurer', 'none'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journeys'::regclass
      and conname = 'journeys_action_status_check'
  ) then
    alter table public.journeys
      add constraint journeys_action_status_check
      check (action_status in ('pending', 'blocked', 'ready', 'completed', 'cancelled'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.journeys'::regclass
      and conname = 'journeys_current_action_id_fkey'
  ) then
    alter table public.journeys
      add constraint journeys_current_action_id_fkey
      foreign key (current_action_id) references public.care_actions(id) on delete set null;
  end if;
end $$;

update public.journeys journey
set public_reference = inquiry.public_reference
from public.inquiries inquiry
where journey.inquiry_id = inquiry.id
  and journey.public_reference is null;

create unique index if not exists journeys_public_reference_key
on public.journeys(public_reference)
where public_reference is not null;

create unique index if not exists journeys_one_per_inquiry_key
on public.journeys(inquiry_id)
where inquiry_id is not null;

create unique index if not exists journey_events_idempotency_key
on public.journey_events(journey_id, idempotency_key)
where idempotency_key is not null;

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique default ('APT-' || upper(left(replace(gen_random_uuid()::text, '-', ''), 16))),
  journey_id uuid not null references public.journeys(id) on delete cascade,
  inquiry_id uuid null references public.inquiries(id) on delete set null,
  clinic_id uuid not null references public.clinics(id) on delete restrict,
  status text not null default 'offered'
    constraint appointments_status_check
    check (status in ('offered', 'confirmed', 'superseded', 'cancelled', 'completed')),
  starts_at timestamptz,
  timezone text not null default 'Asia/Dubai',
  patient_copy_en text,
  patient_copy_ar text,
  offered_by uuid null references auth.users(id) on delete set null,
  confirmed_by uuid null references auth.users(id) on delete set null,
  confirmed_at timestamptz,
  is_demo boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint appointments_confirmation_check check (
    (status = 'confirmed' and confirmed_at is not null)
    or status <> 'confirmed'
  )
);

create table if not exists public.access_requirements (
  id uuid primary key default gen_random_uuid(),
  payer_id uuid null references public.insurance_providers(id) on delete set null,
  network_name text,
  facility_id uuid not null references public.clinics(id) on delete cascade,
  service_id uuid null references public.services(id) on delete set null,
  requirement_type text not null
    constraint access_requirements_type_check
    check (requirement_type in ('insurance', 'identity', 'referral', 'report', 'availability', 'approval', 'other')),
  requirement_label text not null,
  requirement_source text not null,
  verification_status text not null default 'unverified'
    constraint access_requirements_verification_check
    check (verification_status in ('unverified', 'facility_confirmed', 'payer_confirmed', 'system_confirmed')),
  effective_date date,
  notes text,
  active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.journey_requirements (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.journeys(id) on delete cascade,
  access_requirement_id uuid null references public.access_requirements(id) on delete set null,
  requirement_type text not null
    constraint journey_requirements_type_check
    check (requirement_type in ('insurance', 'identity', 'referral', 'report', 'availability', 'approval', 'other')),
  requirement_label text not null,
  requirement_source text not null,
  verification_status text not null default 'unverified'
    constraint journey_requirements_verification_check
    check (verification_status in ('unverified', 'facility_confirmed', 'payer_confirmed', 'system_confirmed')),
  status text not null default 'outstanding'
    constraint journey_requirements_status_check
    check (status in ('outstanding', 'acknowledged', 'received', 'cleared', 'cancelled')),
  responsible_party text not null default 'patient'
    constraint journey_requirements_party_check
    check (responsible_party in ('patient', 'caregiver', 'clinic', 'insurer')),
  patient_copy_en text not null,
  patient_copy_ar text,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pilot_product_events (
  id uuid primary key default gen_random_uuid(),
  event_name text not null
    constraint pilot_product_events_name_check
    check (event_name in (
      'home_viewed',
      'start_here_opened',
      'journey_opened',
      'journey_expanded',
      'appointment_offer_viewed',
      'appointment_confirm_clicked',
      'appointment_confirm_success',
      'request_info_viewed',
      'document_action_started',
      'caregiver_switched',
      'navigation_back',
      'error_encountered'
    )),
  surface text not null
    constraint pilot_product_events_surface_check
    check (surface in ('patient', 'caregiver', 'clinic', 'admin')),
  session_id_hash text not null,
  journey_id uuid null references public.journeys(id) on delete set null,
  inquiry_reference text,
  metadata jsonb not null default '{}'::jsonb
    constraint pilot_product_events_metadata_check check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table if not exists private.api_rate_limits (
  scope text not null,
  identifier_hash text not null,
  bucket_start timestamptz not null,
  request_count integer not null default 1,
  updated_at timestamptz not null default now(),
  primary key (scope, identifier_hash, bucket_start)
);

alter table public.caregiver_consents
  alter column permission_scope set default '{"view": true, "coordinate": true, "upload": false, "confirm": true, "full_coordination": false}'::jsonb;

alter table public.caregiver_links
  alter column permission_scope set default '{"view": true, "coordinate": true, "upload": false, "confirm": true, "full_coordination": false}'::jsonb;

update public.caregiver_consents
set permission_scope = permission_scope || jsonb_build_object(
  'view', coalesce((permission_scope ->> 'view')::boolean, (permission_scope ->> 'read')::boolean, false),
  'coordinate', coalesce((permission_scope ->> 'coordinate')::boolean, (permission_scope ->> 'book')::boolean, false),
  'upload', coalesce((permission_scope ->> 'upload')::boolean, false),
  'confirm', coalesce((permission_scope ->> 'confirm')::boolean, (permission_scope ->> 'book')::boolean, false),
  'full_coordination', coalesce((permission_scope ->> 'full_coordination')::boolean, false)
);

update public.caregiver_links
set permission_scope = permission_scope || jsonb_build_object(
  'view', coalesce((permission_scope ->> 'view')::boolean, (permission_scope ->> 'read')::boolean, false),
  'coordinate', coalesce((permission_scope ->> 'coordinate')::boolean, (permission_scope ->> 'book')::boolean, false),
  'upload', coalesce((permission_scope ->> 'upload')::boolean, false),
  'confirm', coalesce((permission_scope ->> 'confirm')::boolean, (permission_scope ->> 'book')::boolean, false),
  'full_coordination', coalesce((permission_scope ->> 'full_coordination')::boolean, false)
);

create or replace function public.ayati_caregiver_has_permission(
  target_patient_id uuid,
  required_permission text
)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.caregiver_links link
    join public.caregiver_consents consent
      on consent.id = link.consent_id
      and consent.patient_id = link.dependent_patient_id
      and consent.caregiver_user_id = link.caregiver_user_id
    where link.dependent_patient_id = target_patient_id
      and link.caregiver_user_id = (select auth.uid())
      and consent.status = 'active'
      and consent.decided_at is not null
      and consent.revoked_at is null
      and (consent.expires_at is null or consent.expires_at > now())
      and (
        coalesce((link.permission_scope ->> 'full_coordination')::boolean, false)
        or coalesce((consent.permission_scope ->> 'full_coordination')::boolean, false)
        or (
          coalesce((link.permission_scope ->> lower(required_permission))::boolean, false)
          and coalesce((consent.permission_scope ->> lower(required_permission))::boolean, false)
        )
      )
  );
$$;

create or replace function public.ayati_is_caregiver_for_patient(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.ayati_caregiver_has_permission(target_patient_id, 'view');
$$;

revoke all on function public.ayati_caregiver_has_permission(uuid, text) from public, anon;
revoke all on function public.ayati_is_caregiver_for_patient(uuid) from public, anon;
grant execute on function public.ayati_caregiver_has_permission(uuid, text) to authenticated, service_role;
grant execute on function public.ayati_is_caregiver_for_patient(uuid) to authenticated, service_role;

create or replace function public.consume_api_rate_limit(
  p_scope text,
  p_identifier_hash text,
  p_limit integer,
  p_window_seconds integer
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_bucket_start timestamptz;
  v_count integer;
begin
  if p_scope is null or p_identifier_hash is null or p_limit < 1 or p_window_seconds < 1 then
    return false;
  end if;

  v_bucket_start := to_timestamp(
    floor(extract(epoch from now()) / p_window_seconds) * p_window_seconds
  );

  insert into private.api_rate_limits(scope, identifier_hash, bucket_start, request_count)
  values (p_scope, p_identifier_hash, v_bucket_start, 1)
  on conflict (scope, identifier_hash, bucket_start)
  do update set
    request_count = private.api_rate_limits.request_count + 1,
    updated_at = now()
  returning request_count into v_count;

  return v_count <= p_limit;
end;
$$;

revoke all on function public.consume_api_rate_limit(text, text, integer, integer) from public, anon, authenticated;
grant execute on function public.consume_api_rate_limit(text, text, integer, integer) to service_role;

create or replace function public.create_ayati_pilot_inquiry(
  p_payload jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_clinic public.clinics%rowtype;
  v_patient public.patients%rowtype;
  v_inquiry public.inquiries%rowtype;
  v_journey public.journeys%rowtype;
  v_action public.care_actions%rowtype;
  v_reference text;
  v_phone text;
  v_language_code text;
  v_urgency public.urgency_level;
  v_is_demo boolean;
begin
  if jsonb_typeof(p_payload) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid inquiry payload.';
  end if;

  select * into v_clinic
  from public.clinics
  where slug = nullif(trim(p_payload ->> 'clinic_slug'), '')
    and status <> 'archived'
  limit 1;

  if v_clinic.id is null then
    raise exception using errcode = '22023', message = 'Clinic was not found.';
  end if;

  if nullif(trim(p_payload ->> 'patient_name'), '') is null
     or nullif(trim(p_payload ->> 'contact_value'), '') is null
     or nullif(trim(p_payload ->> 'service_interest'), '') is null then
    raise exception using errcode = '22023', message = 'Patient, contact, and service interest are required.';
  end if;

  v_reference := upper(coalesce(
    nullif(trim(p_payload ->> 'reference'), ''),
    'AYATI-' || left(replace(gen_random_uuid()::text, '-', ''), 12)
  ));

  if v_reference !~ '^AYATI-[A-Z0-9-]{6,48}$' then
    raise exception using errcode = '22023', message = 'Invalid inquiry reference.';
  end if;

  if p_idempotency_key is not null then
    select journey.* into v_journey
    from public.journeys journey
    join public.journey_events event on event.journey_id = journey.id
    where event.idempotency_key = p_idempotency_key
    order by event.created_at desc
    limit 1;

    if v_journey.id is not null then
      v_reference := v_journey.public_reference;

      return jsonb_build_object(
        'reference', v_reference,
        'journey_id', v_journey.id,
        'stage', v_journey.current_stage,
        'idempotent', true
      );
    end if;
  end if;

  v_phone := '+' || regexp_replace(p_payload ->> 'contact_value', '[^0-9]', '', 'g');
  if length(v_phone) < 9 or length(v_phone) > 16 then
    raise exception using errcode = '22023', message = 'A valid phone number is required.';
  end if;

  v_urgency := case lower(coalesce(p_payload ->> 'urgency', 'routine'))
    when 'urgent' then 'urgent'::public.urgency_level
    when 'soon' then 'soon'::public.urgency_level
    else 'routine'::public.urgency_level
  end;
  v_is_demo := coalesce((p_payload ->> 'is_demo')::boolean, false);

  select language.code into v_language_code
  from public.languages language
  where language.code = nullif(trim(p_payload ->> 'preferred_language_code'), '')
  limit 1;

  insert into public.patients(
    full_name,
    phone_e164,
    city,
    preferred_language_code,
    is_demo
  ) values (
    trim(p_payload ->> 'patient_name'),
    v_phone,
    nullif(trim(p_payload ->> 'city'), ''),
    v_language_code,
    v_is_demo
  )
  on conflict (phone_e164) do update set
    full_name = excluded.full_name,
    city = coalesce(excluded.city, public.patients.city),
    preferred_language_code = coalesce(excluded.preferred_language_code, public.patients.preferred_language_code),
    is_demo = public.patients.is_demo or excluded.is_demo
  returning * into v_patient;

  insert into public.inquiries(
    public_reference,
    clinic_id,
    clinic_slug,
    patient_id,
    patient_name,
    contact_value,
    patient_for,
    preferred_language_code,
    preferred_language_text,
    service_interest,
    urgency,
    status,
    booking_status,
    summary,
    insurance_provider_text,
    accessibility_needs,
    source_channel,
    next_best_action,
    is_demo
  ) values (
    v_reference,
    v_clinic.id,
    v_clinic.slug,
    v_patient.id,
    v_patient.full_name,
    v_phone,
    nullif(trim(p_payload ->> 'patient_for'), ''),
    v_language_code,
    coalesce(nullif(trim(p_payload ->> 'preferred_language'), ''), 'English'),
    trim(p_payload ->> 'service_interest'),
    v_urgency,
    'new',
    'new',
    coalesce(nullif(trim(p_payload ->> 'summary'), ''), trim(p_payload ->> 'service_interest')),
    nullif(trim(p_payload ->> 'insurance_provider'), ''),
    nullif(trim(p_payload ->> 'accessibility_needs'), ''),
    coalesce(nullif(trim(p_payload ->> 'source_channel'), ''), 'web'),
    '{"title":"Clinic review","responsible_party":"clinic","status":"pending"}'::jsonb,
    v_is_demo
  )
  returning * into v_inquiry;

  insert into public.pre_visit_forms(
    inquiry_id,
    clinic_id,
    clinic_slug,
    concern,
    duration,
    worry,
    has_reports,
    preferred_language_text,
    patient_for,
    urgency,
    insurance_provider_text,
    budget_preference,
    accessibility_needs,
    summary
  ) values (
    v_inquiry.id,
    v_clinic.id,
    v_clinic.slug,
    trim(p_payload ->> 'service_interest'),
    coalesce(nullif(trim(p_payload ->> 'duration'), ''), 'Not stated'),
    nullif(trim(p_payload ->> 'worry'), ''),
    coalesce((p_payload ->> 'has_reports')::boolean, false),
    v_inquiry.preferred_language_text,
    v_inquiry.patient_for,
    v_urgency,
    v_inquiry.insurance_provider_text,
    nullif(trim(p_payload ->> 'budget_preference'), ''),
    v_inquiry.accessibility_needs,
    v_inquiry.summary
  );

  insert into public.journeys(
    public_reference,
    patient_id,
    clinic_id,
    inquiry_id,
    journey_type,
    source_channel,
    status,
    current_stage,
    responsible_party,
    action_status,
    next_best_action,
    is_demo
  ) values (
    v_reference,
    v_patient.id,
    v_clinic.id,
    v_inquiry.id,
    case when coalesce(p_payload ->> 'patient_for', '') ilike '%caregiver%' then 'caregiver' else 'general' end,
    v_inquiry.source_channel,
    'awaiting_booking',
    'received',
    'clinic',
    'pending',
    v_inquiry.next_best_action,
    v_is_demo
  ) returning * into v_journey;

  insert into public.care_actions(
    organization_id,
    patient_id,
    inquiry_id,
    patient_display_name,
    patient_phone_last4,
    title,
    patient_instruction,
    action_type,
    source_type,
    source_system,
    source_reference,
    status,
    responsible_party,
    blocker_type,
    nothing_required_from_patient
  ) values (
    v_clinic.id,
    v_patient.id,
    v_inquiry.id,
    v_patient.full_name,
    right(regexp_replace(v_phone, '[^0-9]', '', 'g'), 4),
    'Review enquiry',
    'Nothing is needed from you while the clinic reviews your request.',
    'administrative',
    'manual',
    'AYATI',
    v_reference,
    'waiting_on_clinic',
    'clinic',
    'clinic_response',
    true
  ) returning * into v_action;

  update public.journeys
  set current_action_id = v_action.id
  where id = v_journey.id;

  insert into public.care_action_events(
    care_action_id,
    organization_id,
    event_type,
    actor_type,
    to_status,
    patient_visible,
    patient_copy_en,
    metadata
  ) values (
    v_action.id,
    v_clinic.id,
    'action_created',
    'system',
    'waiting_on_clinic',
    true,
    'The clinic is reviewing your request.',
    jsonb_build_object('journey_id', v_journey.id)
  );

  insert into public.journey_events(
    journey_id,
    event_type,
    event_key,
    actor_type,
    previous_stage,
    new_stage,
    patient_visible,
    patient_copy_en,
    idempotency_key,
    payload
  ) values (
    v_journey.id,
    'INQUIRY_CREATED',
    'inquiry_created',
    'system',
    null,
    'received',
    true,
    'Your request was received.',
    p_idempotency_key,
    jsonb_build_object('inquiry_reference', v_reference)
  );

  insert into public.inquiry_status_events(
    inquiry_id,
    status,
    note,
    patient_visible,
    patient_copy_en,
    actor_type,
    source,
    idempotency_key
  ) values (
    v_inquiry.id,
    'new',
    'Inquiry created',
    true,
    'Your request was received.',
    'system',
    'journey_engine',
    p_idempotency_key
  );

  insert into public.audit_log_events(
    actor_role,
    action,
    entity_type,
    entity_id,
    surface,
    clinic_id,
    patient_id,
    request_id,
    metadata
  ) values (
    'system',
    'journey.created',
    'inquiry',
    v_reference,
    'api',
    v_clinic.id,
    v_patient.id,
    p_idempotency_key,
    jsonb_build_object('journey_id', v_journey.id, 'is_demo', v_is_demo)
  );

  return jsonb_build_object(
    'reference', v_reference,
    'inquiry_id', v_inquiry.id,
    'journey_id', v_journey.id,
    'patient_id', v_patient.id,
    'stage', 'received',
    'current_action_id', v_action.id,
    'idempotent', false
  );
end;
$$;

revoke all on function public.create_ayati_pilot_inquiry(jsonb, text) from public, anon, authenticated;
grant execute on function public.create_ayati_pilot_inquiry(jsonb, text) to service_role;

create or replace function public.transition_ayati_journey(
  p_reference text,
  p_event_type text,
  p_actor_type text,
  p_actor_id uuid default null,
  p_metadata jsonb default '{}'::jsonb,
  p_idempotency_key text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_journey public.journeys%rowtype;
  v_inquiry public.inquiries%rowtype;
  v_patient public.patients%rowtype;
  v_previous_stage text;
  v_new_stage text;
  v_event_type text;
  v_patient_copy text;
  v_inquiry_status public.inquiry_status;
  v_booking_status text;
  v_responsible_party text;
  v_blocking_reason text;
  v_action_status text;
  v_action_title text;
  v_action_instruction text;
  v_action_type text;
  v_care_action_status text;
  v_care_action_party text;
  v_blocker_type text;
  v_nothing_required boolean;
  v_action public.care_actions%rowtype;
  v_previous_action public.care_actions%rowtype;
  v_appointment public.appointments%rowtype;
  v_requirement public.journey_requirements%rowtype;
  v_continuity_event text;
  v_continuity_actor text;
begin
  if p_reference is null or jsonb_typeof(coalesce(p_metadata, '{}'::jsonb)) <> 'object' then
    raise exception using errcode = '22023', message = 'Invalid journey transition payload.';
  end if;

  v_event_type := upper(trim(p_event_type));
  if v_event_type not in (
    'CLINIC_REVIEW_STARTED',
    'INFORMATION_REQUESTED',
    'INFORMATION_PROVIDED',
    'APPOINTMENT_OFFERED',
    'ALTERNATE_APPOINTMENT_OFFERED',
    'APPOINTMENT_CONFIRMED',
    'REMINDER_SENT',
    'CARE_COMPLETED'
  ) then
    raise exception using errcode = '22023', message = 'Unsupported journey transition.';
  end if;

  if p_actor_type not in ('patient', 'caregiver', 'clinic_staff', 'ayati_admin', 'system') then
    raise exception using errcode = '22023', message = 'Unsupported journey actor.';
  end if;

  select journey.* into v_journey
  from public.journeys journey
  join public.inquiries inquiry on inquiry.id = journey.inquiry_id
  where journey.public_reference = upper(trim(p_reference))
     or inquiry.public_reference = upper(trim(p_reference))
  order by journey.created_at desc
  limit 1
  for update of journey;

  if v_journey.id is null then
    raise exception using errcode = 'P0002', message = 'Journey was not found.';
  end if;

  if p_idempotency_key is not null and exists (
    select 1
    from public.journey_events
    where journey_id = v_journey.id
      and idempotency_key = p_idempotency_key
  ) then
    return jsonb_build_object(
      'reference', v_journey.public_reference,
      'journey_id', v_journey.id,
      'stage', v_journey.current_stage,
      'current_action_id', v_journey.current_action_id,
      'idempotent', true
    );
  end if;

  select * into v_inquiry from public.inquiries where id = v_journey.inquiry_id;
  select * into v_patient from public.patients where id = v_journey.patient_id;
  v_previous_stage := v_journey.current_stage;
  v_new_stage := v_previous_stage;
  v_responsible_party := v_journey.responsible_party;
  v_blocking_reason := v_journey.blocking_reason;
  v_action_status := v_journey.action_status;
  v_nothing_required := false;

  if v_event_type = 'CLINIC_REVIEW_STARTED' then
    if v_previous_stage not in ('received', 'reviewing') then
      raise exception using errcode = 'P0001', message = 'Clinic review cannot start from the current stage.';
    end if;
    v_new_stage := 'reviewing';
    v_patient_copy := 'The clinic is reviewing your request.';
    v_responsible_party := 'clinic';
    v_blocking_reason := null;
    v_action_status := 'pending';
    v_action_title := 'Review enquiry';
    v_action_instruction := 'Nothing is needed from you while the clinic reviews your request.';
    v_action_type := 'administrative';
    v_care_action_status := 'waiting_on_clinic';
    v_care_action_party := 'clinic';
    v_blocker_type := 'clinic_response';
    v_nothing_required := true;
    v_continuity_event := 'coordinator_called';
  elsif v_event_type = 'INFORMATION_REQUESTED' then
    if v_previous_stage = 'care_completed' then
      raise exception using errcode = 'P0001', message = 'Information cannot be requested for a completed journey.';
    end if;
    if nullif(trim(p_metadata ->> 'requirement_label'), '') is null then
      raise exception using errcode = '22023', message = 'The required information must be specified.';
    end if;
    v_patient_copy := coalesce(nullif(trim(p_metadata ->> 'patient_copy'), ''), 'The clinic needs more information to continue.');
    v_responsible_party := case when p_metadata ->> 'responsible_party' = 'caregiver' then 'caregiver' else 'patient' end;
    v_blocking_reason := trim(p_metadata ->> 'requirement_label');
    v_action_status := 'blocked';
    v_action_title := 'Share ' || trim(p_metadata ->> 'requirement_label');
    v_action_instruction := v_patient_copy;
    v_action_type := case when p_metadata ->> 'requirement_type' = 'insurance' then 'insurance' else 'document' end;
    v_care_action_status := case when v_responsible_party = 'caregiver' then 'waiting_on_caregiver' else 'waiting_on_patient' end;
    v_care_action_party := v_responsible_party;
    v_blocker_type := case
      when p_metadata ->> 'requirement_type' = 'insurance' then 'approval_pending'
      when p_metadata ->> 'requirement_type' = 'referral' then 'missing_referral'
      else 'missing_document'
    end;
    v_continuity_event := case when p_metadata ->> 'requirement_type' = 'insurance' then 'insurance_requested' else 'missing_information_requested' end;

    insert into public.journey_requirements(
      journey_id,
      requirement_type,
      requirement_label,
      requirement_source,
      verification_status,
      status,
      responsible_party,
      patient_copy_en,
      patient_copy_ar
    ) values (
      v_journey.id,
      case
        when p_metadata ->> 'requirement_type' in ('insurance', 'identity', 'referral', 'report', 'availability', 'approval', 'other')
          then p_metadata ->> 'requirement_type'
        else 'other'
      end,
      trim(p_metadata ->> 'requirement_label'),
      coalesce(nullif(trim(p_metadata ->> 'requirement_source'), ''), 'clinic_coordinator'),
      case
        when p_metadata ->> 'verification_status' in ('facility_confirmed', 'payer_confirmed', 'system_confirmed')
          then p_metadata ->> 'verification_status'
        else 'unverified'
      end,
      'outstanding',
      v_responsible_party,
      v_patient_copy,
      nullif(trim(p_metadata ->> 'patient_copy_ar'), '')
    ) returning * into v_requirement;
  elsif v_event_type = 'INFORMATION_PROVIDED' then
    if v_previous_stage = 'care_completed' then
      raise exception using errcode = 'P0001', message = 'A completed journey cannot receive new information.';
    end if;
    select requirement.* into v_requirement
    from public.journey_requirements requirement
    where requirement.journey_id = v_journey.id
      and requirement.status in ('outstanding', 'acknowledged')
      and (
        nullif(p_metadata ->> 'requirement_id', '') is null
        or requirement.id::text = p_metadata ->> 'requirement_id'
      )
    order by requirement.created_at desc
    limit 1
    for update;

    if v_requirement.id is null then
      raise exception using errcode = 'P0002', message = 'No outstanding information request was found.';
    end if;

    update public.journey_requirements
    set status = 'received', resolved_at = now()
    where id = v_requirement.id;

    v_patient_copy := 'The clinic received the requested information.';
    v_responsible_party := 'clinic';
    v_blocking_reason := null;
    v_action_status := 'pending';
    v_action_title := 'Review received information';
    v_action_instruction := 'Nothing is needed from you while the clinic reviews the information.';
    v_action_type := 'administrative';
    v_care_action_status := 'waiting_on_clinic';
    v_care_action_party := 'clinic';
    v_blocker_type := 'clinic_response';
    v_nothing_required := true;
    v_continuity_event := case when v_requirement.requirement_type = 'insurance' then 'insurance_confirmed' else 'status_changed' end;
  elsif v_event_type in ('APPOINTMENT_OFFERED', 'ALTERNATE_APPOINTMENT_OFFERED') then
    if v_previous_stage not in ('received', 'reviewing', 'appointment_offered', 'appointment_confirmed') then
      raise exception using errcode = 'P0001', message = 'An appointment cannot be offered from the current stage.';
    end if;

    update public.appointments
    set status = 'superseded'
    where journey_id = v_journey.id and status = 'offered';

    insert into public.appointments(
      journey_id,
      inquiry_id,
      clinic_id,
      status,
      starts_at,
      timezone,
      patient_copy_en,
      patient_copy_ar,
      offered_by,
      is_demo
    ) values (
      v_journey.id,
      v_inquiry.id,
      v_journey.clinic_id,
      'offered',
      case when nullif(p_metadata ->> 'starts_at', '') is null then null else (p_metadata ->> 'starts_at')::timestamptz end,
      coalesce(nullif(p_metadata ->> 'timezone', ''), 'Asia/Dubai'),
      coalesce(nullif(trim(p_metadata ->> 'patient_copy'), ''), 'An appointment is available for you to confirm.'),
      nullif(trim(p_metadata ->> 'patient_copy_ar'), ''),
      p_actor_id,
      v_journey.is_demo
    ) returning * into v_appointment;

    v_new_stage := 'appointment_offered';
    v_patient_copy := 'An appointment is available for you to confirm.';
    v_responsible_party := case when p_metadata ->> 'responsible_party' = 'caregiver' then 'caregiver' else 'patient' end;
    v_blocking_reason := 'Appointment confirmation';
    v_action_status := 'ready';
    v_action_title := 'Confirm appointment';
    v_action_instruction := v_patient_copy;
    v_action_type := 'appointment';
    v_care_action_status := case when v_responsible_party = 'caregiver' then 'waiting_on_caregiver' else 'waiting_on_patient' end;
    v_care_action_party := v_responsible_party;
    v_blocker_type := 'patient_decision';
    v_continuity_event := 'appointment_offered';
  elsif v_event_type = 'APPOINTMENT_CONFIRMED' then
    if v_previous_stage <> 'appointment_offered' then
      raise exception using errcode = 'P0001', message = 'Only an offered appointment can be confirmed.';
    end if;

    select appointment.* into v_appointment
    from public.appointments appointment
    where appointment.journey_id = v_journey.id
      and appointment.status = 'offered'
    order by appointment.created_at desc
    limit 1
    for update;

    if v_appointment.id is null then
      raise exception using errcode = 'P0002', message = 'No offered appointment was found.';
    end if;

    update public.appointments
    set status = 'confirmed', confirmed_by = p_actor_id, confirmed_at = now()
    where id = v_appointment.id;

    v_new_stage := 'appointment_confirmed';
    v_patient_copy := 'Your appointment is confirmed.';
    v_responsible_party := 'clinic';
    v_blocking_reason := null;
    v_action_status := 'pending';
    v_action_title := 'Prepare confirmed appointment';
    v_action_instruction := 'Nothing is needed from you right now.';
    v_action_type := 'appointment';
    v_care_action_status := 'waiting_on_clinic';
    v_care_action_party := 'clinic';
    v_blocker_type := 'clinic_response';
    v_nothing_required := true;
    v_continuity_event := 'appointment_booked';
  elsif v_event_type = 'REMINDER_SENT' then
    if v_previous_stage = 'care_completed' then
      raise exception using errcode = 'P0001', message = 'A reminder cannot be sent for a completed journey.';
    end if;
    v_patient_copy := 'A reminder was sent.';
    v_action_title := null;
    v_continuity_event := 'reminder_sent';
  elsif v_event_type = 'CARE_COMPLETED' then
    if v_previous_stage <> 'appointment_confirmed' then
      raise exception using errcode = 'P0001', message = 'Care can only be completed after appointment confirmation.';
    end if;
    v_new_stage := 'care_completed';
    v_patient_copy := 'This care step is complete.';
    v_responsible_party := 'none';
    v_blocking_reason := null;
    v_action_status := 'completed';
    v_action_title := null;
    v_continuity_event := 'journey_completed';
  end if;

  if v_journey.current_action_id is not null and v_event_type <> 'REMINDER_SENT' then
    select * into v_previous_action
    from public.care_actions
    where id = v_journey.current_action_id
    for update;

    update public.care_actions
    set status = 'completed', completed_at = now()
    where id = v_journey.current_action_id
      and status not in ('completed', 'cancelled');

    insert into public.care_action_events(
      care_action_id,
      organization_id,
      event_type,
      actor_type,
      actor_id,
      from_status,
      to_status,
      patient_visible,
      patient_copy_en,
      metadata
    )
    select
      v_previous_action.id,
      v_previous_action.organization_id,
      'action_completed',
      p_actor_type,
      p_actor_id,
      v_previous_action.status,
      'completed',
      true,
      v_patient_copy,
      jsonb_build_object('journey_event', v_event_type)
    where v_previous_action.id is not null
      and v_previous_action.status not in ('completed', 'cancelled');
  end if;

  if v_action_title is not null then
    insert into public.care_actions(
      organization_id,
      patient_id,
      inquiry_id,
      patient_display_name,
      patient_phone_last4,
      title,
      patient_instruction,
      action_type,
      source_type,
      source_system,
      source_reference,
      status,
      responsible_party,
      blocker_type,
      due_at,
      nothing_required_from_patient
    ) values (
      v_journey.clinic_id,
      v_journey.patient_id,
      v_journey.inquiry_id,
      v_patient.full_name,
      right(regexp_replace(coalesce(v_patient.phone_e164, ''), '[^0-9]', '', 'g'), 4),
      v_action_title,
      v_action_instruction,
      v_action_type,
      'manual',
      'AYATI',
      v_journey.public_reference,
      v_care_action_status,
      v_care_action_party,
      v_blocker_type,
      case when nullif(p_metadata ->> 'due_at', '') is null then null else (p_metadata ->> 'due_at')::timestamptz end,
      v_nothing_required
    ) returning * into v_action;

    insert into public.care_action_events(
      care_action_id,
      organization_id,
      event_type,
      actor_type,
      actor_id,
      to_status,
      patient_visible,
      patient_copy_en,
      metadata
    ) values (
      v_action.id,
      v_action.organization_id,
      'action_created',
      p_actor_type,
      p_actor_id,
      v_action.status,
      true,
      v_action.patient_instruction,
      jsonb_build_object('journey_event', v_event_type)
    );
  end if;

  v_inquiry_status := case v_new_stage
    when 'received' then 'new'::public.inquiry_status
    when 'reviewing' then case when v_blocking_reason is null then 'contacted'::public.inquiry_status else 'needs_more_info'::public.inquiry_status end
    when 'appointment_offered' then 'contacted'::public.inquiry_status
    when 'appointment_confirmed' then 'booked'::public.inquiry_status
    when 'care_completed' then 'closed'::public.inquiry_status
    else v_inquiry.status
  end;

  v_booking_status := case v_new_stage
    when 'appointment_confirmed' then 'booked'
    when 'care_completed' then 'completed'
    when 'appointment_offered' then 'contacted'
    when 'reviewing' then 'contacted'
    else 'new'
  end;

  update public.journeys
  set
    current_stage = v_new_stage,
    responsible_party = v_responsible_party,
    blocking_reason = v_blocking_reason,
    action_status = v_action_status,
    current_action_id = case
      when v_event_type = 'REMINDER_SENT' then current_action_id
      when v_action.id is not null then v_action.id
      else null
    end,
    status = case v_new_stage
      when 'appointment_confirmed' then 'awaiting_visit'
      when 'care_completed' then 'completed'
      else 'awaiting_booking'
    end,
    next_best_action = jsonb_build_object(
      'title', coalesce(v_action_title, case when v_new_stage = 'care_completed' then 'Journey complete' else 'No action' end),
      'responsible_party', v_responsible_party,
      'blocking_reason', v_blocking_reason,
      'status', v_action_status
    )
  where id = v_journey.id
  returning * into v_journey;

  update public.inquiries
  set
    status = v_inquiry_status,
    booking_status = v_booking_status,
    next_best_action = v_journey.next_best_action,
    updated_at = now()
  where id = v_inquiry.id
  returning * into v_inquiry;

  insert into public.journey_events(
    journey_id,
    event_type,
    event_key,
    actor_type,
    actor_id,
    previous_stage,
    new_stage,
    patient_visible,
    patient_copy_en,
    patient_copy_ar,
    idempotency_key,
    payload
  ) values (
    v_journey.id,
    v_event_type,
    lower(v_event_type),
    p_actor_type,
    p_actor_id,
    v_previous_stage,
    v_new_stage,
    true,
    v_patient_copy,
    nullif(trim(p_metadata ->> 'patient_copy_ar'), ''),
    p_idempotency_key,
    coalesce(p_metadata, '{}'::jsonb)
  );

  insert into public.inquiry_status_events(
    inquiry_id,
    status,
    note,
    patient_visible,
    patient_copy_en,
    patient_copy_ar,
    actor_type,
    actor_user_id,
    source,
    idempotency_key
  ) values (
    v_inquiry.id,
    v_inquiry_status,
    v_event_type,
    true,
    v_patient_copy,
    nullif(trim(p_metadata ->> 'patient_copy_ar'), ''),
    p_actor_type,
    p_actor_id,
    'journey_engine',
    p_idempotency_key
  );

  v_continuity_actor := case p_actor_type
    when 'clinic_staff' then 'clinic_admin'
    when 'ayati_admin' then 'ayati_operator'
    when 'patient' then 'patient'
    when 'caregiver' then 'caregiver'
    else 'system'
  end;

  insert into public.inquiry_events(
    inquiry_reference,
    event_type,
    event_label,
    event_note,
    actor_type
  ) values (
    v_inquiry.public_reference,
    v_continuity_event,
    replace(initcap(lower(v_event_type)), '_', ' '),
    v_patient_copy,
    v_continuity_actor
  );

  insert into public.audit_log_events(
    actor_role,
    actor_user_id,
    action,
    entity_type,
    entity_id,
    surface,
    clinic_id,
    patient_id,
    request_id,
    metadata
  ) values (
    case p_actor_type
      when 'patient' then 'patient'::public.audit_actor_role
      when 'caregiver' then 'caregiver'::public.audit_actor_role
      when 'clinic_staff' then 'clinic_staff'::public.audit_actor_role
      when 'ayati_admin' then 'ayati_super_admin'::public.audit_actor_role
      else 'system'::public.audit_actor_role
    end,
    p_actor_id,
    'journey.' || lower(v_event_type),
    'inquiry',
    v_inquiry.public_reference,
    case p_actor_type
      when 'patient' then 'patient_app'::public.audit_surface
      when 'caregiver' then 'caregiver_app'::public.audit_surface
      when 'clinic_staff' then 'clinic_admin'::public.audit_surface
      when 'ayati_admin' then 'ayati_super_admin'::public.audit_surface
      else 'api'::public.audit_surface
    end,
    v_journey.clinic_id,
    v_journey.patient_id,
    p_idempotency_key,
    jsonb_build_object(
      'journey_id', v_journey.id,
      'previous_stage', v_previous_stage,
      'new_stage', v_new_stage,
      'event_type', v_event_type
    )
  );

  return jsonb_build_object(
    'reference', v_inquiry.public_reference,
    'journey_id', v_journey.id,
    'previous_stage', v_previous_stage,
    'stage', v_new_stage,
    'responsible_party', v_journey.responsible_party,
    'blocking_reason', v_journey.blocking_reason,
    'action_status', v_journey.action_status,
    'current_action_id', v_journey.current_action_id,
    'appointment_id', v_appointment.id,
    'requirement_id', v_requirement.id,
    'idempotent', false
  );
end;
$$;

revoke all on function public.transition_ayati_journey(text, text, text, uuid, jsonb, text) from public, anon, authenticated;
grant execute on function public.transition_ayati_journey(text, text, text, uuid, jsonb, text) to service_role;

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
  select count(*) into v_clinics from public.clinics where is_demo = true;

  delete from public.pilot_product_events
  where journey_id in (select id from public.journeys where is_demo = true)
     or inquiry_reference in (select public_reference from public.inquiries where is_demo = true);

  delete from public.audit_log_events
  where patient_id in (select id from public.patients where is_demo = true)
     or clinic_id in (select id from public.clinics where is_demo = true)
     or metadata ->> 'is_demo' = 'true';

  delete from public.care_actions
  where patient_id in (select id from public.patients where is_demo = true)
     or inquiry_id in (select id from public.inquiries where is_demo = true)
     or organization_id in (select id from public.clinics where is_demo = true);

  delete from public.caregiver_links
  where dependent_patient_id in (select id from public.patients where is_demo = true);

  delete from public.caregiver_consents
  where patient_id in (select id from public.patients where is_demo = true);

  delete from public.journeys where is_demo = true;
  delete from public.inquiries where is_demo = true;
  delete from public.patients where is_demo = true;
  delete from public.clinics where is_demo = true;

  return jsonb_build_object(
    'journeys_deleted', v_journeys,
    'inquiries_deleted', v_inquiries,
    'patients_deleted', v_patients,
    'clinics_deleted', v_clinics
  );
end;
$$;

revoke all on function public.reset_ayati_demo_environment() from public, anon, authenticated;
grant execute on function public.reset_ayati_demo_environment() to service_role;

create index if not exists appointments_journey_status_created_idx
on public.appointments(journey_id, status, created_at desc);

create index if not exists appointments_clinic_status_start_idx
on public.appointments(clinic_id, status, starts_at);

create index if not exists access_requirements_facility_active_idx
on public.access_requirements(facility_id, active, verification_status);

create index if not exists access_requirements_payer_network_idx
on public.access_requirements(payer_id, network_name)
where active = true;

create index if not exists journey_requirements_journey_status_idx
on public.journey_requirements(journey_id, status, created_at desc);

create index if not exists pilot_product_events_name_created_idx
on public.pilot_product_events(event_name, created_at desc);

create index if not exists pilot_product_events_journey_created_idx
on public.pilot_product_events(journey_id, created_at desc)
where journey_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'appointments_set_updated_at'
      and tgrelid = 'public.appointments'::regclass
  ) then
    create trigger appointments_set_updated_at
    before update on public.appointments
    for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'access_requirements_set_updated_at'
      and tgrelid = 'public.access_requirements'::regclass
  ) then
    create trigger access_requirements_set_updated_at
    before update on public.access_requirements
    for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'journey_requirements_set_updated_at'
      and tgrelid = 'public.journey_requirements'::regclass
  ) then
    create trigger journey_requirements_set_updated_at
    before update on public.journey_requirements
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.appointments enable row level security;
alter table public.access_requirements enable row level security;
alter table public.journey_requirements enable row level security;
alter table public.pilot_product_events enable row level security;

revoke all on public.appointments from anon;
revoke all on public.access_requirements from anon;
revoke all on public.journey_requirements from anon;
revoke all on public.pilot_product_events from anon;

grant select on public.appointments to authenticated;
grant select on public.access_requirements to authenticated;
grant select on public.journey_requirements to authenticated;
grant select on public.pilot_product_events to authenticated;

revoke insert, update, delete on public.appointments from authenticated;
revoke insert, update, delete on public.access_requirements from authenticated;
revoke insert, update, delete on public.journey_requirements from authenticated;
revoke insert, update, delete on public.pilot_product_events from authenticated;

drop policy if exists "Patients read own appointments" on public.appointments;
create policy "Patients read own appointments"
on public.appointments for select to authenticated
using (public.ayati_is_patient_self_for_journey(journey_id));

drop policy if exists "Caregivers read permitted appointments" on public.appointments;
create policy "Caregivers read permitted appointments"
on public.appointments for select to authenticated
using (public.ayati_is_caregiver_for_journey(journey_id));

drop policy if exists "Clinic staff read clinic appointments" on public.appointments;
create policy "Clinic staff read clinic appointments"
on public.appointments for select to authenticated
using (public.ayati_is_clinic_member_for_clinic(clinic_id));

drop policy if exists "AYATI admins read appointments" on public.appointments;
create policy "AYATI admins read appointments"
on public.appointments for select to authenticated
using (public.is_ayati_admin());

drop policy if exists "Clinic staff read configured requirements" on public.access_requirements;
create policy "Clinic staff read configured requirements"
on public.access_requirements for select to authenticated
using (public.ayati_is_clinic_member_for_clinic(facility_id));

drop policy if exists "AYATI admins read configured requirements" on public.access_requirements;
create policy "AYATI admins read configured requirements"
on public.access_requirements for select to authenticated
using (public.is_ayati_admin());

drop policy if exists "Patients read own journey requirements" on public.journey_requirements;
create policy "Patients read own journey requirements"
on public.journey_requirements for select to authenticated
using (public.ayati_is_patient_self_for_journey(journey_id));

drop policy if exists "Caregivers read permitted journey requirements" on public.journey_requirements;
create policy "Caregivers read permitted journey requirements"
on public.journey_requirements for select to authenticated
using (public.ayati_is_caregiver_for_journey(journey_id));

drop policy if exists "Clinic staff read clinic journey requirements" on public.journey_requirements;
create policy "Clinic staff read clinic journey requirements"
on public.journey_requirements for select to authenticated
using (public.ayati_is_clinic_staff_for_journey(journey_id));

drop policy if exists "AYATI admins read journey requirements" on public.journey_requirements;
create policy "AYATI admins read journey requirements"
on public.journey_requirements for select to authenticated
using (public.is_ayati_admin());

drop policy if exists "AYATI admins read pilot product events" on public.pilot_product_events;
create policy "AYATI admins read pilot product events"
on public.pilot_product_events for select to authenticated
using (public.is_ayati_admin());

drop policy if exists "Patients can read own journey events" on public.journey_events;
create policy "Patients can read own journey events"
on public.journey_events for select to authenticated
using (
  patient_visible = true
  and public.ayati_is_patient_self_for_journey(journey_id)
);

drop policy if exists "Caregivers can read dependent journey events" on public.journey_events;
create policy "Caregivers can read dependent journey events"
on public.journey_events for select to authenticated
using (
  patient_visible = true
  and public.ayati_is_caregiver_for_journey(journey_id)
);

comment on table public.appointments is
  'Operational appointment offers and confirmations. Not a clinical scheduling record or EMR.';
comment on table public.access_requirements is
  'Verified or unverified operational access requirements. Never infer medical necessity from these rows.';
comment on table public.journey_requirements is
  'Journey-specific operational blockers and required information with explicit provenance.';
comment on table public.pilot_product_events is
  'Privacy-conscious usability events. Free-text clinical content is prohibited.';
comment on function public.transition_ayati_journey(text, text, text, uuid, jsonb, text) is
  'Service-only canonical AYATI journey state transition with appointment, next-action, timeline, and audit synchronization.';
comment on function public.reset_ayati_demo_environment() is
  'Service-only deletion of records explicitly marked as AYATI demo data.';
