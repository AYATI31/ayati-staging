import { NextResponse } from "next/server";
import { assertSameOrigin, requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import {
  createContinuitySignal,
  getSupabaseContinuitySnapshot,
  isContinuitySignalSeverity,
  isContinuitySignalType
} from "@/lib/supabase/continuity";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuitySnapshot(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity signals are not available." }, { status: 503 });
    }

    return NextResponse.json({ persisted: true, signals: result.signals }, { status: 200 });
  } catch (error) {
    console.error("Unable to read continuity signals", error);
    return safeApiError(error, "Unable to read continuity signals.");
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    const reference = await requireStaffInquiryReference(params);
    const body = asRecord(await request.json());
    const signalType = body.signalType;
    const severity = body.severity;
    const reason = typeof body.reason === "string" ? body.reason.trim() : "";
    const recommendedNextAction = typeof body.recommendedNextAction === "string" ? body.recommendedNextAction.trim() : "";

    if (!reference || !isContinuitySignalType(signalType) || !isContinuitySignalSeverity(severity) || !reason || !recommendedNextAction) {
      return NextResponse.json({ error: "Invalid continuity signal payload." }, { status: 400 });
    }

    const result = await createContinuitySignal({
      inquiryReference: reference,
      reason,
      recommendedNextAction,
      severity,
      signalType
    });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity signals are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Unable to create continuity signal", error);
    return safeApiError(error);
  }
}
