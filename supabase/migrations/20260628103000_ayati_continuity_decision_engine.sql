-- AYATI Continuity Decision Engine.
-- Product boundary: operational navigation, confidence, coordination, and continuity support only.
-- Do not store diagnosis, treatment advice, prescriptions, clinical records, or emergency triage decisions here.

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

create table if not exists public.continuity_decisions (
  id uuid primary key default gen_random_uuid(),
  inquiry_reference text not null references public.inquiries(public_reference) on delete cascade,
  decision_type text not null,
  confidence_score numeric(5,4) not null default 0.8500,
  severity text not null,
  reason text not null,
  recommended_next_action text not null,
  evidence_summary text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.continuity_decisions
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists inquiry_reference text,
  add column if not exists decision_type text,
  add column if not exists confidence_score numeric(5,4) default 0.8500,
  add column if not exists severity text,
  add column if not exists reason text,
  add column if not exists recommended_next_action text,
  add column if not exists evidence_summary text,
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'continuity_decisions'
      and column_name = 'id'
  ) then
    alter table public.continuity_decisions alter column id set default gen_random_uuid();
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'continuity_decisions'
      and column_name = 'created_at'
  ) then
    alter table public.continuity_decisions alter column created_at set default now();
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'continuity_decisions'
      and column_name = 'updated_at'
  ) then
    alter table public.continuity_decisions alter column updated_at set default now();
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_decisions'::regclass
      and conname = 'continuity_decisions_inquiry_reference_fkey'
  ) then
    alter table public.continuity_decisions
      add constraint continuity_decisions_inquiry_reference_fkey
      foreign key (inquiry_reference) references public.inquiries(public_reference) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_decisions'::regclass
      and conname = 'continuity_decisions_type_check'
  ) then
    alter table public.continuity_decisions
      add constraint continuity_decisions_type_check
      check (decision_type in (
        'confidence_drop_risk',
        'booking_hesitation',
        'insurance_delay',
        'no_response_risk',
        'unclear_next_step',
        'follow_up_gap',
        'caregiver_dependency',
        'language_support_needed',
        'referral_loop_open',
        'appointment_readiness'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_decisions'::regclass
      and conname = 'continuity_decisions_confidence_score_check'
  ) then
    alter table public.continuity_decisions
      add constraint continuity_decisions_confidence_score_check
      check (confidence_score >= 0 and confidence_score <= 1);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_decisions'::regclass
      and conname = 'continuity_decisions_severity_check'
  ) then
    alter table public.continuity_decisions
      add constraint continuity_decisions_severity_check
      check (severity in ('low', 'medium', 'high'));
  end if;
end $$;

-- Extend operational event vocabulary used by the decision engine.
-- This safely replaces the earlier check constraint with a wider non-clinical event list.
alter table public.inquiry_events
  drop constraint if exists inquiry_events_type_check;

alter table public.inquiry_events
  add constraint inquiry_events_type_check
  check (event_type in (
    'inquiry_created',
    'coordinator_called',
    'insurance_requested',
    'insurance_confirmed',
    'appointment_offered',
    'appointment_booked',
    'patient_no_response',
    'reminder_sent',
    'follow_up_due',
    'follow_up_completed',
    'journey_started',
    'journey_completed',
    'missing_information_requested',
    'status_changed',
    'assignment_updated',
    'note_added',
    'continuity_signal_generated',
    'language_support_confirmed',
    'prep_checklist_completed',
    'referral_sent',
    'referral_loop_closed'
  ));

create unique index if not exists continuity_decisions_reference_type_idx
on public.continuity_decisions(inquiry_reference, decision_type);

create index if not exists continuity_decisions_reference_severity_updated_idx
on public.continuity_decisions(inquiry_reference, severity, updated_at desc);

alter table public.continuity_decisions enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'continuity_decisions_set_updated_at'
      and tgrelid = 'public.continuity_decisions'::regclass
  ) then
    create trigger continuity_decisions_set_updated_at
    before update on public.continuity_decisions
    for each row execute function public.set_updated_at();
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'continuity_decisions'
      and policyname = 'AYATI admins read continuity decisions'
  ) then
    create policy "AYATI admins read continuity decisions"
    on public.continuity_decisions for select
    to authenticated
    using (public.is_ayati_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'continuity_decisions'
      and policyname = 'Clinic admins read assigned continuity decisions'
  ) then
    create policy "Clinic admins read assigned continuity decisions"
    on public.continuity_decisions for select
    to authenticated
    using (
      exists (
        select 1 from public.inquiries
        where inquiries.public_reference = continuity_decisions.inquiry_reference
          and inquiries.clinic_id is not null
          and public.is_clinic_admin(inquiries.clinic_id)
      )
    );
  end if;
end $$;
