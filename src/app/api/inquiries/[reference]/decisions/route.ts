import { NextResponse } from "next/server";
import { assertSameOrigin, requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import {
  getSupabaseContinuityDecisions,
  recalculateSupabaseContinuityDecisions
} from "@/lib/supabase/decisions";

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuityDecisions(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity decisions are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read continuity decisions", error);
    return safeApiError(error, "Unable to read continuity decisions.");
  }
}

export async function POST(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(_request);
    const reference = await requireStaffInquiryReference(params);

    const result = await recalculateSupabaseContinuityDecisions(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity decisions are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to recalculate continuity decisions", error);
    return safeApiError(error, "Unable to recalculate continuity decisions.");
  }
}
