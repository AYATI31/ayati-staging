# Care Action Pilot Deployment

## Required environment variables

```bash
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=
NEXT_PUBLIC_SUPABASE_EXPECTED_PROJECT_REF=
SUPABASE_SECRET_KEY=
# Legacy fallback only:
SUPABASE_SERVICE_ROLE_KEY=
SUPABASE_EXPECTED_PROJECT_REF=
PATIENT_ACCESS_SIGNING_SECRET=
CARE_ACTIONS_PILOT=
NEXT_PUBLIC_SHOW_DEBUG=false
```

`SUPABASE_SECRET_KEY` (or the legacy `SUPABASE_SERVICE_ROLE_KEY` fallback) must exist only in server environments.

## Local verification

```bash
npm install
npm run typecheck
npm run lint
npm run build
```

## Database migration

Apply:

```bash
supabase migration up
```

Or apply this file through the Supabase SQL editor in staging:

```text
supabase/migrations/20260809073113_care_action_pilot.sql
```

## Demo environment

Only after migration:

```bash
AYATI_ALLOW_PILOT_BOOTSTRAP=true npm run pilot:bootstrap
AYATI_ALLOW_PILOT_BOOTSTRAP=true npm run pilot:reset
```

## Smoke tests

1. Sign in as the fictional clinic coordinator and open `/clinic-admin`.
2. Confirm Care Action pilot queue appears when enabled.
3. Create or select a Care Action.
4. Log call/reminder/request document.
5. Mark received or completed.
6. Open `/patient/track`.
7. Validate phone plus reference.
8. Open `/patient/inquiry/[reference]`.
9. Confirm the patient top card shows the current next step.
10. Confirm patient completion updates the action and creates an event/outcome.
11. Open `/ayati-admin/care-actions`.
12. Confirm analytics derive from database records.

## Rollback

Do not drop tables during an active pilot. Disable the feature flag first:

```sql
update public.care_action_pilot_organizations
set enabled = false, updated_at = now();
```

If a full rollback is needed before real patient data exists, archive or delete Care Action rows after compliance review.

## Deployment blocker

Do not deploy to pilot production until migrations, RLS, role isolation, caregiver consent, and canonical transition scenarios pass against the isolated staging project.
