import "server-only";

import type { NextRequest } from "next/server";
import {
  AccessDeniedError,
  assertCaregiverCanAccessJourney,
  assertStaffCanAccessInquiry,
  getPrincipal
} from "@/lib/auth/principal";
import { hasPatientInquiryAccess, PATIENT_ACCESS_COOKIE } from "@/lib/patient-access";
import type { JourneyActorType, JourneyEventType } from "@/lib/journey-engine/types";

const patientEvents = new Set<JourneyEventType>(["APPOINTMENT_CONFIRMED", "INFORMATION_PROVIDED"]);
const clinicEvents = new Set<JourneyEventType>([
  "CLINIC_REVIEW_STARTED",
  "INFORMATION_REQUESTED",
  "APPOINTMENT_OFFERED",
  "ALTERNATE_APPOINTMENT_OFFERED",
  "REMINDER_SENT",
  "CARE_COMPLETED"
]);

export async function authorizeJourneyTransition(
  request: NextRequest,
  reference: string,
  eventType: JourneyEventType
): Promise<{ actorId?: string; actorType: JourneyActorType }> {
  if (
    patientEvents.has(eventType) &&
    hasPatientInquiryAccess(request.cookies.get(PATIENT_ACCESS_COOKIE)?.value, reference)
  ) {
    return { actorType: "patient" };
  }

  const principal = await getPrincipal();
  if (!principal) throw new AccessDeniedError("Sign in or track this journey before continuing.", 401);

  if (principal.role === "ayati_admin") {
    return { actorId: principal.userId, actorType: "ayati_admin" };
  }

  if (principal.role === "clinic_staff" && clinicEvents.has(eventType)) {
    await assertStaffCanAccessInquiry(reference);
    return { actorId: principal.userId, actorType: "clinic_staff" };
  }

  if (principal.role === "caregiver" && patientEvents.has(eventType)) {
    await assertCaregiverCanAccessJourney(reference, eventType === "APPOINTMENT_CONFIRMED" ? "confirm" : "coordinate");
    return { actorId: principal.userId, actorType: "caregiver" };
  }

  throw new AccessDeniedError("This action is not permitted.");
}
