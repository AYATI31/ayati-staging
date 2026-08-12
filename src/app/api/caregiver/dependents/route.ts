import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { AccessDeniedError, accessDeniedResponse, requireCaregiverPrincipal } from "@/lib/auth/principal";
import { getCaregiverDependents } from "@/lib/supabase/caregiver";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const requestSchema = z.object({
  city: z.string().trim().max(80).optional(),
  name: z.string().trim().min(2).max(120),
  phone: z.string().trim().regex(/^\+?[0-9 ()-]{8,22}$/),
  relationship: z.string().trim().min(2).max(60)
});

export async function GET() {
  try {
    return NextResponse.json({ dependents: await getCaregiverDependents() });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to read caregiver dependants", error);
    return safeApiError(error, "Unable to load family care.");
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "caregiver_dependent_request", 5, 300);
    const principal = await requireCaregiverPrincipal();
    if (principal.role !== "caregiver") throw new AccessDeniedError();
    if (process.env.NEXT_PUBLIC_AYATI_MODE === "production") {
      return NextResponse.json({ error: "Dependent linking requires verified consent." }, { status: 409 });
    }

    const parsed = requestSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Check the dependant details and try again." }, { status: 400 });

    const supabase = createSupabaseAdminClient();
    const phone = `+${parsed.data.phone.replace(/\D/g, "")}`;
    const patientResult = await supabase
      .from("patients")
      .select("id")
      .eq("phone_e164", phone)
      .maybeSingle();
    if (patientResult.error) throw patientResult.error;
    let patient = patientResult.data;

    if (!patient) {
      const created = await supabase.from("patients").insert({
        city: parsed.data.city || null,
        full_name: parsed.data.name,
        is_demo: true,
        phone_e164: phone
      }).select("id").single();
      if (created.error) throw created.error;
      patient = created.data;
    }

    const { data: consent, error: consentError } = await supabase.from("caregiver_consents").insert({
      caregiver_user_id: principal.userId,
      patient_id: patient.id,
      permission_scope: { confirm: false, coordinate: false, full_coordination: false, upload: false, view: false },
      relationship: parsed.data.relationship,
      status: "pending"
    }).select("id").single();
    if (consentError) throw consentError;

    const { error: linkError } = await supabase.from("caregiver_links").upsert({
      caregiver_user_id: principal.userId,
      consent_id: consent.id,
      dependent_patient_id: patient.id,
      permission_scope: { confirm: false, coordinate: false, full_coordination: false, upload: false, view: false },
      relationship: parsed.data.relationship
    }, { onConflict: "caregiver_user_id,dependent_patient_id" });
    if (linkError) throw linkError;

    const { error: auditError } = await supabase.from("audit_log_events").insert({
      action: "caregiver.consent_requested",
      actor_role: "caregiver",
      actor_user_id: principal.userId,
      entity_id: consent.id,
      entity_type: "caregiver_consent",
      metadata: { relationship: parsed.data.relationship },
      patient_id: patient.id,
      surface: "caregiver_app"
    });
    if (auditError) throw auditError;

    const dependent = (await getCaregiverDependents()).find((item) => item.id === patient.id);
    return NextResponse.json({ dependent, persisted: true }, { status: 201 });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to request caregiver dependant", error);
    return safeApiError(error);
  }
}
