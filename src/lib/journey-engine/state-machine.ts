import type {
  CanonicalJourneyStage,
  JourneyEventType,
  JourneyPriority,
  JourneyPriorityInput
} from "@/lib/journey-engine/types";

const allowedStagesByEvent: Record<JourneyEventType, readonly CanonicalJourneyStage[]> = {
  ALTERNATE_APPOINTMENT_OFFERED: ["received", "reviewing", "appointment_offered", "appointment_confirmed"],
  APPOINTMENT_CONFIRMED: ["appointment_offered"],
  APPOINTMENT_OFFERED: ["received", "reviewing", "appointment_offered"],
  CARE_COMPLETED: ["appointment_confirmed"],
  CLINIC_REVIEW_STARTED: ["received", "reviewing"],
  INFORMATION_PROVIDED: ["received", "reviewing", "appointment_offered", "appointment_confirmed"],
  INFORMATION_REQUESTED: ["received", "reviewing", "appointment_offered", "appointment_confirmed"],
  REMINDER_SENT: ["received", "reviewing", "appointment_offered", "appointment_confirmed"]
};

export function canTransition(stage: CanonicalJourneyStage, eventType: JourneyEventType) {
  return allowedStagesByEvent[eventType].includes(stage);
}

export function assertCanTransition(stage: CanonicalJourneyStage, eventType: JourneyEventType) {
  if (!canTransition(stage, eventType)) {
    throw new Error(`Transition ${eventType} is not allowed from ${stage}.`);
  }
}

export function nextStageForEvent(stage: CanonicalJourneyStage, eventType: JourneyEventType): CanonicalJourneyStage {
  assertCanTransition(stage, eventType);

  if (eventType === "CLINIC_REVIEW_STARTED") return "reviewing";
  if (eventType === "APPOINTMENT_OFFERED" || eventType === "ALTERNATE_APPOINTMENT_OFFERED") {
    return "appointment_offered";
  }
  if (eventType === "APPOINTMENT_CONFIRMED") return "appointment_confirmed";
  if (eventType === "CARE_COMPLETED") return "care_completed";
  return stage;
}

export function deriveJourneyPriority(input: JourneyPriorityInput, now = new Date()): JourneyPriority {
  const updatedAt = new Date(input.updatedAt);
  const waitingHours = Number.isNaN(updatedAt.getTime())
    ? 0
    : Math.max(0, Math.floor((now.getTime() - updatedAt.getTime()) / 3_600_000));

  if (input.urgency === "urgent") {
    return { level: "high", reason: "Urgent enquiry requires coordinator review", waitingHours };
  }

  if (input.responsibleParty === "clinic" && waitingHours >= 12) {
    return { level: "high", reason: `Clinic action has been waiting ${waitingHours}h`, waitingHours };
  }

  if (input.stage === "appointment_offered" && ["patient", "caregiver"].includes(input.responsibleParty) && waitingHours >= 18) {
    return { level: "high", reason: `Appointment offer has awaited a response for ${waitingHours}h`, waitingHours };
  }

  if (input.blockingReason) {
    return { level: "attention", reason: input.blockingReason, waitingHours };
  }

  if (input.responsibleParty === "patient" || input.responsibleParty === "caregiver" || input.responsibleParty === "insurer") {
    return { level: "attention", reason: `Waiting on ${input.responsibleParty}`, waitingHours };
  }

  return {
    level: "routine",
    reason: input.stage === "appointment_confirmed" ? "Appointment confirmed" : "Within expected response time",
    waitingHours
  };
}
