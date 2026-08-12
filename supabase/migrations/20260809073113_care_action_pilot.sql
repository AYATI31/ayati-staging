-- AYATI Care Action pilot.
-- Product boundary: execution of already-known, clinic-verified non-clinical actions only.
-- Do not store diagnosis, treatment notes, prescriptions, lab reports, raw Emirates ID, or raw insurance-card numbers here.

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create table if not exists public.care_action_pilot_organizations (
  id uuid primary key default gen_random_uuid(),
  organization_id uuid not null unique references public.clinics(id) on delete cascade,
  enabled boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.care_actions (
  id uuid primary key default gen_random_uuid(),
  public_reference text not null unique default ('CA-' || upper(replace(gen_random_uuid()::text, '-', ''))),
  organization_id uuid not null references public.clinics(id) on delete cascade,
  patient_id uuid null references public.patients(id) on delete set null,
  inquiry_id uuid null references public.inquiries(id) on delete set null,
  patient_display_name text not null,
  patient_phone_last4 text null constraint care_actions_patient_phone_last4_check check (
    patient_phone_last4 is null or patient_phone_last4 ~ '^[0-9]{2,4}$'
  ),
  title text not null,
  patient_instruction text not null,
  action_type text not null constraint care_actions_action_type_check check (action_type in (
    'referral',
    'document',
    'insurance',
    'authorization',
    'appointment',
    'diagnostic',
    'follow_up',
    'medication_collection',
    'administrative',
    'other'
  )),
  source_type text not null default 'manual' constraint care_actions_source_type_check check (source_type in (
    'manual',
    'csv_import',
    'future_integration'
  )),
  source_system text null,
  source_reference text null,
  status text not null default 'draft' constraint care_actions_status_check check (status in (
    'draft',
    'active',
    'waiting_on_patient',
    'waiting_on_clinic',
    'waiting_on_payer',
    'waiting_on_caregiver',
    'completed',
    'cancelled',
    'unknown'
  )),
  responsible_party text not null default 'unknown' constraint care_actions_responsible_party_check check (responsible_party in (
    'patient',
    'clinic',
    'payer',
    'caregiver',
    'external_provider',
    'unknown'
  )),
  blocker_type text null constraint care_actions_blocker_type_check check (
    blocker_type is null or blocker_type in (
      'missing_referral',
      'missing_document',
      'approval_pending',
      'patient_decision',
      'clinic_response',
      'payer_response',
      'caregiver_action',
      'scheduling',
      'cost',
      'other',
      'unknown'
    )
  ),
  required_before text null,
  due_at timestamptz null,
  nothing_required_from_patient boolean not null default false,
  completed_at timestamptz null,
  cancelled_at timestamptz null,
  created_by uuid null references auth.users(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint care_actions_completed_status_check check (
    (status = 'completed' and completed_at is not null and cancelled_at is null)
    or (status <> 'completed')
  ),
  constraint care_actions_cancelled_status_check check (
    (status = 'cancelled' and cancelled_at is not null)
    or (status <> 'cancelled')
  )
);

create table if not exists public.care_action_events (
  id uuid primary key default gen_random_uuid(),
  care_action_id uuid not null references public.care_actions(id) on delete cascade,
  organization_id uuid not null references public.clinics(id) on delete cascade,
  event_type text not null constraint care_action_events_event_type_check check (event_type in (
    'action_created',
    'action_activated',
    'patient_notified',
    'patient_viewed',
    'patient_acknowledged',
    'document_requested',
    'document_received',
    'reminder_sent',
    'staff_called_patient',
    'owner_changed',
    'status_changed',
    'action_completed',
    'action_cancelled',
    'intervention_logged',
    'outcome_verified'
  )),
  actor_type text not null constraint care_action_events_actor_type_check check (actor_type in (
    'patient',
    'caregiver',
    'clinic_staff',
    'ayati_admin',
    'system'
  )),
  actor_id uuid null,
  from_status text null,
  to_status text null,
  metadata jsonb not null default '{}'::jsonb constraint care_action_events_metadata_object_check check (jsonb_typeof(metadata) = 'object'),
  created_at timestamptz not null default now()
);

create table if not exists public.care_action_interventions (
  id uuid primary key default gen_random_uuid(),
  care_action_id uuid not null references public.care_actions(id) on delete cascade,
  organization_id uuid not null references public.clinics(id) on delete cascade,
  intervention_type text not null constraint care_action_interventions_type_check check (intervention_type in (
    'call',
    'whatsapp',
    'sms',
    'email',
    'in_person',
    'request_document',
    'explain_requirement',
    'other'
  )),
  performed_by uuid null references auth.users(id) on delete set null,
  performed_at timestamptz not null default now(),
  notes text null,
  outcome text not null default 'still_pending' constraint care_action_interventions_outcome_check check (outcome in (
    'no_response',
    'acknowledged',
    'completed',
    'still_pending',
    'other'
  )),
  created_at timestamptz not null default now()
);

create table if not exists public.care_action_outcomes (
  id uuid primary key default gen_random_uuid(),
  care_action_id uuid not null unique references public.care_actions(id) on delete cascade,
  organization_id uuid not null references public.clinics(id) on delete cascade,
  outcome_type text not null constraint care_action_outcomes_type_check check (outcome_type in (
    'completed',
    'not_completed',
    'completed_elsewhere',
    'cancelled',
    'unknown'
  )),
  verified_by uuid null references auth.users(id) on delete set null,
  verified_at timestamptz null,
  time_to_completion_seconds integer null constraint care_action_outcomes_time_check check (
    time_to_completion_seconds is null or time_to_completion_seconds >= 0
  ),
  staff_touch_count integer null constraint care_action_outcomes_touch_count_check check (
    staff_touch_count is null or staff_touch_count >= 0
  ),
  created_at timestamptz not null default now()
);

create index if not exists care_action_pilot_org_enabled_idx
on public.care_action_pilot_organizations(organization_id, enabled);

create index if not exists care_actions_org_status_due_idx
on public.care_actions(organization_id, status, due_at);

create index if not exists care_actions_org_responsible_idx
on public.care_actions(organization_id, responsible_party, status);

create index if not exists care_actions_patient_idx
on public.care_actions(patient_id, status);

create index if not exists care_actions_inquiry_idx
on public.care_actions(inquiry_id, status);

create index if not exists care_action_events_action_created_idx
on public.care_action_events(care_action_id, created_at desc);

create index if not exists care_action_events_org_created_idx
on public.care_action_events(organization_id, created_at desc);

create index if not exists care_action_interventions_action_created_idx
on public.care_action_interventions(care_action_id, created_at desc);

create index if not exists care_action_outcomes_org_created_idx
on public.care_action_outcomes(organization_id, created_at desc);

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'care_action_pilot_organizations_set_updated_at'
      and tgrelid = 'public.care_action_pilot_organizations'::regclass
  ) then
    create trigger care_action_pilot_organizations_set_updated_at
    before update on public.care_action_pilot_organizations
    for each row execute function public.set_updated_at();
  end if;

  if not exists (
    select 1 from pg_trigger
    where tgname = 'care_actions_set_updated_at'
      and tgrelid = 'public.care_actions'::regclass
  ) then
    create trigger care_actions_set_updated_at
    before update on public.care_actions
    for each row execute function public.set_updated_at();
  end if;
end $$;

alter table public.care_action_pilot_organizations enable row level security;
alter table public.care_actions enable row level security;
alter table public.care_action_events enable row level security;
alter table public.care_action_interventions enable row level security;
alter table public.care_action_outcomes enable row level security;

grant select on public.care_action_pilot_organizations to authenticated;
grant select on public.care_actions to authenticated;
grant select on public.care_action_events to authenticated;
grant select on public.care_action_interventions to authenticated;
grant select on public.care_action_outcomes to authenticated;

revoke all on public.care_action_pilot_organizations from anon;
revoke all on public.care_actions from anon;
revoke all on public.care_action_events from anon;
revoke all on public.care_action_interventions from anon;
revoke all on public.care_action_outcomes from anon;

revoke insert, update, delete on public.care_action_pilot_organizations from authenticated;
revoke insert, update, delete on public.care_actions from authenticated;
revoke insert, update, delete on public.care_action_events from authenticated;
revoke insert, update, delete on public.care_action_interventions from authenticated;
revoke insert, update, delete on public.care_action_outcomes from authenticated;

drop policy if exists "AYATI admins read care action pilot orgs" on public.care_action_pilot_organizations;
drop policy if exists "Clinic members read care action pilot orgs" on public.care_action_pilot_organizations;
drop policy if exists "AYATI admins read care actions" on public.care_actions;
drop policy if exists "Clinic members read care actions" on public.care_actions;
drop policy if exists "Patients read own care actions" on public.care_actions;
drop policy if exists "Caregivers read dependent care actions" on public.care_actions;
drop policy if exists "AYATI admins read care action events" on public.care_action_events;
drop policy if exists "Clinic members read care action events" on public.care_action_events;
drop policy if exists "Patients read own care action events" on public.care_action_events;
drop policy if exists "Caregivers read dependent care action events" on public.care_action_events;
drop policy if exists "AYATI admins read care action interventions" on public.care_action_interventions;
drop policy if exists "Clinic members read care action interventions" on public.care_action_interventions;
drop policy if exists "AYATI admins read care action outcomes" on public.care_action_outcomes;
drop policy if exists "Clinic members read care action outcomes" on public.care_action_outcomes;
drop policy if exists "Patients read own care action outcomes" on public.care_action_outcomes;
drop policy if exists "Caregivers read dependent care action outcomes" on public.care_action_outcomes;

create policy "AYATI admins read care action pilot orgs"
on public.care_action_pilot_organizations for select
to authenticated
using (public.is_ayati_admin());

create policy "Clinic members read care action pilot orgs"
on public.care_action_pilot_organizations for select
to authenticated
using (
  public.is_clinic_admin(organization_id)
  or public.ayati_is_clinic_member_for_clinic(organization_id)
);

create policy "AYATI admins read care actions"
on public.care_actions for select
to authenticated
using (public.is_ayati_admin());

create policy "Clinic members read care actions"
on public.care_actions for select
to authenticated
using (
  public.is_clinic_admin(organization_id)
  or public.ayati_is_clinic_member_for_clinic(organization_id)
);

create policy "Patients read own care actions"
on public.care_actions for select
to authenticated
using (patient_id is not null and public.ayati_is_patient_self(patient_id));

create policy "Caregivers read dependent care actions"
on public.care_actions for select
to authenticated
using (patient_id is not null and public.ayati_is_caregiver_for_patient(patient_id));

create policy "AYATI admins read care action events"
on public.care_action_events for select
to authenticated
using (public.is_ayati_admin());

create policy "Clinic members read care action events"
on public.care_action_events for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_events.care_action_id
      and (
        public.is_clinic_admin(ca.organization_id)
        or public.ayati_is_clinic_member_for_clinic(ca.organization_id)
      )
  )
);

create policy "Patients read own care action events"
on public.care_action_events for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_events.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_patient_self(ca.patient_id)
  )
);

create policy "Caregivers read dependent care action events"
on public.care_action_events for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_events.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_caregiver_for_patient(ca.patient_id)
  )
);

create policy "AYATI admins read care action interventions"
on public.care_action_interventions for select
to authenticated
using (public.is_ayati_admin());

create policy "Clinic members read care action interventions"
on public.care_action_interventions for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_interventions.care_action_id
      and (
        public.is_clinic_admin(ca.organization_id)
        or public.ayati_is_clinic_member_for_clinic(ca.organization_id)
      )
  )
);

create policy "AYATI admins read care action outcomes"
on public.care_action_outcomes for select
to authenticated
using (public.is_ayati_admin());

create policy "Clinic members read care action outcomes"
on public.care_action_outcomes for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_outcomes.care_action_id
      and (
        public.is_clinic_admin(ca.organization_id)
        or public.ayati_is_clinic_member_for_clinic(ca.organization_id)
      )
  )
);

create policy "Patients read own care action outcomes"
on public.care_action_outcomes for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_outcomes.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_patient_self(ca.patient_id)
  )
);

create policy "Caregivers read dependent care action outcomes"
on public.care_action_outcomes for select
to authenticated
using (
  exists (
    select 1
    from public.care_actions ca
    where ca.id = care_action_outcomes.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_caregiver_for_patient(ca.patient_id)
  )
);
