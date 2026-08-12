import { NextRequest, NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { assertStaffCanAccessInquiry, requireStaffPrincipal } from "@/lib/auth/principal";
import {
  createPatientAccessCookieValue,
  getPatientAccessCookieOptions,
  PATIENT_ACCESS_COOKIE
} from "@/lib/patient-access";
import { inquiryCreationSchema } from "@/lib/journey-engine/schemas";
import { createCanonicalInquiry } from "@/lib/journey-engine/server";
import { getSupabaseInquirySnapshot } from "@/lib/supabase/inquiries";

export async function GET(request: Request) {
  try {
    const principal = await requireStaffPrincipal();
    const { searchParams } = new URL(request.url);
    const clinicSlug = searchParams.get("clinicSlug") ?? undefined;
    const reference = searchParams.get("reference") ?? undefined;
    if (reference) await assertStaffCanAccessInquiry(reference);

    const result = await getSupabaseInquirySnapshot({ clinicSlug, reference });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Supabase is not connected." }, { status: 503 });
    }

    if (
      principal.role !== "ayati_admin" &&
      (!result.activeClinicId || !principal.clinicIds.includes(result.activeClinicId))
    ) {
      return NextResponse.json({ error: "This clinic is not assigned to your account." }, { status: 403 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read inquiries", error);
    return safeApiError(error, "Unable to read inquiries.");
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "inquiry_create", 10, 300);
    const parsed = inquiryCreationSchema.safeParse(await request.json());

    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid inquiry payload." }, { status: 400 });
    }

    const idempotencyKey = request.headers.get("idempotency-key")?.trim() || `inquiry:${randomUUID()}`;
    const created = await createCanonicalInquiry(parsed.data, idempotencyKey);

    const response = NextResponse.json({ ...created, persisted: true }, { status: created.idempotent ? 200 : 201 });
    const cookieValue = createPatientAccessCookieValue(request.cookies.get(PATIENT_ACCESS_COOKIE)?.value, created.reference);

    if (cookieValue) {
      response.cookies.set(PATIENT_ACCESS_COOKIE, cookieValue, getPatientAccessCookieOptions());
    }

    return response;
  } catch (error) {
    console.error("Unable to persist inquiry", error);
    return safeApiError(error, "Unable to send this request. Try again.");
  }
}
