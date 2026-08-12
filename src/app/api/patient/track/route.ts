import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import {
  createPatientAccessCookieValue,
  getPatientAccessCookieOptions,
  PATIENT_ACCESS_COOKIE
} from "@/lib/patient-access";
import { validatePatientInquiryAccess } from "@/lib/supabase/patient-journey";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "patient_track", 10, 300);
    const body = asRecord(await request.json());
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";
    const phone = typeof body.phone === "string" ? body.phone.trim() : "";

    if (!reference || !phone) {
      return NextResponse.json({ error: "Inquiry reference and phone number are required." }, { status: 400 });
    }

    const result = await validatePatientInquiryAccess({ phone, reference });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Supabase is not connected." }, { status: 503 });
    }

    if (!result.verified) {
      return NextResponse.json({ error: result.reason ?? "Inquiry reference or phone number did not match." }, { status: 404 });
    }

    const response = NextResponse.json(
      {
        redirectTo: `/patient/inquiry/${encodeURIComponent(reference)}`,
        verified: true
      },
      { status: 200 }
    );
    const cookieValue = createPatientAccessCookieValue(request.cookies.get(PATIENT_ACCESS_COOKIE)?.value, reference);

    if (cookieValue) {
      response.cookies.set(PATIENT_ACCESS_COOKIE, cookieValue, getPatientAccessCookieOptions());
    }

    return response;
  } catch (error) {
    console.error("Unable to validate patient inquiry tracking", error);
    return safeApiError(error, "Unable to validate inquiry tracking.");
  }
}
