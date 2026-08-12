import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { accessDeniedResponse } from "@/lib/auth/principal";
import { authorizeJourneyTransition } from "@/lib/journey-engine/access";
import { transitionJourney } from "@/lib/journey-engine/server";
import type { JourneyEventType, JourneyTransitionMetadata } from "@/lib/journey-engine/types";
import { hasPatientInquiryAccess, PATIENT_ACCESS_COOKIE } from "@/lib/patient-access";
import { getSupabaseInquiryByReference } from "@/lib/supabase/inquiries";
import { isInquiryStatus } from "@/lib/inquiry-status";

export async function GET(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  try {
    await requireRateLimit(request, "patient_status_read", 60, 60);
    const { reference } = await params;

    if (!reference) {
      return NextResponse.json({ error: "Missing inquiry reference." }, { status: 400 });
    }

    if (!hasPatientInquiryAccess(request.cookies.get(PATIENT_ACCESS_COOKIE)?.value, reference)) {
      return NextResponse.json({ error: "Verify your phone number and inquiry reference before viewing status." }, { status: 401 });
    }

    const result = await getSupabaseInquiryByReference(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Supabase is not connected." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read inquiry status", error);
    return NextResponse.json({ error: "Unable to read inquiry status." }, { status: 500 });
  }
}

function transitionFromLegacyStatus(status: string, statusNote?: string): {
  eventType: JourneyEventType;
  metadata: JourneyTransitionMetadata;
} | null {
  const note = statusNote?.trim().toLowerCase() ?? "";

  if (note.includes("reminder")) return { eventType: "REMINDER_SENT", metadata: {} };
  if (note.includes("appointment option") || note.includes("slot") || note.includes("reschedule")) {
    return {
      eventType: note.includes("new") || note.includes("reschedule") ? "ALTERNATE_APPOINTMENT_OFFERED" : "APPOINTMENT_OFFERED",
      metadata: {}
    };
  }
  if (status === "Needs more info") {
    const insurance = note.includes("insurance");
    return {
      eventType: "INFORMATION_REQUESTED",
      metadata: {
        patientCopy: insurance ? "The clinic needs your insurance details to continue." : "The clinic needs more information to continue.",
        requirementLabel: insurance ? "Insurance details" : "Requested information",
        requirementSource: "clinic_coordinator",
        requirementType: insurance ? "insurance" : "other"
      }
    };
  }
  if (status === "Contacted") return { eventType: "CLINIC_REVIEW_STARTED", metadata: {} };
  if (status === "Booked") return { eventType: "APPOINTMENT_CONFIRMED", metadata: {} };
  if (status === "Closed") return { eventType: "CARE_COMPLETED", metadata: {} };
  return null;
}

export async function PATCH(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "legacy_status_transition", 60, 60);
    const { reference } = await params;
    const body = await request.json();

    if (!reference || !isInquiryStatus(body?.status)) {
      return NextResponse.json({ error: "Invalid status update payload." }, { status: 400 });
    }

    const mapped = transitionFromLegacyStatus(body.status, typeof body.statusNote === "string" ? body.statusNote : undefined);
    if (!mapped) {
      return NextResponse.json({ error: "Use a supported journey action instead of a raw status override." }, { status: 400 });
    }

    const actor = await authorizeJourneyTransition(request, reference, mapped.eventType);
    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || `legacy:${randomUUID()}`;
    await transitionJourney({ ...actor, ...mapped, idempotencyKey, reference });
    const result = await getSupabaseInquiryByReference(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Supabase is not connected." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to update inquiry status", error);
    return safeApiError(error);
  }
}
