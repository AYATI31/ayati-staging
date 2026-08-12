export const journeyStages = [
  "received",
  "reviewing",
  "appointment_offered",
  "appointment_confirmed",
  "care_completed"
] as const;

export type CanonicalJourneyStage = (typeof journeyStages)[number];

export const journeyEventTypes = [
  "CLINIC_REVIEW_STARTED",
  "INFORMATION_REQUESTED",
  "INFORMATION_PROVIDED",
  "APPOINTMENT_OFFERED",
  "ALTERNATE_APPOINTMENT_OFFERED",
  "APPOINTMENT_CONFIRMED",
  "REMINDER_SENT",
  "CARE_COMPLETED"
] as const;

export type JourneyEventType = (typeof journeyEventTypes)[number];
export type JourneyActorType = "patient" | "caregiver" | "clinic_staff" | "ayati_admin" | "system";
export type JourneyResponsibleParty = "patient" | "caregiver" | "clinic" | "insurer" | "none";
export type JourneyActionStatus = "pending" | "blocked" | "ready" | "completed" | "cancelled";

export type JourneyTransitionMetadata = {
  startsAt?: string;
  timezone?: string;
  dueAt?: string;
  patientCopy?: string;
  patientCopyAr?: string;
  responsibleParty?: "patient" | "caregiver";
  requirementId?: string;
  requirementType?: "insurance" | "identity" | "referral" | "report" | "availability" | "approval" | "other";
  requirementLabel?: string;
  requirementSource?: string;
  verificationStatus?: "unverified" | "facility_confirmed" | "payer_confirmed" | "system_confirmed";
};

export type JourneyTransitionResult = {
  reference: string;
  journeyId: string;
  previousStage: CanonicalJourneyStage;
  stage: CanonicalJourneyStage;
  responsibleParty: JourneyResponsibleParty;
  blockingReason?: string;
  actionStatus: JourneyActionStatus;
  currentActionId?: string;
  appointmentId?: string;
  requirementId?: string;
  idempotent: boolean;
};

export type JourneyPriorityInput = {
  stage: CanonicalJourneyStage;
  responsibleParty: JourneyResponsibleParty;
  blockingReason?: string | null;
  updatedAt: string;
  urgency?: "routine" | "soon" | "urgent" | null;
};

export type JourneyPriority = {
  level: "routine" | "attention" | "high";
  reason: string;
  waitingHours: number;
};
