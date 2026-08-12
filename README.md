# AYATI Pilot Foundation

AYATI is a healthcare confidence layer for operational continuity. It helps a patient or caregiver understand the next step and helps a clinic coordinator see who needs action. It is not an EMR, diagnosis tool, treatment service, emergency triage service, or medical rules engine.

This repository is a single Next.js application with three isolated route surfaces:

- Patient/Caregiver PWA: `/`, `/help-me-choose`, `/patient/track`, `/patient/inquiry/[reference]`, `/caregiver`
- Clinic Workspace: `/clinic-admin`
- AYATI Super Admin: `/ayati-admin`

Clinic and super-admin pages require Supabase Auth roles. Patient journey access requires both phone and reference, then uses a signed, httpOnly access cookie. Caregiver data requires an authenticated caregiver, active consent, an explicit link, and matching permissions.

## Stack

- Next.js 16 App Router, React 19, TypeScript
- Tailwind CSS
- Supabase Auth and PostgreSQL with RLS
- Zod server validation
- Vitest and Playwright
- Installable PWA shell with sensitive-route no-store rules

## Local App

```bash
npm install
cp .env.local.example .env.local
npm run dev:host
```

Open [http://localhost:3000](http://localhost:3000). A phone on the same network can open the network URL printed by Next.js. Service-worker installation on a physical phone requires HTTPS; use an isolated HTTPS staging deployment for install testing.

## Environment

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SUPABASE_EXPECTED_PROJECT_REF=
SUPABASE_SECRET_KEY=
# Legacy fallback only:
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_EXPECTED_PROJECT_REF=
PATIENT_ACCESS_SIGNING_SECRET=
NEXT_PUBLIC_APP_ORIGIN=http://localhost:3000
AYATI_DEV_ORIGIN_HOSTS=10.10.10.17,*.ngrok-free.dev
NEXT_PUBLIC_AYATI_MODE=pilot
NEXT_PUBLIC_SHOW_DEBUG=false
CARE_ACTIONS_PILOT=true
AYATI_DEMO_DEFAULT_PASSWORD=
AYATI_CAREGIVER_PILOT_CODE=
AYATI_ALLOW_PILOT_BOOTSTRAP=false
```

`SUPABASE_SECRET_KEY`, the legacy `SUPABASE_SERVICE_ROLE_KEY`, `PATIENT_ACCESS_SIGNING_SECRET`, and the demo password are server-only. Never prefix them with `NEXT_PUBLIC_`. Prefer a new `sb_secret_...` key so it can be independently revoked. Set both expected project refs so the app fails closed if a staging build points at the wrong Supabase project.

## Permanent Pilot URL

Do not use ngrok for scheduled patient feedback sessions. Connect the GitHub `staging` branch to a Vercel Preview/Staging environment and assign one branch domain, such as `pilot.ayati.health`. Configure all variables above in that environment, with `NEXT_PUBLIC_APP_ORIGIN` set to the permanent HTTPS URL.

Before every session, verify the deployment without signing in or accessing patient data:

```bash
npm run pilot:check -- https://pilot.ayati.health
```

The check fails if the frontend, Supabase connection, PWA manifest, patient home, or caregiver surface is unavailable. Continue using fictional records only; the shared caregiver pilot code is not suitable for real patient data.

## Database

Ordered migrations in `supabase/migrations` are canonical. `supabase/schema.sql` is reference-only.

With Docker Desktop running:

```bash
supabase start
supabase db reset --local --no-seed
supabase db query --local --file scripts/verify-supabase-foundation.sql
supabase db advisors --local
```

Before applying to an isolated staging project:

```bash
supabase link --project-ref YOUR_STAGING_PROJECT_REF
supabase db push --dry-run
supabase db push
```

Review the dry run. Do not apply these pilot migrations to a production project first.

The canonical state path is:

- `journeys`: current stage, next owner, blocker, current action
- `journey_events`: immutable domain transitions
- `appointments`: offered and confirmed slot state
- `care_actions`: current operational next action
- `journey_requirements`: explicit information blockers and provenance
- `inquiries`: compatibility projection for the existing clinic UI
- `audit_log_events`: mutation audit trail

`transition_ayati_journey` updates these records atomically and rejects invalid transitions.

## Dummy Pilot Environment

Dummy data is created only in the isolated pilot project. It is not embedded in patient or clinic components.

After setting a 12+ character demo password and confirming the project ref:

```bash
AYATI_ALLOW_PILOT_BOOTSTRAP=true npm run pilot:bootstrap
```

This creates a fictional pilot facility, three clearly marked demo patients, an AYATI admin, clinic coordinator, caregiver, active caregiver consent, and canonical journeys. Credentials use the value from `AYATI_DEMO_DEFAULT_PASSWORD`.

Reset only rows explicitly marked as demo, plus Auth users marked `ayati_demo`:

```bash
AYATI_ALLOW_PILOT_BOOTSTRAP=true npm run pilot:reset
```

The same create/reset controls are available to an authenticated AYATI super admin at `/ayati-admin`.

## Quality Gate

```bash
npm run typecheck
npm run lint
npm test
npm run build
npm run test:e2e
```

Public, PWA, mobile, and access-boundary checks run without database writes. Canonical mutation scenarios run only when an isolated migrated demo project is configured:

```bash
AYATI_E2E_PILOT=true npm run test:e2e
```

## Manual Pilot Flow

1. Submit a fictional enquiry from `/pre-visit` and keep its reference.
2. Sign in as the demo clinic coordinator at `/login`, open `/clinic-admin`, start review, and offer a slot.
3. Track with the fictional phone and reference at `/patient/track`, then confirm the appointment.
4. Watch the clinic queue move the same record to Booked without a manual status override.
5. Sign in as the demo caregiver and confirm only actions granted by the linked consent.
6. Use `/ayati-admin` to inspect journey events, trigger a deterministic test event, or reset demo data.

## Current Boundaries

- No real patient data should be used in this pilot.
- No payer, referral, WhatsApp, clinic scheduling, document upload, or EMR integration is assumed.
- Clinic discovery profiles still need a dedicated Supabase read migration before removing all catalogue fixtures.
- PWA offline mode caches only shell assets; it does not cache patient journey data.
- This foundation is for usability testing, not a claim of production readiness or UAE regulatory approval.
