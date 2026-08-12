import { NextResponse } from "next/server";
import { requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import { getCanonicalInquiryTimeline } from "@/lib/inquiry-timeline";

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getCanonicalInquiryTimeline(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Inquiry timeline is not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read inquiry timeline", error);
    return safeApiError(error, "Unable to read inquiry timeline.");
  }
}
