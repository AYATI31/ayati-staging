-- AYATI Continuity Intelligence layer.
-- Product boundary: operational navigation, coordination, and continuity support only.
-- Do not store diagnosis, treatment notes, prescriptions, lab reports, or clinical records here.

create extension if not exists "pgcrypto";

create table if not exists public.inquiry_events (
  id uuid primary key default gen_random_uuid(),
  inquiry_reference text not null references public.inquiries(public_reference) on delete cascade,
  event_type text not null,
  event_label text not null,
  event_note text,
  actor_type text not null,
  created_at timestamptz not null default now()
);

alter table public.inquiry_events
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists inquiry_reference text,
  add column if not exists event_type text,
  add column if not exists event_label text,
  add column if not exists event_note text,
  add column if not exists actor_type text,
  add column if not exists created_at timestamptz default now();

create table if not exists public.inquiry_assignments (
  id uuid primary key default gen_random_uuid(),
  inquiry_reference text not null unique references public.inquiries(public_reference) on delete cascade,
  assigned_to text not null,
  priority text not null default 'routine',
  due_at timestamptz,
  current_state text not null default 'new',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.inquiry_assignments
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists inquiry_reference text,
  add column if not exists assigned_to text,
  add column if not exists priority text default 'routine',
  add column if not exists due_at timestamptz,
  add column if not exists current_state text default 'new',
  add column if not exists created_at timestamptz default now(),
  add column if not exists updated_at timestamptz default now();

create table if not exists public.coordinator_notes (
  id uuid primary key default gen_random_uuid(),
  inquiry_reference text not null references public.inquiries(public_reference) on delete cascade,
  note text not null,
  author_name text not null,
  created_at timestamptz not null default now()
);

alter table public.coordinator_notes
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists inquiry_reference text,
  add column if not exists note text,
  add column if not exists author_name text,
  add column if not exists created_at timestamptz default now();

create table if not exists public.continuity_signals (
  id uuid primary key default gen_random_uuid(),
  inquiry_reference text not null references public.inquiries(public_reference) on delete cascade,
  signal_type text not null,
  severity text not null,
  reason text not null,
  recommended_next_action text not null,
  created_at timestamptz not null default now()
);

alter table public.continuity_signals
  add column if not exists id uuid default gen_random_uuid(),
  add column if not exists inquiry_reference text,
  add column if not exists signal_type text,
  add column if not exists severity text,
  add column if not exists reason text,
  add column if not exists recommended_next_action text,
  add column if not exists created_at timestamptz default now();

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_events'::regclass
      and conname = 'inquiry_events_type_check'
  ) then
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
        'journey_started',
        'journey_completed',
        'missing_information_requested',
        'status_changed',
        'assignment_updated',
        'note_added',
        'continuity_signal_generated'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_events'::regclass
      and conname = 'inquiry_events_actor_type_check'
  ) then
    alter table public.inquiry_events
      add constraint inquiry_events_actor_type_check
      check (actor_type in ('patient', 'caregiver', 'clinic_admin', 'ayati_operator', 'system'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_assignments'::regclass
      and conname = 'inquiry_assignments_priority_check'
  ) then
    alter table public.inquiry_assignments
      add constraint inquiry_assignments_priority_check
      check (priority in ('routine', 'soon', 'urgent'));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_assignments'::regclass
      and conname = 'inquiry_assignments_current_state_check'
  ) then
    alter table public.inquiry_assignments
      add constraint inquiry_assignments_current_state_check
      check (current_state in (
        'new',
        'contacting',
        'awaiting_patient',
        'awaiting_insurance',
        'ready_to_book',
        'booked',
        'follow_up_due',
        'completed',
        'closed'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_signals'::regclass
      and conname = 'continuity_signals_type_check'
  ) then
    alter table public.continuity_signals
      add constraint continuity_signals_type_check
      check (signal_type in (
        'delayed_response',
        'insurance_blocker',
        'unclear_next_step',
        'no_show_risk',
        'follow_up_gap',
        'caregiver_dependency',
        'language_barrier'
      ));
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_signals'::regclass
      and conname = 'continuity_signals_severity_check'
  ) then
    alter table public.continuity_signals
      add constraint continuity_signals_severity_check
      check (severity in ('low', 'medium', 'high'));
  end if;
end $$;

do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'inquiry_events'
      and column_name = 'id'
  ) then
    alter table public.inquiry_events alter column id set default gen_random_uuid();
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'inquiry_assignments'
      and column_name = 'id'
  ) then
    alter table public.inquiry_assignments alter column id set default gen_random_uuid();
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'coordinator_notes'
      and column_name = 'id'
  ) then
    alter table public.coordinator_notes alter column id set default gen_random_uuid();
  end if;

  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public'
      and table_name = 'continuity_signals'
      and column_name = 'id'
  ) then
    alter table public.continuity_signals alter column id set default gen_random_uuid();
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_events'::regclass
      and conname = 'inquiry_events_inquiry_reference_fkey'
  ) then
    alter table public.inquiry_events
      add constraint inquiry_events_inquiry_reference_fkey
      foreign key (inquiry_reference) references public.inquiries(public_reference) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_assignments'::regclass
      and conname = 'inquiry_assignments_inquiry_reference_fkey'
  ) then
    alter table public.inquiry_assignments
      add constraint inquiry_assignments_inquiry_reference_fkey
      foreign key (inquiry_reference) references public.inquiries(public_reference) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.inquiry_assignments'::regclass
      and conname = 'inquiry_assignments_inquiry_reference_key'
  ) then
    alter table public.inquiry_assignments
      add constraint inquiry_assignments_inquiry_reference_key unique (inquiry_reference);
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.coordinator_notes'::regclass
      and conname = 'coordinator_notes_inquiry_reference_fkey'
  ) then
    alter table public.coordinator_notes
      add constraint coordinator_notes_inquiry_reference_fkey
      foreign key (inquiry_reference) references public.inquiries(public_reference) on delete cascade;
  end if;

  if not exists (
    select 1 from pg_constraint
    where conrelid = 'public.continuity_signals'::regclass
      and conname = 'continuity_signals_inquiry_reference_fkey'
  ) then
    alter table public.continuity_signals
      add constraint continuity_signals_inquiry_reference_fkey
      foreign key (inquiry_reference) references public.inquiries(public_reference) on delete cascade;
  end if;
end $$;

create unique index if not exists continuity_signals_reference_type_idx
on public.continuity_signals(inquiry_reference, signal_type);

create index if not exists inquiry_events_reference_created_idx
on public.inquiry_events(inquiry_reference, created_at desc);

create index if not exists inquiry_assignments_state_due_idx
on public.inquiry_assignments(current_state, due_at);

create index if not exists inquiry_assignments_reference_idx
on public.inquiry_assignments(inquiry_reference);

create index if not exists coordinator_notes_reference_created_idx
on public.coordinator_notes(inquiry_reference, created_at desc);

create index if not exists continuity_signals_reference_severity_idx
on public.continuity_signals(inquiry_reference, severity);

alter table public.inquiry_events enable row level security;
alter table public.inquiry_assignments enable row level security;
alter table public.coordinator_notes enable row level security;
alter table public.continuity_signals enable row level security;

do $$
begin
  if not exists (
    select 1 from pg_trigger
    where tgname = 'inquiry_assignments_set_updated_at'
      and tgrelid = 'public.inquiry_assignments'::regclass
  ) then
    create trigger inquiry_assignments_set_updated_at
    before update on public.inquiry_assignments
    for each row execute function public.set_updated_at();
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'inquiry_events'
      and policyname = 'AYATI admins read inquiry events'
  ) then
    create policy "AYATI admins read inquiry events"
    on public.inquiry_events for select
    to authenticated
    using (public.is_ayati_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'inquiry_events'
      and policyname = 'Clinic admins read assigned inquiry events'
  ) then
    create policy "Clinic admins read assigned inquiry events"
    on public.inquiry_events for select
    to authenticated
    using (
      exists (
        select 1 from public.inquiries
        where inquiries.public_reference = inquiry_events.inquiry_reference
          and inquiries.clinic_id is not null
          and public.is_clinic_admin(inquiries.clinic_id)
      )
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'inquiry_assignments'
      and policyname = 'AYATI admins read inquiry assignments'
  ) then
    create policy "AYATI admins read inquiry assignments"
    on public.inquiry_assignments for select
    to authenticated
    using (public.is_ayati_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'inquiry_assignments'
      and policyname = 'Clinic admins read assigned inquiry assignments'
  ) then
    create policy "Clinic admins read assigned inquiry assignments"
    on public.inquiry_assignments for select
    to authenticated
    using (
      exists (
        select 1 from public.inquiries
        where inquiries.public_reference = inquiry_assignments.inquiry_reference
          and inquiries.clinic_id is not null
          and public.is_clinic_admin(inquiries.clinic_id)
      )
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'coordinator_notes'
      and policyname = 'AYATI admins read coordinator notes'
  ) then
    create policy "AYATI admins read coordinator notes"
    on public.coordinator_notes for select
    to authenticated
    using (public.is_ayati_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'coordinator_notes'
      and policyname = 'Clinic admins read assigned coordinator notes'
  ) then
    create policy "Clinic admins read assigned coordinator notes"
    on public.coordinator_notes for select
    to authenticated
    using (
      exists (
        select 1 from public.inquiries
        where inquiries.public_reference = coordinator_notes.inquiry_reference
          and inquiries.clinic_id is not null
          and public.is_clinic_admin(inquiries.clinic_id)
      )
    );
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'continuity_signals'
      and policyname = 'AYATI admins read continuity signals'
  ) then
    create policy "AYATI admins read continuity signals"
    on public.continuity_signals for select
    to authenticated
    using (public.is_ayati_admin());
  end if;

  if not exists (
    select 1 from pg_policies
    where schemaname = 'public'
      and tablename = 'continuity_signals'
      and policyname = 'Clinic admins read assigned continuity signals'
  ) then
    create policy "Clinic admins read assigned continuity signals"
    on public.continuity_signals for select
    to authenticated
    using (
      exists (
        select 1 from public.inquiries
        where inquiries.public_reference = continuity_signals.inquiry_reference
          and inquiries.clinic_id is not null
          and public.is_clinic_admin(inquiries.clinic_id)
      )
    );
  end if;
end $$;
