-- AYATI staging foundation.
-- Product boundary: healthcare discovery and operational continuity only.
-- Do not store diagnoses, treatment notes, prescriptions, reports, or clinical records here.

create extension if not exists "pgcrypto";

do $$
begin
  create type public.admin_role as enum ('clinic_admin', 'ayati_admin');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.audit_actor_role as enum (
    'patient', 'caregiver', 'clinic_admin', 'clinic_staff', 'ayati_super_admin', 'system'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.audit_entity_type as enum (
    'inquiry', 'inquiry_status', 'clinic', 'clinic_profile', 'clinic_membership',
    'patient', 'caregiver_consent', 'care_action', 'coordination_task', 'environment'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.audit_surface as enum (
    'patient_app', 'caregiver_app', 'clinic_admin', 'ayati_super_admin', 'api'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.clinic_status as enum (
    'draft', 'pending_review', 'approved', 'needs_updates', 'archived'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.inquiry_status as enum (
    'new', 'contacted', 'booked', 'needs_more_info', 'not_suitable', 'closed'
  );
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.signal_value as enum ('strong', 'good', 'developing', 'not_yet_set');
exception when duplicate_object then null;
end $$;

do $$
begin
  create type public.urgency_level as enum ('routine', 'soon', 'urgent');
exception when duplicate_object then null;
end $$;

create table if not exists public.clinics (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null,
  status public.clinic_status not null default 'pending_review',
  profile_controlled boolean not null default true,
  best_for_tag text,
  image_url text,
  image_alt text,
  description text not null,
  emirate text not null,
  area text not null,
  address text,
  phone text,
  whatsapp text,
  email text,
  website text,
  helps_with text[] not null default '{}',
  payment_notes text,
  price_range text,
  accessibility_notes text[] not null default '{}',
  preparation_notes text[] not null default '{}',
  suitable_for text[] not null default '{}',
  claims_to_verify text[] not null default '{}',
  missing_information text[] not null default '{}',
  approved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.specialties (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.languages (
  id uuid primary key default gen_random_uuid(),
  code text unique,
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.insurance_providers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  created_at timestamptz not null default now()
);

create table if not exists public.clinic_specialties (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  specialty_id uuid not null references public.specialties(id) on delete restrict,
  primary key (clinic_id, specialty_id)
);

create table if not exists public.services (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  description text not null,
  price_from integer,
  price_to integer,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint services_price_range_check check (
    (price_from is null or price_from >= 0)
    and (price_to is null or price_to >= 0)
    and (price_from is null or price_to is null or price_to >= price_from)
  )
);

create table if not exists public.doctors (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  name text not null,
  title text not null,
  focus_areas text[] not null default '{}',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.clinic_languages (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete restrict,
  primary key (clinic_id, language_id)
);

create table if not exists public.doctor_languages (
  doctor_id uuid not null references public.doctors(id) on delete cascade,
  language_id uuid not null references public.languages(id) on delete restrict,
  primary key (doctor_id, language_id)
);

create table if not exists public.clinic_insurance_providers (
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  insurance_provider_id uuid not null references public.insurance_providers(id) on delete restrict,
  primary key (clinic_id, insurance_provider_id)
);

create table if not exists public.operating_hours (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  label text not null,
  value text not null,
  sort_order integer not null default 0
);

create table if not exists public.experience_signals (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  label text not null,
  value public.signal_value not null default 'not_yet_set',
  note text not null,
  controlled_by uuid,
  updated_at timestamptz not null default now(),
  unique (clinic_id, label)
);

create table if not exists public.admin_users (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete cascade,
  name text not null,
  email text not null unique,
  role public.admin_role not null,
  clinic_id uuid references public.clinics(id) on delete set null,
  created_at timestamptz not null default now()
);

create table if not exists public.clinic_memberships (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null constraint clinic_memberships_role_check
    check (role in ('clinic_admin', 'staff', 'doctor', 'agent')),
  created_at timestamptz not null default now(),
  constraint clinic_memberships_clinic_user_key unique (clinic_id, user_id)
);

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid unique references auth.users(id) on delete set null,
  full_name text not null,
  phone_e164 text unique,
  email text,
  date_of_birth date,
  sex text constraint patients_sex_check check (sex in ('female', 'male', 'other', 'unknown')),
  nationality text,
  city text,
  preferred_language_code text references public.languages(code),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.caregiver_consents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  caregiver_user_id uuid not null references auth.users(id) on delete cascade,
  granted_by_user_id uuid references auth.users(id) on delete set null,
  relationship text not null,
  status text not null default 'pending'
    constraint caregiver_consents_status_check
    check (status in ('pending', 'active', 'declined', 'revoked', 'expired')),
  permission_scope jsonb not null default '{"read": true, "book": true, "message_clinic": true}'::jsonb
    constraint caregiver_consents_scope_object_check check (jsonb_typeof(permission_scope) = 'object'),
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint caregiver_consents_active_time_check check (status <> 'active' or decided_at is not null),
  constraint caregiver_consents_revoked_time_check check (status <> 'revoked' or revoked_at is not null)
);

create table if not exists public.caregiver_links (
  id uuid primary key default gen_random_uuid(),
  caregiver_user_id uuid not null references auth.users(id) on delete cascade,
  dependent_patient_id uuid not null references public.patients(id) on delete cascade,
  consent_id uuid references public.caregiver_consents(id) on delete restrict,
  relationship text not null,
  permission_scope jsonb not null default '{"read": true, "book": true, "message_clinic": true}'::jsonb,
  created_at timestamptz not null default now(),
  constraint caregiver_links_caregiver_dependent_key unique (caregiver_user_id, dependent_patient_id),
  constraint caregiver_links_scope_object_check check (jsonb_typeof(permission_scope) = 'object')
);

create table if not exists public.inquiries (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique,
  clinic_id uuid references public.clinics(id) on delete set null,
  clinic_slug text,
  patient_id uuid references public.patients(id) on delete set null,
  patient_name text not null,
  contact_value text not null,
  patient_for text,
  preferred_language_id uuid references public.languages(id) on delete set null,
  preferred_language_code text references public.languages(code),
  preferred_language_text text not null default 'English',
  service_interest text not null,
  urgency public.urgency_level not null default 'routine',
  status public.inquiry_status not null default 'new',
  booking_status text not null default 'new'
    constraint inquiries_booking_status_check
    check (booking_status in ('new', 'contacted', 'booked', 'rescheduled', 'completed', 'cancelled', 'lost')),
  summary text not null,
  intent text,
  symptom_text text,
  insurance_provider_id uuid references public.insurance_providers(id) on delete set null,
  insurance_provider_text text,
  budget_preference text,
  accessibility_needs text,
  has_reports boolean,
  reason_if_not_booked text,
  time_to_first_response_minutes integer,
  confusion_reason text,
  source_channel text not null default 'web',
  ai_summary jsonb not null default '{}'::jsonb,
  next_best_action jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint inquiries_ai_summary_object_check check (jsonb_typeof(ai_summary) = 'object'),
  constraint inquiries_next_best_action_object_check check (jsonb_typeof(next_best_action) = 'object')
);

create table if not exists public.patient_insurance (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  insurance_provider_id uuid not null references public.insurance_providers(id),
  member_id_last4 text,
  network_name text,
  plan_name text,
  is_primary boolean not null default true,
  verified_at timestamptz,
  created_at timestamptz not null default now(),
  constraint patient_insurance_last4_check check (
    member_id_last4 is null or member_id_last4 ~ '^[A-Za-z0-9]{2,4}$'
  )
);

create table if not exists public.pre_visit_forms (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid unique references public.inquiries(id) on delete set null,
  clinic_id uuid references public.clinics(id) on delete set null,
  clinic_slug text,
  concern text not null,
  duration text not null,
  worry text,
  has_reports boolean not null default false,
  preferred_language_id uuid references public.languages(id) on delete set null,
  preferred_language_text text not null default 'English',
  patient_for text,
  urgency public.urgency_level,
  insurance_provider_text text,
  budget_preference text,
  accessibility_needs text,
  summary text not null,
  created_at timestamptz not null default now()
);

create table if not exists public.inquiry_status_events (
  id uuid primary key default gen_random_uuid(),
  inquiry_id uuid not null references public.inquiries(id) on delete cascade,
  status public.inquiry_status not null,
  note text,
  patient_visible boolean not null default false,
  patient_copy_en text,
  patient_copy_ar text,
  actor_type text,
  actor_user_id uuid references auth.users(id) on delete set null,
  actor_admin_user_id uuid references public.admin_users(id) on delete set null,
  source text not null default 'clinic_admin_dashboard',
  idempotency_key text,
  created_at timestamptz not null default now(),
  constraint inquiry_status_events_actor_type_check check (
    actor_type is null or actor_type in ('patient', 'caregiver', 'clinic_staff', 'ayati_admin', 'system')
  )
);

create table if not exists public.audit_log_events (
  id uuid primary key default gen_random_uuid(),
  actor_role public.audit_actor_role not null,
  actor_user_id uuid references auth.users(id) on delete set null,
  action text not null,
  entity_type public.audit_entity_type not null,
  entity_id text not null,
  surface public.audit_surface not null,
  clinic_id uuid references public.clinics(id) on delete set null,
  patient_id uuid references public.patients(id) on delete set null,
  actor_admin_user_id uuid references public.admin_users(id) on delete set null,
  request_id text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  constraint audit_log_events_metadata_object_check check (jsonb_typeof(metadata) = 'object')
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create or replace function public.is_ayati_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select (select auth.uid()) is not null
    and exists (
      select 1 from public.admin_users au
      where au.auth_user_id = (select auth.uid())
        and au.role = 'ayati_admin'
    );
$$;

create or replace function public.is_clinic_admin(target_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_clinic_id is not null
    and (select auth.uid()) is not null
    and (
      exists (
        select 1 from public.admin_users au
        where au.auth_user_id = (select auth.uid())
          and au.role = 'clinic_admin'
          and au.clinic_id = target_clinic_id
      )
      or exists (
        select 1 from public.clinic_memberships cm
        where cm.user_id = (select auth.uid())
          and cm.clinic_id = target_clinic_id
          and cm.role = 'clinic_admin'
      )
    );
$$;

create or replace function public.ayati_is_clinic_member_for_clinic(target_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_clinic_id is not null
    and (select auth.uid()) is not null
    and exists (
      select 1 from public.clinic_memberships cm
      where cm.user_id = (select auth.uid())
        and cm.clinic_id = target_clinic_id
    );
$$;

create or replace function public.is_public_clinic(target_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.clinics c
    where c.id = target_clinic_id
      and c.status = 'approved'
  );
$$;

revoke all on function public.is_ayati_admin() from public, anon;
revoke all on function public.is_clinic_admin(uuid) from public, anon;
revoke all on function public.ayati_is_clinic_member_for_clinic(uuid) from public, anon;
revoke all on function public.is_public_clinic(uuid) from public;
grant execute on function public.is_ayati_admin() to authenticated;
grant execute on function public.is_clinic_admin(uuid) to authenticated;
grant execute on function public.ayati_is_clinic_member_for_clinic(uuid) to authenticated;
grant execute on function public.is_public_clinic(uuid) to anon, authenticated;

do $$
declare
  target_table regclass;
  trigger_name text;
begin
  foreach target_table in array array[
    'public.clinics'::regclass,
    'public.services'::regclass,
    'public.doctors'::regclass,
    'public.patients'::regclass,
    'public.caregiver_consents'::regclass,
    'public.inquiries'::regclass
  ]
  loop
    trigger_name := replace(target_table::text, '.', '_') || '_set_updated_at';
    if not exists (
      select 1 from pg_trigger
      where tgrelid = target_table and tgname = trigger_name
    ) then
      execute format(
        'create trigger %I before update on %s for each row execute function public.set_updated_at()',
        trigger_name,
        target_table
      );
    end if;
  end loop;
end $$;

create index if not exists clinics_status_idx on public.clinics(status);
create index if not exists clinics_location_idx on public.clinics(emirate, area);
create index if not exists services_clinic_idx on public.services(clinic_id);
create index if not exists doctors_clinic_idx on public.doctors(clinic_id);
create index if not exists clinic_memberships_user_idx on public.clinic_memberships(user_id, clinic_id);
create index if not exists patients_auth_user_idx on public.patients(auth_user_id);
create index if not exists caregiver_consents_patient_idx on public.caregiver_consents(patient_id, status);
create index if not exists caregiver_consents_caregiver_idx on public.caregiver_consents(caregiver_user_id, status);
create unique index if not exists caregiver_consents_one_active_idx
on public.caregiver_consents(patient_id, caregiver_user_id)
where status = 'active';
create index if not exists caregiver_links_patient_idx on public.caregiver_links(dependent_patient_id);
create index if not exists caregiver_links_user_idx on public.caregiver_links(caregiver_user_id);
create index if not exists inquiries_status_idx on public.inquiries(status);
create index if not exists inquiries_clinic_idx on public.inquiries(clinic_id, status, created_at desc);
create index if not exists inquiries_clinic_slug_idx on public.inquiries(clinic_slug);
create index if not exists inquiries_patient_idx on public.inquiries(patient_id, created_at desc);
create index if not exists pre_visit_forms_clinic_idx on public.pre_visit_forms(clinic_id);
create index if not exists inquiry_status_events_inquiry_idx
on public.inquiry_status_events(inquiry_id, created_at desc);
create unique index if not exists inquiry_status_events_idempotency_idx
on public.inquiry_status_events(inquiry_id, idempotency_key)
where idempotency_key is not null;
create index if not exists audit_log_events_clinic_idx
on public.audit_log_events(clinic_id, created_at desc);
create index if not exists audit_log_events_patient_idx
on public.audit_log_events(patient_id, created_at desc);
create index if not exists audit_log_events_entity_idx
on public.audit_log_events(entity_type, entity_id, created_at desc);

alter table public.clinics enable row level security;
alter table public.specialties enable row level security;
alter table public.clinic_specialties enable row level security;
alter table public.services enable row level security;
alter table public.doctors enable row level security;
alter table public.languages enable row level security;
alter table public.clinic_languages enable row level security;
alter table public.doctor_languages enable row level security;
alter table public.insurance_providers enable row level security;
alter table public.clinic_insurance_providers enable row level security;
alter table public.operating_hours enable row level security;
alter table public.experience_signals enable row level security;
alter table public.admin_users enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.patients enable row level security;
alter table public.caregiver_consents enable row level security;
alter table public.caregiver_links enable row level security;
alter table public.inquiries enable row level security;
alter table public.patient_insurance enable row level security;
alter table public.pre_visit_forms enable row level security;
alter table public.inquiry_status_events enable row level security;
alter table public.audit_log_events enable row level security;

revoke all on public.admin_users, public.clinic_memberships, public.patients,
  public.caregiver_consents, public.caregiver_links, public.inquiries,
  public.patient_insurance, public.pre_visit_forms, public.inquiry_status_events,
  public.audit_log_events from anon;

revoke insert, update, delete on all tables in schema public from anon, authenticated;

grant select on public.clinics, public.specialties, public.clinic_specialties,
  public.services, public.doctors, public.languages, public.clinic_languages,
  public.doctor_languages, public.insurance_providers,
  public.clinic_insurance_providers, public.operating_hours,
  public.experience_signals to anon, authenticated;

grant select on public.admin_users, public.clinic_memberships, public.patients,
  public.caregiver_consents, public.caregiver_links, public.inquiries,
  public.patient_insurance, public.pre_visit_forms, public.inquiry_status_events,
  public.audit_log_events to authenticated;

drop policy if exists "Approved clinics are publicly readable" on public.clinics;
create policy "Approved clinics are publicly readable"
on public.clinics for select to anon, authenticated
using (status = 'approved');

drop policy if exists "AYATI admins read all clinics" on public.clinics;
create policy "AYATI admins read all clinics"
on public.clinics for select to authenticated
using ((select public.is_ayati_admin()));

drop policy if exists "Clinic members read own clinic" on public.clinics;
create policy "Clinic members read own clinic"
on public.clinics for select to authenticated
using ((select public.ayati_is_clinic_member_for_clinic(id)));

drop policy if exists "Public specialties are readable" on public.specialties;
create policy "Public specialties are readable"
on public.specialties for select to anon, authenticated using (true);

drop policy if exists "Public languages are readable" on public.languages;
create policy "Public languages are readable"
on public.languages for select to anon, authenticated using (true);

drop policy if exists "Public insurance providers are readable" on public.insurance_providers;
create policy "Public insurance providers are readable"
on public.insurance_providers for select to anon, authenticated using (true);

drop policy if exists "Public approved clinic specialties" on public.clinic_specialties;
create policy "Public approved clinic specialties"
on public.clinic_specialties for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic specialties" on public.clinic_specialties;
create policy "Clinic members read clinic specialties"
on public.clinic_specialties for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved clinic services" on public.services;
create policy "Public approved clinic services"
on public.services for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic services" on public.services;
create policy "Clinic members read clinic services"
on public.services for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved clinic doctors" on public.doctors;
create policy "Public approved clinic doctors"
on public.doctors for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic doctors" on public.doctors;
create policy "Clinic members read clinic doctors"
on public.doctors for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved clinic languages" on public.clinic_languages;
create policy "Public approved clinic languages"
on public.clinic_languages for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic languages" on public.clinic_languages;
create policy "Clinic members read clinic languages"
on public.clinic_languages for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved doctor languages" on public.doctor_languages;
create policy "Public approved doctor languages"
on public.doctor_languages for select to anon, authenticated
using (
  exists (
    select 1 from public.doctors d
    where d.id = doctor_languages.doctor_id
      and (select public.is_public_clinic(d.clinic_id))
  )
);

drop policy if exists "Clinic members read doctor languages" on public.doctor_languages;
create policy "Clinic members read doctor languages"
on public.doctor_languages for select to authenticated
using (
  exists (
    select 1 from public.doctors d
    where d.id = doctor_languages.doctor_id
      and (
        (select public.ayati_is_clinic_member_for_clinic(d.clinic_id))
        or (select public.is_ayati_admin())
      )
  )
);

drop policy if exists "Public approved clinic insurance" on public.clinic_insurance_providers;
create policy "Public approved clinic insurance"
on public.clinic_insurance_providers for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic insurance" on public.clinic_insurance_providers;
create policy "Clinic members read clinic insurance"
on public.clinic_insurance_providers for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved clinic hours" on public.operating_hours;
create policy "Public approved clinic hours"
on public.operating_hours for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read clinic hours" on public.operating_hours;
create policy "Clinic members read clinic hours"
on public.operating_hours for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Public approved experience signals" on public.experience_signals;
create policy "Public approved experience signals"
on public.experience_signals for select to anon, authenticated
using ((select public.is_public_clinic(clinic_id)));

drop policy if exists "Clinic members read experience signals" on public.experience_signals;
create policy "Clinic members read experience signals"
on public.experience_signals for select to authenticated
using (
  (select public.ayati_is_clinic_member_for_clinic(clinic_id))
  or (select public.is_ayati_admin())
);

drop policy if exists "Admins read own admin profile" on public.admin_users;
create policy "Admins read own admin profile"
on public.admin_users for select to authenticated
using (auth_user_id = (select auth.uid()) or (select public.is_ayati_admin()));

drop policy if exists "Clinic members read memberships" on public.clinic_memberships;
create policy "Clinic members read memberships"
on public.clinic_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_ayati_admin())
  or (select public.is_clinic_admin(clinic_id))
);

drop policy if exists "Patients read own profile" on public.patients;
create policy "Patients read own profile"
on public.patients for select to authenticated
using (auth_user_id = (select auth.uid()));

drop policy if exists "Consent participants read caregiver consent" on public.caregiver_consents;
create policy "Consent participants read caregiver consent"
on public.caregiver_consents for select to authenticated
using (
  caregiver_user_id = (select auth.uid())
  or exists (
    select 1 from public.patients p
    where p.id = caregiver_consents.patient_id
      and p.auth_user_id = (select auth.uid())
  )
  or (select public.is_ayati_admin())
);

drop policy if exists "Caregiver link participants read" on public.caregiver_links;
create policy "Caregiver link participants read"
on public.caregiver_links for select to authenticated
using (
  caregiver_user_id = (select auth.uid())
  or exists (
    select 1 from public.patients p
    where p.id = caregiver_links.dependent_patient_id
      and p.auth_user_id = (select auth.uid())
  )
  or (select public.is_ayati_admin())
);

drop policy if exists "AYATI admins read inquiries" on public.inquiries;
create policy "AYATI admins read inquiries"
on public.inquiries for select to authenticated
using ((select public.is_ayati_admin()));

drop policy if exists "Clinic members read inquiries" on public.inquiries;
create policy "Clinic members read inquiries"
on public.inquiries for select to authenticated
using (clinic_id is not null and (select public.ayati_is_clinic_member_for_clinic(clinic_id)));

drop policy if exists "Patients read own inquiries foundation" on public.inquiries;
create policy "Patients read own inquiries foundation"
on public.inquiries for select to authenticated
using (
  patient_id is not null
  and exists (
    select 1 from public.patients p
    where p.id = inquiries.patient_id
      and p.auth_user_id = (select auth.uid())
  )
);

drop policy if exists "Clinic members read pre visit forms" on public.pre_visit_forms;
create policy "Clinic members read pre visit forms"
on public.pre_visit_forms for select to authenticated
using (
  (clinic_id is not null and (select public.ayati_is_clinic_member_for_clinic(clinic_id)))
  or (select public.is_ayati_admin())
);

drop policy if exists "Clinic members read inquiry status history" on public.inquiry_status_events;
create policy "Clinic members read inquiry status history"
on public.inquiry_status_events for select to authenticated
using (
  (select public.is_ayati_admin())
  or exists (
    select 1 from public.inquiries i
    where i.id = inquiry_status_events.inquiry_id
      and i.clinic_id is not null
      and (select public.ayati_is_clinic_member_for_clinic(i.clinic_id))
  )
);

drop policy if exists "Patients read patient visible status history" on public.inquiry_status_events;
create policy "Patients read patient visible status history"
on public.inquiry_status_events for select to authenticated
using (
  patient_visible
  and exists (
    select 1
    from public.inquiries i
    join public.patients p on p.id = i.patient_id
    where i.id = inquiry_status_events.inquiry_id
      and p.auth_user_id = (select auth.uid())
  )
);

drop policy if exists "AYATI admins read audit events foundation" on public.audit_log_events;
create policy "AYATI admins read audit events foundation"
on public.audit_log_events for select to authenticated
using ((select public.is_ayati_admin()));

drop policy if exists "Clinic members read own audit events" on public.audit_log_events;
create policy "Clinic members read own audit events"
on public.audit_log_events for select to authenticated
using (clinic_id is not null and (select public.ayati_is_clinic_member_for_clinic(clinic_id)));

comment on table public.caregiver_consents is
  'Explicit consent boundary for caregiver access. Active, unexpired consent is required before dependent data can be read.';
comment on table public.audit_log_events is
  'Append-only operational audit events. Writes are server-side/service-role only.';
comment on table public.inquiry_status_events is
  'Inquiry status history. Only patient_visible rows may be exposed to patients or consented caregivers.';
