import { NextResponse } from "next/server";
import { assertSameOrigin, requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import {
  getSupabaseContinuitySnapshot,
  isContinuityActorType,
  isInquiryEventType,
  recordInquiryEvent
} from "@/lib/supabase/continuity";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuitySnapshot(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity events are not available." }, { status: 503 });
    }

    return NextResponse.json({ events: result.events, persisted: true }, { status: 200 });
  } catch (error) {
    console.error("Unable to read inquiry events", error);
    return safeApiError(error, "Unable to read inquiry events.");
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    const reference = await requireStaffInquiryReference(params);
    const body = asRecord(await request.json());
    const eventType = body.eventType;
    const actorType = body.actorType ?? "clinic_admin";

    if (!reference || !isInquiryEventType(eventType) || !isContinuityActorType(actorType)) {
      return NextResponse.json({ error: "Invalid inquiry event payload." }, { status: 400 });
    }

    const eventLabel = typeof body.eventLabel === "string" && body.eventLabel.trim() ? body.eventLabel.trim() : eventType.replaceAll("_", " ");
    const eventNote = typeof body.eventNote === "string" ? body.eventNote : undefined;
    const result = await recordInquiryEvent({
      actorType,
      eventLabel,
      eventNote,
      eventType,
      inquiryReference: reference
    });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity events are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Unable to create inquiry event", error);
    return safeApiError(error);
  }
}
