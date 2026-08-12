import { NextRequest, NextResponse } from "next/server";
import { requireRateLimit, safeApiError } from "@/lib/api-security";
import { hasPatientInquiryAccess, PATIENT_ACCESS_COOKIE } from "@/lib/patient-access";
import { inferPatientJourneyLocale } from "@/lib/patient-journey/formatPatientJourney";
import { getPatientInquiryJourney } from "@/lib/supabase/patient-journey";

export async function GET(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  try {
    await requireRateLimit(request, "patient_journey_read", 60, 60);
    const { reference } = await params;

    if (!reference) {
      return NextResponse.json({ error: "Missing inquiry reference." }, { status: 400 });
    }

    if (!hasPatientInquiryAccess(request.cookies.get(PATIENT_ACCESS_COOKIE)?.value, reference)) {
      return NextResponse.json({ error: "Verify your phone number and inquiry reference before viewing status." }, { status: 401 });
    }

    const locale = inferPatientJourneyLocale(request.nextUrl.searchParams.get("locale") ?? request.nextUrl.searchParams.get("lang"));
    const result = await getPatientInquiryJourney(reference, { locale });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Inquiry status is not available." }, { status: 404 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read patient inquiry journey", error);
    return safeApiError(error, "Unable to read patient inquiry journey.");
  }
}
