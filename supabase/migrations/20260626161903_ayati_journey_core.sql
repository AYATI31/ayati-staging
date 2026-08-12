-- 20260626_ayati_journey_core.sql
-- AYATI journey-core extension.
-- This migration is intentionally additive and idempotent.
-- It does not insert seed/demo data.

create extension if not exists "pgcrypto";

do $$
begin
  if not exists (
    select 1
    from pg_type
    where typnamespace = 'public'::regnamespace
      and typname = 'urgency_level'
  ) then
    create type public.urgency_level as enum ('routine', 'soon', 'urgent');
  end if;
end $$;

alter type public.urgency_level add value if not exists 'routine';
alter type public.urgency_level add value if not exists 'soon';
alter type public.urgency_level add value if not exists 'urgent';

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

do $$
begin
  if not exists (
    select 1
    from pg_constraint c
    join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey)
    where c.conrelid = 'public.languages'::regclass
      and c.contype in ('p', 'u')
      and array_length(c.conkey, 1) = 1
      and a.attname = 'code'
  ) then
    alter table public.languages
      add constraint languages_code_key unique (code);
  end if;
end $$;

create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  auth_user_id uuid null references auth.users(id) on delete set null,
  full_name text not null,
  phone_e164 text null unique,
  email text null,
  date_of_birth date null,
  sex text null constraint patients_sex_check check (sex in ('female', 'male', 'other', 'unknown')),
  nationality text null,
  city text null,
  preferred_language_code text null references public.languages(code),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.patient_insurance (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  insurance_provider_id uuid not null references public.insurance_providers(id),
  member_id_last4 text null,
  network_name text null,
  plan_name text null,
  is_primary boolean not null default true,
  verified_at timestamptz null,
  created_at timestamptz not null default now()
);

alter table public.inquiries
  add column if not exists patient_id uuid null,
  add column if not exists source_channel text,
  add column if not exists intent text null,
  add column if not exists symptom_text text null,
  add column if not exists preferred_language_code text null,
  add column if not exists insurance_provider_id uuid null,
  add column if not exists booking_status text,
  add column if not exists ai_summary jsonb,
  add column if not exists next_best_action jsonb;

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'inquiries'
      and column_name = 'urgency'
  ) then
    alter table public.inquiries
      add column urgency public.urgency_level null;
  end if;
end $$;

update public.inquiries set source_channel = 'web' where source_channel is null;
update public.inquiries set booking_status = 'new' where booking_status is null;
update public.inquiries set ai_summary = '{}'::jsonb where ai_summary is null;
update public.inquiries set next_best_action = '{}'::jsonb where next_best_action is null;

alter table public.inquiries
  alter column source_channel set default 'web',
  alter column source_channel set not null,
  alter column booking_status set default 'new',
  alter column booking_status set not null,
  alter column ai_summary set default '{}'::jsonb,
  alter column ai_summary set not null,
  alter column next_best_action set default '{}'::jsonb,
  alter column next_best_action set not null;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.inquiries'::regclass
      and conname = 'inquiries_patient_id_fkey'
  ) then
    alter table public.inquiries
      add constraint inquiries_patient_id_fkey
      foreign key (patient_id) references public.patients(id) on delete set null;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.inquiries'::regclass
      and conname = 'inquiries_preferred_language_code_fkey'
  ) then
    alter table public.inquiries
      add constraint inquiries_preferred_language_code_fkey
      foreign key (preferred_language_code) references public.languages(code);
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.inquiries'::regclass
      and conname = 'inquiries_insurance_provider_id_fkey'
  ) then
    alter table public.inquiries
      add constraint inquiries_insurance_provider_id_fkey
      foreign key (insurance_provider_id) references public.insurance_providers(id) on delete set null;
  end if;

  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.inquiries'::regclass
      and conname = 'inquiries_booking_status_check'
  ) then
    alter table public.inquiries
      add constraint inquiries_booking_status_check
      check (booking_status in ('new', 'contacted', 'booked', 'rescheduled', 'completed', 'cancelled', 'lost'));
  end if;
end $$;

create table if not exists public.journeys (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  clinic_id uuid null references public.clinics(id) on delete set null,
  inquiry_id uuid null references public.inquiries(id) on delete set null,
  journey_type text not null default 'general'
    constraint journeys_journey_type_check
    check (journey_type in ('general', 'ophthalmology', 'dental', 'womens_health', 'chronic_care', 'caregiver')),
  source_channel text not null default 'web',
  status text not null default 'active'
    constraint journeys_status_check
    check (status in ('active', 'awaiting_booking', 'awaiting_visit', 'in_treatment', 'awaiting_followup', 'completed', 'lost')),
  current_step_id uuid null,
  urgency text null constraint journeys_urgency_check check (urgency in ('low', 'medium', 'high', 'urgent')),
  no_show_risk_score numeric(5,4) null,
  adherence_risk_score numeric(5,4) null,
  next_best_action jsonb not null default '{}'::jsonb,
  care_context jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.care_steps (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.journeys(id) on delete cascade,
  step_type text not null
    constraint care_steps_step_type_check
    check (step_type in ('book', 'visit', 'test', 'procedure', 'medication', 'refill', 'followup', 'education', 'payment')),
  title_en text not null,
  title_ar text null,
  patient_copy_en text null,
  patient_copy_ar text null,
  internal_note text null,
  due_at timestamptz null,
  status text not null default 'pending'
    constraint care_steps_status_check
    check (status in ('pending', 'ready', 'sent', 'completed', 'skipped', 'cancelled', 'overdue')),
  requires_staff_action boolean not null default false,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  completed_at timestamptz null
);

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.journeys'::regclass
      and conname = 'journeys_current_step_fk'
  ) then
    alter table public.journeys
      add constraint journeys_current_step_fk
      foreign key (current_step_id) references public.care_steps(id) on delete set null;
  end if;
end $$;

create table if not exists public.reminders (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  journey_id uuid null references public.journeys(id) on delete cascade,
  care_step_id uuid null references public.care_steps(id) on delete cascade,
  channel text not null constraint reminders_channel_check check (channel in ('whatsapp', 'sms', 'email', 'push')),
  template_key text not null,
  payload jsonb not null default '{}'::jsonb,
  scheduled_for timestamptz not null,
  status text not null default 'scheduled'
    constraint reminders_status_check
    check (status in ('scheduled', 'queued', 'sent', 'delivered', 'clicked', 'failed', 'cancelled')),
  provider_message_id text null,
  sent_at timestamptz null,
  delivered_at timestamptz null,
  clicked_at timestamptz null,
  created_at timestamptz not null default now()
);

create table if not exists public.no_show_events (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  journey_id uuid null references public.journeys(id) on delete cascade,
  clinic_id uuid null references public.clinics(id) on delete set null,
  appointment_external_id text null,
  scheduled_for timestamptz not null,
  detected_at timestamptz not null default now(),
  risk_score numeric(5,4) null,
  recovery_status text not null default 'open'
    constraint no_show_events_recovery_status_check
    check (recovery_status in ('open', 'contacted', 'rebooked', 'declined', 'unreachable', 'closed')),
  channels_attempted text[] not null default '{}',
  reason_code text null,
  metadata jsonb not null default '{}'::jsonb
);

create table if not exists public.referrals (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  journey_id uuid null references public.journeys(id) on delete cascade,
  from_clinic_id uuid null references public.clinics(id) on delete set null,
  to_clinic_id uuid null references public.clinics(id) on delete set null,
  referrer_name text null,
  referred_to_name text null,
  specialty text null,
  reason text null,
  status text not null default 'sent'
    constraint referrals_status_check
    check (status in ('sent', 'accepted', 'booked', 'completed', 'declined', 'expired')),
  created_at timestamptz not null default now()
);

create table if not exists public.caregiver_links (
  id uuid primary key default gen_random_uuid(),
  caregiver_user_id uuid not null references auth.users(id) on delete cascade,
  dependent_patient_id uuid not null references public.patients(id) on delete cascade,
  relationship text not null,
  permission_scope jsonb not null default '{"read": true, "book": true, "message_clinic": true}'::jsonb,
  created_at timestamptz not null default now(),
  constraint caregiver_links_caregiver_dependent_key unique (caregiver_user_id, dependent_patient_id)
);

create table if not exists public.clinic_memberships (
  id uuid primary key default gen_random_uuid(),
  clinic_id uuid not null references public.clinics(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null constraint clinic_memberships_role_check check (role in ('clinic_admin', 'staff', 'doctor', 'agent')),
  created_at timestamptz not null default now(),
  constraint clinic_memberships_clinic_user_key unique (clinic_id, user_id)
);

create table if not exists public.journey_events (
  id uuid primary key default gen_random_uuid(),
  journey_id uuid not null references public.journeys(id) on delete cascade,
  event_type text not null,
  actor_type text not null constraint journey_events_actor_type_check check (actor_type in ('patient', 'caregiver', 'clinic_staff', 'system', 'ai')),
  actor_id uuid null,
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (select 1 from pg_trigger where tgname = 'patients_set_updated_at' and tgrelid = 'public.patients'::regclass) then
    create trigger patients_set_updated_at
    before update on public.patients
    for each row execute function public.set_updated_at();
  end if;

  if not exists (select 1 from pg_trigger where tgname = 'journeys_set_updated_at' and tgrelid = 'public.journeys'::regclass) then
    create trigger journeys_set_updated_at
    before update on public.journeys
    for each row execute function public.set_updated_at();
  end if;
end $$;

create index if not exists idx_patients_auth_user_id on public.patients(auth_user_id);
create index if not exists idx_patients_preferred_language_code on public.patients(preferred_language_code);
create index if not exists idx_patient_insurance_patient_id on public.patient_insurance(patient_id);
create index if not exists idx_patient_insurance_provider_id on public.patient_insurance(insurance_provider_id);
create index if not exists idx_inquiries_patient_id on public.inquiries(patient_id);
create index if not exists idx_inquiries_booking_status on public.inquiries(booking_status);
create index if not exists idx_journeys_patient_status on public.journeys(patient_id, status);
create index if not exists idx_journeys_clinic_status on public.journeys(clinic_id, status);
create index if not exists idx_journeys_inquiry_id on public.journeys(inquiry_id);
create index if not exists idx_care_steps_journey_status_due on public.care_steps(journey_id, status, due_at);
create index if not exists idx_reminders_patient_status_sched on public.reminders(patient_id, status, scheduled_for);
create index if not exists idx_reminders_journey_id on public.reminders(journey_id);
create index if not exists idx_reminders_care_step_id on public.reminders(care_step_id);
create index if not exists idx_no_show_events_clinic_sched on public.no_show_events(clinic_id, scheduled_for);
create index if not exists idx_no_show_events_patient_id on public.no_show_events(patient_id);
create index if not exists idx_no_show_events_journey_id on public.no_show_events(journey_id);
create index if not exists idx_referrals_patient_status on public.referrals(patient_id, status);
create index if not exists idx_referrals_journey_id on public.referrals(journey_id);
create index if not exists idx_referrals_from_clinic_id on public.referrals(from_clinic_id);
create index if not exists idx_referrals_to_clinic_id on public.referrals(to_clinic_id);
create index if not exists idx_caregiver_links_caregiver_user_id on public.caregiver_links(caregiver_user_id);
create index if not exists idx_caregiver_links_dependent_patient_id on public.caregiver_links(dependent_patient_id);
create index if not exists idx_clinic_memberships_user_id on public.clinic_memberships(user_id);
create index if not exists idx_clinic_memberships_clinic_id on public.clinic_memberships(clinic_id);
create index if not exists idx_journey_events_journey_created on public.journey_events(journey_id, created_at desc);

alter table public.patients enable row level security;
alter table public.patient_insurance enable row level security;
alter table public.journeys enable row level security;
alter table public.care_steps enable row level security;
alter table public.reminders enable row level security;
alter table public.no_show_events enable row level security;
alter table public.referrals enable row level security;
alter table public.caregiver_links enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.journey_events enable row level security;
alter table public.inquiries enable row level security;

revoke all on public.patients from anon;
revoke all on public.patient_insurance from anon;
revoke all on public.journeys from anon;
revoke all on public.care_steps from anon;
revoke all on public.reminders from anon;
revoke all on public.no_show_events from anon;
revoke all on public.referrals from anon;
revoke all on public.caregiver_links from anon;
revoke all on public.clinic_memberships from anon;
revoke all on public.journey_events from anon;

revoke insert, update, delete on public.patients from public;
revoke insert, update, delete on public.patient_insurance from public;
revoke insert, update, delete on public.inquiries from public;
revoke insert, update, delete on public.journeys from public;
revoke insert, update, delete on public.care_steps from public;
revoke insert, update, delete on public.reminders from public;
revoke insert, update, delete on public.no_show_events from public;
revoke insert, update, delete on public.referrals from public;
revoke insert, update, delete on public.caregiver_links from public;
revoke insert, update, delete on public.clinic_memberships from public;
revoke insert, update, delete on public.journey_events from public;
revoke insert, update, delete on public.inquiries from anon;
revoke insert, update, delete on public.inquiries from authenticated;

grant select on public.patients to authenticated;
grant select on public.patient_insurance to authenticated;
grant select on public.inquiries to authenticated;
grant select on public.journeys to authenticated;
grant select on public.care_steps to authenticated;
grant select on public.reminders to authenticated;
grant select on public.no_show_events to authenticated;
grant select on public.referrals to authenticated;
grant select on public.caregiver_links to authenticated;
grant select on public.clinic_memberships to authenticated;
grant select on public.journey_events to authenticated;

revoke insert, update, delete on public.patients from authenticated;
revoke insert, update, delete on public.patient_insurance from authenticated;
revoke insert, update, delete on public.journeys from authenticated;
revoke insert, update, delete on public.care_steps from authenticated;
revoke insert, update, delete on public.reminders from authenticated;
revoke insert, update, delete on public.no_show_events from authenticated;
revoke insert, update, delete on public.referrals from authenticated;
revoke insert, update, delete on public.caregiver_links from authenticated;
revoke insert, update, delete on public.clinic_memberships from authenticated;
revoke insert, update, delete on public.journey_events from authenticated;


create or replace function public.ayati_is_patient_self(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.patients p
    where p.id = target_patient_id
      and p.auth_user_id = auth.uid()
  );
$$;

create or replace function public.ayati_is_caregiver_for_patient(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.caregiver_links cl
    where cl.dependent_patient_id = target_patient_id
      and cl.caregiver_user_id = auth.uid()
      and cl.permission_scope @> '{"read": true}'::jsonb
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
    and exists (
      select 1
      from public.clinic_memberships cm
      where cm.clinic_id = target_clinic_id
        and cm.user_id = auth.uid()
    );
$$;

create or replace function public.ayati_is_clinic_staff_for_patient(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.journeys j
    join public.clinic_memberships cm on cm.clinic_id = j.clinic_id
    where j.patient_id = target_patient_id
      and cm.user_id = auth.uid()
  )
  or exists (
    select 1
    from public.inquiries i
    join public.clinic_memberships cm on cm.clinic_id = i.clinic_id
    where i.patient_id = target_patient_id
      and cm.user_id = auth.uid()
  );
$$;

create or replace function public.ayati_is_patient_self_for_journey(target_journey_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.journeys j
    join public.patients p on p.id = j.patient_id
    where j.id = target_journey_id
      and p.auth_user_id = auth.uid()
  );
$$;

create or replace function public.ayati_is_caregiver_for_journey(target_journey_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.journeys j
    join public.caregiver_links cl on cl.dependent_patient_id = j.patient_id
    where j.id = target_journey_id
      and cl.caregiver_user_id = auth.uid()
      and cl.permission_scope @> '{"read": true}'::jsonb
  );
$$;

create or replace function public.ayati_is_clinic_staff_for_journey(target_journey_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.journeys j
    join public.clinic_memberships cm on cm.clinic_id = j.clinic_id
    where j.id = target_journey_id
      and cm.user_id = auth.uid()
  );
$$;

create or replace function public.ayati_is_clinic_staff_for_referral(target_from_clinic_id uuid, target_to_clinic_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from public.clinic_memberships cm
    where cm.user_id = auth.uid()
      and (cm.clinic_id = target_from_clinic_id or cm.clinic_id = target_to_clinic_id)
  );
$$;

revoke all on function public.ayati_is_patient_self(uuid) from public;
revoke all on function public.ayati_is_caregiver_for_patient(uuid) from public;
revoke all on function public.ayati_is_clinic_member_for_clinic(uuid) from public;
revoke all on function public.ayati_is_clinic_staff_for_patient(uuid) from public;
revoke all on function public.ayati_is_patient_self_for_journey(uuid) from public;
revoke all on function public.ayati_is_caregiver_for_journey(uuid) from public;
revoke all on function public.ayati_is_clinic_staff_for_journey(uuid) from public;
revoke all on function public.ayati_is_clinic_staff_for_referral(uuid, uuid) from public;

grant execute on function public.ayati_is_patient_self(uuid) to authenticated;
grant execute on function public.ayati_is_caregiver_for_patient(uuid) to authenticated;
grant execute on function public.ayati_is_clinic_member_for_clinic(uuid) to authenticated;
grant execute on function public.ayati_is_clinic_staff_for_patient(uuid) to authenticated;
grant execute on function public.ayati_is_patient_self_for_journey(uuid) to authenticated;
grant execute on function public.ayati_is_caregiver_for_journey(uuid) to authenticated;
grant execute on function public.ayati_is_clinic_staff_for_journey(uuid) to authenticated;
grant execute on function public.ayati_is_clinic_staff_for_referral(uuid, uuid) to authenticated;

drop policy if exists "Clinic members can read own membership" on public.clinic_memberships;
drop policy if exists "Patients can read own patient record" on public.patients;
drop policy if exists "Caregivers can read linked patients" on public.patients;
drop policy if exists "Clinic staff can read clinic patients" on public.patients;
drop policy if exists "Patients can read own insurance" on public.patient_insurance;
drop policy if exists "Caregivers can read dependent insurance" on public.patient_insurance;
drop policy if exists "Clinic staff can read clinic patient insurance" on public.patient_insurance;
drop policy if exists "Patients can read own inquiries" on public.inquiries;
drop policy if exists "Caregivers can read dependent inquiries" on public.inquiries;
drop policy if exists "Clinic staff can read clinic inquiries" on public.inquiries;
drop policy if exists "Patients can read own journeys" on public.journeys;
drop policy if exists "Caregivers can read dependent journeys" on public.journeys;
drop policy if exists "Clinic staff can read clinic journeys" on public.journeys;
drop policy if exists "Patients can read own care steps" on public.care_steps;
drop policy if exists "Caregivers can read dependent care steps" on public.care_steps;
drop policy if exists "Clinic staff can read clinic care steps" on public.care_steps;
drop policy if exists "Patients can read own reminders" on public.reminders;
drop policy if exists "Caregivers can read dependent reminders" on public.reminders;
drop policy if exists "Clinic staff can read clinic reminders" on public.reminders;
drop policy if exists "Patients can read own no show events" on public.no_show_events;
drop policy if exists "Caregivers can read dependent no show events" on public.no_show_events;
drop policy if exists "Clinic staff can read clinic no show events" on public.no_show_events;
drop policy if exists "Patients can read own referrals" on public.referrals;
drop policy if exists "Caregivers can read dependent referrals" on public.referrals;
drop policy if exists "Clinic staff can read clinic referrals" on public.referrals;
drop policy if exists "Caregivers can read own caregiver links" on public.caregiver_links;
drop policy if exists "Patients can read caregiver links to self" on public.caregiver_links;
drop policy if exists "Patients can read own journey events" on public.journey_events;
drop policy if exists "Caregivers can read dependent journey events" on public.journey_events;
drop policy if exists "Clinic staff can read clinic journey events" on public.journey_events;

create policy "Clinic members can read own membership"
on public.clinic_memberships for select
to authenticated
using (user_id = (select auth.uid()));

create policy "Patients can read own patient record"
on public.patients for select
to authenticated
using (auth_user_id = (select auth.uid()));

create policy "Caregivers can read linked patients"
on public.patients for select
to authenticated
using (public.ayati_is_caregiver_for_patient(id));

create policy "Clinic staff can read clinic patients"
on public.patients for select
to authenticated
using (public.ayati_is_clinic_staff_for_patient(id));

create policy "Patients can read own insurance"
on public.patient_insurance for select
to authenticated
using (public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent insurance"
on public.patient_insurance for select
to authenticated
using (public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic patient insurance"
on public.patient_insurance for select
to authenticated
using (public.ayati_is_clinic_staff_for_patient(patient_id));

create policy "Patients can read own inquiries"
on public.inquiries for select
to authenticated
using (patient_id is not null and public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent inquiries"
on public.inquiries for select
to authenticated
using (patient_id is not null and public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic inquiries"
on public.inquiries for select
to authenticated
using (clinic_id is not null and public.ayati_is_clinic_member_for_clinic(clinic_id));

create policy "Patients can read own journeys"
on public.journeys for select
to authenticated
using (public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent journeys"
on public.journeys for select
to authenticated
using (public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic journeys"
on public.journeys for select
to authenticated
using (clinic_id is not null and public.ayati_is_clinic_member_for_clinic(clinic_id));

create policy "Patients can read own care steps"
on public.care_steps for select
to authenticated
using (public.ayati_is_patient_self_for_journey(journey_id));

create policy "Caregivers can read dependent care steps"
on public.care_steps for select
to authenticated
using (public.ayati_is_caregiver_for_journey(journey_id));

create policy "Clinic staff can read clinic care steps"
on public.care_steps for select
to authenticated
using (public.ayati_is_clinic_staff_for_journey(journey_id));

create policy "Patients can read own reminders"
on public.reminders for select
to authenticated
using (public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent reminders"
on public.reminders for select
to authenticated
using (public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic reminders"
on public.reminders for select
to authenticated
using (journey_id is not null and public.ayati_is_clinic_staff_for_journey(journey_id));

create policy "Patients can read own no show events"
on public.no_show_events for select
to authenticated
using (public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent no show events"
on public.no_show_events for select
to authenticated
using (public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic no show events"
on public.no_show_events for select
to authenticated
using (clinic_id is not null and public.ayati_is_clinic_member_for_clinic(clinic_id));

create policy "Patients can read own referrals"
on public.referrals for select
to authenticated
using (public.ayati_is_patient_self(patient_id));

create policy "Caregivers can read dependent referrals"
on public.referrals for select
to authenticated
using (public.ayati_is_caregiver_for_patient(patient_id));

create policy "Clinic staff can read clinic referrals"
on public.referrals for select
to authenticated
using (public.ayati_is_clinic_staff_for_referral(from_clinic_id, to_clinic_id));

create policy "Caregivers can read own caregiver links"
on public.caregiver_links for select
to authenticated
using (caregiver_user_id = (select auth.uid()));

create policy "Patients can read caregiver links to self"
on public.caregiver_links for select
to authenticated
using (public.ayati_is_patient_self(dependent_patient_id));

create policy "Patients can read own journey events"
on public.journey_events for select
to authenticated
using (public.ayati_is_patient_self_for_journey(journey_id));

create policy "Caregivers can read dependent journey events"
on public.journey_events for select
to authenticated
using (public.ayati_is_caregiver_for_journey(journey_id));

create policy "Clinic staff can read clinic journey events"
on public.journey_events for select
to authenticated
using (public.ayati_is_clinic_staff_for_journey(journey_id));
