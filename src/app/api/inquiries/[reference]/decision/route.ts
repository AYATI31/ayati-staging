import { NextResponse } from "next/server";
import { requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import { getOperationalContinuityDecision } from "@/lib/continuity-decision-engine";

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getOperationalContinuityDecision(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity decision is not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read operational continuity decision", error);
    return safeApiError(error, "Unable to read operational continuity decision.");
  }
}

export async function POST(_request: Request, context: { params: Promise<{ reference: string }> }) {
  return GET(_request, context);
}
