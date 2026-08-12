-- AYATI staging RLS and consent hardening.
-- This migration is additive and safe for projects that already received the earlier prototype schema.

alter type public.audit_actor_role add value if not exists 'clinic_staff';
alter type public.audit_entity_type add value if not exists 'inquiry_status';
alter type public.audit_entity_type add value if not exists 'clinic_membership';
alter type public.audit_entity_type add value if not exists 'patient';
alter type public.audit_entity_type add value if not exists 'caregiver_consent';
alter type public.audit_entity_type add value if not exists 'care_action';

create table if not exists public.caregiver_consents (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  caregiver_user_id uuid not null references auth.users(id) on delete cascade,
  granted_by_user_id uuid references auth.users(id) on delete set null,
  relationship text not null,
  status text not null default 'pending',
  permission_scope jsonb not null default '{"read": true, "book": true, "message_clinic": true}'::jsonb,
  requested_at timestamptz not null default now(),
  decided_at timestamptz,
  expires_at timestamptz,
  revoked_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.caregiver_links
  add column if not exists consent_id uuid;

alter table public.inquiry_status_events
  add column if not exists patient_visible boolean not null default false,
  add column if not exists patient_copy_en text,
  add column if not exists patient_copy_ar text,
  add column if not exists actor_type text,
  add column if not exists actor_user_id uuid,
  add column if not exists idempotency_key text;

alter table public.care_action_events
  add column if not exists patient_visible boolean not null default false,
  add column if not exists patient_copy_en text,
  add column if not exists patient_copy_ar text;

alter table public.audit_log_events
  add column if not exists actor_user_id uuid,
  add column if not exists patient_id uuid,
  add column if not exists request_id text;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.caregiver_consents'::regclass
      and conname = 'caregiver_consents_status_check'
  ) then
    alter table public.caregiver_consents
      add constraint caregiver_consents_status_check
      check (status in ('pending', 'active', 'declined', 'revoked', 'expired'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.caregiver_consents'::regclass
      and conname = 'caregiver_consents_scope_object_check'
  ) then
    alter table public.caregiver_consents
      add constraint caregiver_consents_scope_object_check
      check (jsonb_typeof(permission_scope) = 'object');
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.caregiver_consents'::regclass
      and conname = 'caregiver_consents_active_time_check'
  ) then
    alter table public.caregiver_consents
      add constraint caregiver_consents_active_time_check
      check (status <> 'active' or decided_at is not null);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.caregiver_consents'::regclass
      and conname = 'caregiver_consents_revoked_time_check'
  ) then
    alter table public.caregiver_consents
      add constraint caregiver_consents_revoked_time_check
      check (status <> 'revoked' or revoked_at is not null);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.caregiver_links'::regclass
      and conname = 'caregiver_links_consent_id_fkey'
  ) then
    alter table public.caregiver_links
      add constraint caregiver_links_consent_id_fkey
      foreign key (consent_id) references public.caregiver_consents(id) on delete restrict;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_status_events'::regclass
      and conname = 'inquiry_status_events_actor_user_id_fkey'
  ) then
    alter table public.inquiry_status_events
      add constraint inquiry_status_events_actor_user_id_fkey
      foreign key (actor_user_id) references auth.users(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_status_events'::regclass
      and conname = 'inquiry_status_events_actor_type_check'
  ) then
    alter table public.inquiry_status_events
      add constraint inquiry_status_events_actor_type_check
      check (actor_type is null or actor_type in ('patient', 'caregiver', 'clinic_staff', 'ayati_admin', 'system'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.audit_log_events'::regclass
      and conname = 'audit_log_events_actor_user_id_fkey'
  ) then
    alter table public.audit_log_events
      add constraint audit_log_events_actor_user_id_fkey
      foreign key (actor_user_id) references auth.users(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.audit_log_events'::regclass
      and conname = 'audit_log_events_patient_id_fkey'
  ) then
    alter table public.audit_log_events
      add constraint audit_log_events_patient_id_fkey
      foreign key (patient_id) references public.patients(id) on delete set null;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.audit_log_events'::regclass
      and conname = 'audit_log_events_metadata_object_check'
  ) then
    alter table public.audit_log_events
      add constraint audit_log_events_metadata_object_check
      check (jsonb_typeof(metadata) = 'object');
  end if;
end $$;

create index if not exists caregiver_consents_patient_status_idx
on public.caregiver_consents(patient_id, status);

create index if not exists caregiver_consents_user_status_idx
on public.caregiver_consents(caregiver_user_id, status);

create unique index if not exists caregiver_consents_one_active_idx
on public.caregiver_consents(patient_id, caregiver_user_id)
where status = 'active';

create index if not exists caregiver_links_consent_idx
on public.caregiver_links(consent_id)
where consent_id is not null;

create unique index if not exists inquiry_status_events_idempotency_idx
on public.inquiry_status_events(inquiry_id, idempotency_key)
where idempotency_key is not null;

create index if not exists inquiry_status_events_patient_visible_idx
on public.inquiry_status_events(inquiry_id, created_at desc)
where patient_visible;

create index if not exists care_action_events_patient_visible_idx
on public.care_action_events(care_action_id, created_at desc)
where patient_visible;

create index if not exists audit_log_events_actor_user_idx
on public.audit_log_events(actor_user_id, created_at desc)
where actor_user_id is not null;

create index if not exists audit_log_events_patient_idx
on public.audit_log_events(patient_id, created_at desc)
where patient_id is not null;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'caregiver_consents_set_updated_at'
      and tgrelid = 'public.caregiver_consents'::regclass
  ) then
    create trigger caregiver_consents_set_updated_at
    before update on public.caregiver_consents
    for each row execute function public.set_updated_at();
  end if;
end $$;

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

create or replace function public.ayati_is_caregiver_for_patient(target_patient_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_patient_id is not null
    and (select auth.uid()) is not null
    and exists (
      select 1
      from public.caregiver_links cl
      join public.caregiver_consents cc
        on cc.id = cl.consent_id
       and cc.patient_id = cl.dependent_patient_id
       and cc.caregiver_user_id = cl.caregiver_user_id
      where cl.dependent_patient_id = target_patient_id
        and cl.caregiver_user_id = (select auth.uid())
        and cl.permission_scope @> '{"read": true}'::jsonb
        and cc.permission_scope @> '{"read": true}'::jsonb
        and cc.status = 'active'
        and (cc.expires_at is null or cc.expires_at > now())
        and cc.revoked_at is null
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
    select 1 from public.journeys j
    where j.id = target_journey_id
      and public.ayati_is_caregiver_for_patient(j.patient_id)
  );
$$;

revoke all on function public.is_clinic_admin(uuid) from public, anon;
revoke all on function public.ayati_is_caregiver_for_patient(uuid) from public, anon;
revoke all on function public.ayati_is_caregiver_for_journey(uuid) from public, anon;
grant execute on function public.is_clinic_admin(uuid) to authenticated;
grant execute on function public.ayati_is_caregiver_for_patient(uuid) to authenticated;
grant execute on function public.ayati_is_caregiver_for_journey(uuid) to authenticated;

alter table public.clinics enable row level security;
alter table public.clinic_memberships enable row level security;
alter table public.patients enable row level security;
alter table public.caregiver_consents enable row level security;
alter table public.caregiver_links enable row level security;
alter table public.care_actions enable row level security;
alter table public.care_action_events enable row level security;
alter table public.inquiry_status_events enable row level security;
alter table public.audit_log_events enable row level security;

revoke all on public.caregiver_consents from anon;
revoke insert, update, delete on public.clinics, public.clinic_memberships,
  public.patients, public.caregiver_consents, public.caregiver_links,
  public.care_actions, public.care_action_events, public.inquiry_status_events,
  public.audit_log_events from anon, authenticated;

grant select on public.clinics, public.clinic_memberships, public.patients,
  public.caregiver_consents, public.caregiver_links, public.care_actions,
  public.care_action_events, public.inquiry_status_events,
  public.audit_log_events to authenticated;

drop policy if exists "Consent participants read caregiver consent" on public.caregiver_consents;
create policy "Consent participants read caregiver consent"
on public.caregiver_consents for select to authenticated
using (
  caregiver_user_id = (select auth.uid())
  or public.ayati_is_patient_self(patient_id)
  or (select public.is_ayati_admin())
);

drop policy if exists "Caregivers can read linked patients" on public.patients;
create policy "Caregivers can read linked patients"
on public.patients for select to authenticated
using ((select public.ayati_is_caregiver_for_patient(id)));

drop policy if exists "Caregivers can read own caregiver links" on public.caregiver_links;
create policy "Caregivers can read own caregiver links"
on public.caregiver_links for select to authenticated
using (
  caregiver_user_id = (select auth.uid())
  and consent_id is not null
  and (select public.ayati_is_caregiver_for_patient(dependent_patient_id))
);

drop policy if exists "Clinic members read own clinic" on public.clinics;
create policy "Clinic members read own clinic"
on public.clinics for select to authenticated
using ((select public.ayati_is_clinic_member_for_clinic(id)));

drop policy if exists "Clinic members read memberships" on public.clinic_memberships;
create policy "Clinic members read memberships"
on public.clinic_memberships for select to authenticated
using (
  user_id = (select auth.uid())
  or (select public.is_ayati_admin())
  or (select public.is_clinic_admin(clinic_id))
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
    select 1 from public.inquiries i
    where i.id = inquiry_status_events.inquiry_id
      and i.patient_id is not null
      and public.ayati_is_patient_self(i.patient_id)
  )
);

drop policy if exists "Caregivers read patient visible status history" on public.inquiry_status_events;
create policy "Caregivers read patient visible status history"
on public.inquiry_status_events for select to authenticated
using (
  patient_visible
  and exists (
    select 1 from public.inquiries i
    where i.id = inquiry_status_events.inquiry_id
      and i.patient_id is not null
      and public.ayati_is_caregiver_for_patient(i.patient_id)
  )
);

drop policy if exists "Patients read own care action events" on public.care_action_events;
create policy "Patients read own care action events"
on public.care_action_events for select to authenticated
using (
  patient_visible
  and exists (
    select 1 from public.care_actions ca
    where ca.id = care_action_events.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_patient_self(ca.patient_id)
  )
);

drop policy if exists "Caregivers read dependent care action events" on public.care_action_events;
create policy "Caregivers read dependent care action events"
on public.care_action_events for select to authenticated
using (
  patient_visible
  and exists (
    select 1 from public.care_actions ca
    where ca.id = care_action_events.care_action_id
      and ca.patient_id is not null
      and public.ayati_is_caregiver_for_patient(ca.patient_id)
  )
);

drop policy if exists "Clinic members read own audit events" on public.audit_log_events;
create policy "Clinic members read own audit events"
on public.audit_log_events for select to authenticated
using (clinic_id is not null and (select public.ayati_is_clinic_member_for_clinic(clinic_id)));

do $$
declare
  table_name text;
begin
  foreach table_name in array array[
    'inquiry_events',
    'inquiry_assignments',
    'coordinator_notes',
    'continuity_signals',
    'continuity_decisions'
  ]
  loop
    execute format('alter table public.%I enable row level security', table_name);
  end loop;
end $$;

drop policy if exists "Clinic members read inquiry events" on public.inquiry_events;
create policy "Clinic members read inquiry events"
on public.inquiry_events for select to authenticated
using (
  exists (
    select 1 from public.inquiries i
    where i.public_reference = inquiry_events.inquiry_reference
      and i.clinic_id is not null
      and public.ayati_is_clinic_member_for_clinic(i.clinic_id)
  )
);

drop policy if exists "Clinic members read inquiry assignments" on public.inquiry_assignments;
create policy "Clinic members read inquiry assignments"
on public.inquiry_assignments for select to authenticated
using (
  exists (
    select 1 from public.inquiries i
    where i.public_reference = inquiry_assignments.inquiry_reference
      and i.clinic_id is not null
      and public.ayati_is_clinic_member_for_clinic(i.clinic_id)
  )
);

drop policy if exists "Clinic members read coordinator notes" on public.coordinator_notes;
create policy "Clinic members read coordinator notes"
on public.coordinator_notes for select to authenticated
using (
  exists (
    select 1 from public.inquiries i
    where i.public_reference = coordinator_notes.inquiry_reference
      and i.clinic_id is not null
      and public.ayati_is_clinic_member_for_clinic(i.clinic_id)
  )
);

drop policy if exists "Clinic members read continuity signals" on public.continuity_signals;
create policy "Clinic members read continuity signals"
on public.continuity_signals for select to authenticated
using (
  exists (
    select 1 from public.inquiries i
    where i.public_reference = continuity_signals.inquiry_reference
      and i.clinic_id is not null
      and public.ayati_is_clinic_member_for_clinic(i.clinic_id)
  )
);

drop policy if exists "Clinic members read continuity decisions" on public.continuity_decisions;
create policy "Clinic members read continuity decisions"
on public.continuity_decisions for select to authenticated
using (
  exists (
    select 1 from public.inquiries i
    where i.public_reference = continuity_decisions.inquiry_reference
      and i.clinic_id is not null
      and public.ayati_is_clinic_member_for_clinic(i.clinic_id)
  )
);

comment on table public.caregiver_consents is
  'Explicit consent record. Caregiver access requires an active, unexpired record linked through caregiver_links.';
comment on column public.inquiry_status_events.patient_visible is
  'Controls whether an event is safe for patient and consented-caregiver timelines.';
comment on column public.care_action_events.patient_visible is
  'Defaults false so operational metadata is not exposed without an explicit patient-safe event.';
