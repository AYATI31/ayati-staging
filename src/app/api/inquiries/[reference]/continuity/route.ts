import { NextResponse } from "next/server";
import { requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import { getSupabaseContinuitySnapshot } from "@/lib/supabase/continuity";

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuitySnapshot(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Continuity intelligence is not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read continuity snapshot", error);
    return safeApiError(error, "Unable to read continuity snapshot.");
  }
}
