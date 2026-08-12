import "server-only";

import { requireCaregiverPrincipal } from "@/lib/auth/principal";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

type PermissionScope = {
  confirm: boolean;
  coordinate: boolean;
  fullCoordination: boolean;
  upload: boolean;
  view: boolean;
};

export type CaregiverJourneySummary = {
  action?: {
    id: string;
    instruction: string;
    title: string;
    type: string;
  };
  blockingReason?: string;
  clinicName: string;
  currentStage: "received" | "reviewing" | "appointment_offered" | "appointment_confirmed" | "care_completed";
  events: Array<{ createdAt: string; id: string; label: string }>;
  reference: string;
  responsibleParty: "patient" | "caregiver" | "clinic" | "insurer" | "none";
  updatedAt: string;
};

export type CaregiverDependentSummary = {
  city?: string;
  consentStatus: "pending" | "active" | "declined" | "revoked" | "expired";
  id: string;
  journey?: CaregiverJourneySummary;
  language?: string;
  name: string;
  permissions: PermissionScope;
  relationship: string;
};

function permissions(value: unknown): PermissionScope {
  const scope = value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : {};
  return {
    confirm: scope.confirm === true || scope.full_coordination === true,
    coordinate: scope.coordinate === true || scope.full_coordination === true,
    fullCoordination: scope.full_coordination === true,
    upload: scope.upload === true || scope.full_coordination === true,
    view: scope.view === true || scope.full_coordination === true
  };
}

function eventLabel(eventType: string, patientCopy?: string | null) {
  if (patientCopy) return patientCopy;
  const labels: Record<string, string> = {
    ALTERNATE_APPOINTMENT_OFFERED: "A new appointment was offered.",
    APPOINTMENT_CONFIRMED: "The appointment was confirmed.",
    APPOINTMENT_OFFERED: "An appointment was offered.",
    CARE_COMPLETED: "This care step was completed.",
    CLINIC_REVIEW_STARTED: "The clinic started reviewing the request.",
    INFORMATION_PROVIDED: "The requested information was received.",
    INFORMATION_REQUESTED: "The clinic requested more information.",
    INQUIRY_CREATED: "The request was received.",
    REMINDER_SENT: "The clinic sent a reminder."
  };
  return labels[eventType] ?? "The journey moved forward.";
}

export async function getCaregiverDependents(): Promise<CaregiverDependentSummary[]> {
  const principal = await requireCaregiverPrincipal();
  if (principal.role === "ayati_admin") return [];

  const supabase = createSupabaseAdminClient();
  const { data: links, error: linksError } = await supabase
    .from("caregiver_links")
    .select("id, dependent_patient_id, consent_id, relationship, permission_scope")
    .eq("caregiver_user_id", principal.userId)
    .order("created_at");
  if (linksError) throw linksError;
  if (!links?.length) return [];

  const patientIds = links.map((link) => link.dependent_patient_id);
  const consentIds = links.flatMap((link) => link.consent_id ? [link.consent_id] : []);
  const [{ data: patients, error: patientError }, { data: consents, error: consentError }, { data: journeys, error: journeyError }] = await Promise.all([
    supabase.from("patients").select("id, full_name, city, preferred_language_code").in("id", patientIds),
    consentIds.length
      ? supabase.from("caregiver_consents").select("id, status, permission_scope").in("id", consentIds)
      : Promise.resolve({ data: [], error: null }),
    supabase.from("journeys").select("*").in("patient_id", patientIds).order("updated_at", { ascending: false })
  ]);
  if (patientError) throw patientError;
  if (consentError) throw consentError;
  if (journeyError) throw journeyError;

  const latestJourneyByPatient = new Map<string, NonNullable<typeof journeys>[number]>();
  for (const journey of journeys ?? []) {
    if (!latestJourneyByPatient.has(journey.patient_id)) latestJourneyByPatient.set(journey.patient_id, journey);
  }
  const journeyRows = [...latestJourneyByPatient.values()];
  const journeyIds = journeyRows.map((journey) => journey.id);
  const actionIds = journeyRows.flatMap((journey) => journey.current_action_id ? [journey.current_action_id] : []);
  const clinicIds = journeyRows.flatMap((journey) => journey.clinic_id ? [journey.clinic_id] : []);
  const [{ data: actions }, { data: clinics }, { data: events }] = await Promise.all([
    actionIds.length ? supabase.from("care_actions").select("id, title, patient_instruction, action_type").in("id", actionIds) : Promise.resolve({ data: [] }),
    clinicIds.length ? supabase.from("clinics").select("id, name").in("id", clinicIds) : Promise.resolve({ data: [] }),
    journeyIds.length
      ? supabase.from("journey_events").select("id, journey_id, event_type, patient_copy_en, created_at").in("journey_id", journeyIds).eq("patient_visible", true).order("created_at", { ascending: false })
      : Promise.resolve({ data: [] })
  ]);

  const patientById = new Map((patients ?? []).map((patient) => [patient.id, patient]));
  const consentById = new Map((consents ?? []).map((consent) => [consent.id, consent]));
  const actionById = new Map((actions ?? []).map((action) => [action.id, action]));
  const clinicById = new Map((clinics ?? []).map((clinic) => [clinic.id, clinic]));

  return links.flatMap((link) => {
    const patient = patientById.get(link.dependent_patient_id);
    if (!patient) return [];
    const consent = link.consent_id ? consentById.get(link.consent_id) : undefined;
    const linkPermissions = permissions(link.permission_scope);
    const consentPermissions = permissions(consent?.permission_scope);
    const effectivePermissions = Object.fromEntries(
      Object.keys(linkPermissions).map((key) => [key, linkPermissions[key as keyof PermissionScope] && consentPermissions[key as keyof PermissionScope]])
    ) as PermissionScope;
    const active = consent?.status === "active";
    const journey = active && effectivePermissions.view ? latestJourneyByPatient.get(patient.id) : undefined;
    const action = journey?.current_action_id ? actionById.get(journey.current_action_id) : undefined;

    return [{
      city: patient.city ?? undefined,
      consentStatus: consent?.status ?? "pending",
      id: patient.id,
      journey: journey ? {
        action: action ? { id: action.id, instruction: action.patient_instruction, title: action.title, type: action.action_type } : undefined,
        blockingReason: journey.blocking_reason ?? undefined,
        clinicName: journey.clinic_id ? clinicById.get(journey.clinic_id)?.name ?? "Clinic" : "Clinic not selected",
        currentStage: journey.current_stage,
        events: (events ?? [])
          .filter((event) => event.journey_id === journey.id)
          .slice(0, 8)
          .map((event) => ({ createdAt: event.created_at, id: event.id, label: eventLabel(event.event_type, event.patient_copy_en) })),
        reference: journey.public_reference ?? "",
        responsibleParty: journey.responsible_party,
        updatedAt: journey.updated_at
      } : undefined,
      language: patient.preferred_language_code ?? undefined,
      name: patient.full_name,
      permissions: effectivePermissions,
      relationship: link.relationship
    }];
  });
}
