import type {
  CareActionBlockerType,
  CareActionInterventionOutcome,
  CareActionInterventionType,
  CareActionResponsibleParty,
  CareActionStatus,
  CareActionType
} from "@/types";

export const careActionStatuses = [
  "draft",
  "active",
  "waiting_on_patient",
  "waiting_on_clinic",
  "waiting_on_payer",
  "waiting_on_caregiver",
  "completed",
  "cancelled",
  "unknown"
] as const satisfies readonly CareActionStatus[];

export const careActionTypes = [
  "referral",
  "document",
  "insurance",
  "authorization",
  "appointment",
  "diagnostic",
  "follow_up",
  "medication_collection",
  "administrative",
  "other"
] as const satisfies readonly CareActionType[];

export const responsibleParties = [
  "patient",
  "clinic",
  "payer",
  "caregiver",
  "external_provider",
  "unknown"
] as const satisfies readonly CareActionResponsibleParty[];

export const blockerTypes = [
  "missing_referral",
  "missing_document",
  "approval_pending",
  "patient_decision",
  "clinic_response",
  "payer_response",
  "caregiver_action",
  "scheduling",
  "cost",
  "other",
  "unknown"
] as const satisfies readonly CareActionBlockerType[];

export const careActionInterventionTypes = [
  "call",
  "whatsapp",
  "sms",
  "email",
  "in_person",
  "request_document",
  "explain_requirement",
  "other"
] as const satisfies readonly CareActionInterventionType[];

export const careActionInterventionOutcomes = [
  "no_response",
  "acknowledged",
  "completed",
  "still_pending",
  "other"
] as const satisfies readonly CareActionInterventionOutcome[];

const allowedTransitions = {
  active: ["waiting_on_patient", "waiting_on_clinic", "waiting_on_payer", "waiting_on_caregiver", "completed", "cancelled"],
  cancelled: [],
  completed: [],
  draft: ["active", "cancelled"],
  unknown: ["active", "waiting_on_patient", "waiting_on_clinic", "waiting_on_payer", "waiting_on_caregiver", "cancelled"],
  waiting_on_caregiver: ["active", "waiting_on_patient", "waiting_on_clinic", "waiting_on_payer", "completed", "cancelled"],
  waiting_on_clinic: ["active", "waiting_on_patient", "waiting_on_payer", "waiting_on_caregiver", "completed", "cancelled"],
  waiting_on_patient: ["active", "waiting_on_clinic", "waiting_on_payer", "waiting_on_caregiver", "completed", "cancelled"],
  waiting_on_payer: ["active", "waiting_on_patient", "waiting_on_clinic", "waiting_on_caregiver", "completed", "cancelled"]
} satisfies Record<CareActionStatus, CareActionStatus[]>;

export function isCareActionStatus(value: unknown): value is CareActionStatus {
  return typeof value === "string" && careActionStatuses.includes(value as CareActionStatus);
}

export function isCareActionType(value: unknown): value is CareActionType {
  return typeof value === "string" && careActionTypes.includes(value as CareActionType);
}

export function isResponsibleParty(value: unknown): value is CareActionResponsibleParty {
  return typeof value === "string" && responsibleParties.includes(value as CareActionResponsibleParty);
}

export function isBlockerType(value: unknown): value is CareActionBlockerType {
  return typeof value === "string" && blockerTypes.includes(value as CareActionBlockerType);
}

export function isCareActionInterventionType(value: unknown): value is CareActionInterventionType {
  return typeof value === "string" && careActionInterventionTypes.includes(value as CareActionInterventionType);
}

export function isCareActionInterventionOutcome(value: unknown): value is CareActionInterventionOutcome {
  return typeof value === "string" && careActionInterventionOutcomes.includes(value as CareActionInterventionOutcome);
}

export function canTransitionCareAction(fromStatus: CareActionStatus, toStatus: CareActionStatus) {
  if (fromStatus === toStatus) {
    return true;
  }

  return (allowedTransitions[fromStatus] as readonly CareActionStatus[]).includes(toStatus);
}

export function careActionEventForTransition(fromStatus: CareActionStatus, toStatus: CareActionStatus) {
  if (toStatus === "completed") return "action_completed";
  if (toStatus === "cancelled") return "action_cancelled";
  if (fromStatus === "draft" && toStatus === "active") return "action_activated";
  return "status_changed";
}

export function responsiblePartyForStatus(status: CareActionStatus): CareActionResponsibleParty {
  if (status === "waiting_on_patient") return "patient";
  if (status === "waiting_on_clinic") return "clinic";
  if (status === "waiting_on_payer") return "payer";
  if (status === "waiting_on_caregiver") return "caregiver";
  return "unknown";
}

export function patientCopyForCareAction(status: CareActionStatus, responsibleParty: CareActionResponsibleParty) {
  if (status === "completed") {
    return {
      nextStepReason: "This step has been verified as completed.",
      waitingOn: "Completed"
    };
  }

  if (status === "cancelled") {
    return {
      nextStepReason: "This step is no longer active.",
      waitingOn: "Closed"
    };
  }

  if (responsibleParty === "patient") {
    return {
      nextStepReason: "This is needed before the care journey can progress.",
      waitingOn: "Waiting on you"
    };
  }

  if (responsibleParty === "payer") {
    return {
      nextStepReason: "The clinic or payer is handling this step.",
      waitingOn: "Waiting on clinic / insurer"
    };
  }

  if (responsibleParty === "clinic") {
    return {
      nextStepReason: "The clinic is handling this step.",
      waitingOn: "Waiting on clinic"
    };
  }

  if (responsibleParty === "caregiver") {
    return {
      nextStepReason: "A caregiver action is needed to continue.",
      waitingOn: "Waiting on caregiver"
    };
  }

  return {
    nextStepReason: "AYATI is tracking the next operational step.",
    waitingOn: "Waiting on confirmation"
  };
}
