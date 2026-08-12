# Care Action Security

## Product boundary

Care Actions store operational continuity context only. They must not store diagnosis, treatment notes, prescriptions, lab reports, raw Emirates ID, or raw insurance-card numbers.

## Server-only writes

All Care Action writes use route handlers:

- `POST /api/care-actions`
- `POST /api/care-actions/[id]/transition`
- `POST /api/care-actions/[id]/interventions`
- `POST /api/patient/care-actions/[id]/confirm-completed`

These route handlers call the server Supabase admin client. `SUPABASE_SECRET_KEY` and the legacy `SUPABASE_SERVICE_ROLE_KEY` fallback are never imported into client components.

## Patient access

Patient Care Action completion requires:

- signed httpOnly patient access cookie
- matching inquiry reference
- Care Action linked to that inquiry
- Care Action responsible party is patient

The cookie is issued only after phone plus inquiry reference validation.

## RLS

The migration enables RLS on all new tenant-sensitive tables:

- `care_action_pilot_organizations`
- `care_actions`
- `care_action_events`
- `care_action_interventions`
- `care_action_outcomes`

Read policies cover:

- AYATI admins
- clinic members/admins for their clinic
- patients for their own Care Actions
- caregivers for explicitly linked dependants

Authenticated writes are revoked. Writes are service-role-only for this pilot.

## Known security limitations

- Clinic, caregiver, and AYATI super-admin routes require Supabase Auth and server-side role checks.
- Caregiver reads and confirmations require both an active consent record and an explicit permission-bearing link.
- Provider communications are logged as interventions only; no WhatsApp/SMS/email provider credentials are configured.
- The reviewed migrations still need to be applied and re-verified in an isolated staging project.
