# AYATI Care Action Pilot

## Product thesis

AYATI validates one pilot thesis: when a valid healthcare requirement is already known, the missing value is execution ownership. A Care Action records the known non-clinical step, the owner, the blocker, staff interventions, and the verified outcome.

AYATI does not decide whether a clinical action is medically necessary. Clinics remain the source of truth.

## Current repository audit

- Stack: Next.js App Router, React, TypeScript, Tailwind CSS, Supabase/PostgreSQL.
- Existing server persistence: inquiries, pre-visit forms, inquiry status events, continuity events, assignments, notes, signals, and decisions.
- Existing patient access: phone plus inquiry reference creates a signed httpOnly cookie.
- Existing clinic UI: inquiry queue and selected patient workspace.
- Existing admin UI: AYATI operator control surface.
- Existing caregiver UI: Supabase-backed dependent access with explicit active consent and permissions.
- Existing database: Supabase migrations with RLS helpers for patient, caregiver, clinic member, and AYATI admin reads.

## Reused

- Supabase service-role server client for route handlers.
- Existing `clinics`, `patients`, `inquiries`, `clinic_memberships`, and caregiver authorization helper functions.
- Patient inquiry access cookie and `/patient/inquiry/[reference]` route.
- Clinic admin page and AYATI super admin route groups.
- Current AYATI visual language.

## Modified

- Added Care Action schema, RLS, domain state machine, server route handlers, clinic queue UI, patient next-step card, and pilot analytics.
- Added guarded fictional pilot bootstrap/reset controls isolated by `is_demo` and `AYATI-DEMO-%` references.
- Added environment flag `CARE_ACTIONS_PILOT`.

## Deprecated for the pilot

- Presenting the clinic workspace as analytics-first.
- Showing patient-facing operational complexity before a single next step.
- Treating a caregiver link as unrestricted access. Caregiver access now requires active consent and explicit permissions.

## Security risks discovered

- Clinic, caregiver, and super-admin route gates are implemented but still require isolated staging role tests.
- Demo seed data is fictional, but demo mode must remain isolated from production-like UI.
- The configured local Supabase project has not received the reviewed pilot migration; do not use that connection for end-to-end pilot mutations.

## Pilot scope implemented

- Care Action Record: known operational step, owner, blocker, due date, source reference, and patient-safe instruction.
- Immutable Care Action events.
- Staff interventions.
- Verified outcomes.
- Deterministic status transition layer.
- Patient next-step surface.
- Clinic Care Action queue.
- AYATI pilot analytics.

## Explicitly not implemented

- ML, prediction, diagnosis, clinical advice, insurance eligibility inference, revenue recovery claims, WhatsApp/SMS/email provider sends, national health record integrations, FHIR, NABIDH, Malaffi, Riayati, MeDAS, Axora, or pharmacy integrations.

## Pilot scenario

Fictional patient: Mariam Noor (Demo).

1. Care Action: Complete GP consultation. Owner: patient. Status: waiting on patient.
2. After staff verifies completion, next Care Action: Insurance approval. Owner: payer/clinic. Status: waiting on payer.
3. After approval, next Care Action: Book specialist appointment. Owner: patient.
4. Final outcome: completed.

## Deployment plan

1. Run local lint, typecheck, and production build.
2. Apply migration `supabase/migrations/20260809073113_care_action_pilot.sql` to staging.
3. Seed fictional pilot data with `scripts/seed-demo-data.sql`.
4. Enable `CARE_ACTIONS_PILOT=true` only for local/staging or insert enabled clinic rows into `care_action_pilot_organizations`.
5. Smoke-test clinic coordinator, patient tracking, and AYATI admin analytics.
6. Run security checks: no service role in client bundle, patient access requires signed cookie, no debug labels in production-like UI.
7. Deploy Vercel preview.
8. Pilot production only after auth/RBAC gates are confirmed.
