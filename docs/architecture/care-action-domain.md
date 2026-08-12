# Care Action Domain

## Domain model

Care Action is the core AYATI pilot object. It converts a known healthcare requirement into an owned operational action.

Flow:

```text
source event
-> expected action
-> owner
-> blocker
-> intervention
-> response
-> verified outcome
```

## Tables

- `care_action_pilot_organizations`: feature flag per clinic organization.
- `care_actions`: current known action and owner.
- `care_action_events`: immutable status and ownership history.
- `care_action_interventions`: staff attempts to move the action forward.
- `care_action_outcomes`: verified result and execution metrics.

## Status model

Allowed states:

- draft
- active
- waiting_on_patient
- waiting_on_clinic
- waiting_on_payer
- waiting_on_caregiver
- completed
- cancelled
- unknown

Completed and cancelled are terminal in the application transition layer.

## Application layer

- `src/lib/care-actions/state.ts` owns statuses, validation, copy, and transitions.
- `src/lib/supabase/care-actions.ts` owns persistence and event creation.
- Browser components call Next.js route handlers only.
- Service-role access remains server-side.

## Adapters

Implemented:

- Manual adapter.

Unavailable by design:

- CSV import, MeDAS, Axora, NABIDH, Malaffi, Riayati.

No fake external network calls are included.
