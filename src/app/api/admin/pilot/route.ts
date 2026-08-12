import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { accessDeniedResponse, requireAyatiAdminPrincipal } from "@/lib/auth/principal";
import { createCanonicalInquiry, transitionJourney } from "@/lib/journey-engine/server";
import { pilotFacilityFixture, pilotPatientFixtures } from "@/lib/pilot/fixtures";
import { getAdminPilotSnapshot } from "@/lib/supabase/admin-pilot";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";

const demoPermissionScope: Json = {
  confirm: true,
  coordinate: true,
  full_coordination: false,
  upload: true,
  view: true
};

const actionSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("create_demo_journey"), personaIndex: z.number().int().min(0).max(pilotPatientFixtures.length - 1).default(0) }),
  z.object({ action: z.literal("reset_demo") }),
  z.object({ action: z.literal("start_review"), reference: z.string().trim().min(6).max(64) }),
  z.object({ action: z.literal("offer_appointment"), reference: z.string().trim().min(6).max(64), startsAt: z.string().datetime({ offset: true }) }),
  z.object({ action: z.literal("request_information"), reference: z.string().trim().min(6).max(64), requirementLabel: z.string().trim().min(2).max(120), requirementType: z.enum(["insurance", "identity", "referral", "report", "availability", "other"]) }),
  z.object({ action: z.literal("complete_care"), reference: z.string().trim().min(6).max(64) })
]);

export async function GET() {
  try {
    return NextResponse.json({ snapshot: await getAdminPilotSnapshot() });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to read pilot controls", error);
    return safeApiError(error, "Unable to load pilot controls.");
  }
}

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "admin_pilot", 40, 60);
    const principal = await requireAyatiAdminPrincipal();
    const parsed = actionSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ error: "Check the requested pilot action." }, { status: 400 });
    const supabase = createSupabaseAdminClient();

    if (parsed.data.action === "reset_demo") {
      const { data, error } = await supabase.rpc("reset_ayati_demo_environment");
      if (error) throw error;
      return NextResponse.json({ persisted: true, reset: data });
    }

    if (parsed.data.action === "create_demo_journey") {
      const { data: clinic, error: clinicError } = await supabase.from("clinics").upsert({
        ...pilotFacilityFixture,
        accessibility_notes: [],
        claims_to_verify: [],
        helps_with: ["Pilot appointment coordination"],
        missing_information: [],
        preparation_notes: [],
        profile_controlled: true,
        suitable_for: ["AYATI usability testing"]
      }, { onConflict: "slug" }).select("id").single();
      if (clinicError || !clinic) throw clinicError ?? new Error("Unable to prepare the demo clinic.");

      const { data: authUsers, error: authUsersError } = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
      if (authUsersError) throw authUsersError;
      const clinicUser = authUsers.users.find((user) => user.email === "clinic.demo@ayati.invalid");
      const caregiverUser = authUsers.users.find((user) => user.email === "caregiver.demo@ayati.invalid");

      if (clinicUser) {
        const [{ error: membershipError }, { error: clinicAdminError }] = await Promise.all([
          supabase.from("clinic_memberships").upsert({
            clinic_id: clinic.id,
            role: "clinic_admin",
            user_id: clinicUser.id
          }, { onConflict: "clinic_id,user_id" }),
          supabase.from("admin_users").upsert({
            auth_user_id: clinicUser.id,
            clinic_id: clinic.id,
            email: clinicUser.email ?? "clinic.demo@ayati.invalid",
            name: "Demo Clinic Coordinator",
            role: "clinic_admin"
          }, { onConflict: "auth_user_id" })
        ]);
        if (membershipError || clinicAdminError) throw membershipError ?? clinicAdminError;
      }

      const fixture = pilotPatientFixtures[parsed.data.personaIndex];
      const created = await createCanonicalInquiry({
        clinicSlug: pilotFacilityFixture.slug,
        concern: fixture.concern,
        contact: fixture.contact,
        hasReports: false,
        name: fixture.name,
        preferredLanguage: fixture.preferredLanguage,
        summary: "Fictional non-clinical appointment enquiry for AYATI usability testing.",
        urgency: "Routine"
      }, `admin-demo:${randomUUID()}`);

      if (caregiverUser) {
        const { data: inquiry, error: inquiryError } = await supabase
          .from("inquiries")
          .select("patient_id")
          .eq("public_reference", created.reference)
          .single();
        if (inquiryError || !inquiry.patient_id) throw inquiryError ?? new Error("Unable to link the demo patient.");

        const { data: existingConsent, error: existingConsentError } = await supabase
          .from("caregiver_consents")
          .select("id")
          .eq("patient_id", inquiry.patient_id)
          .eq("caregiver_user_id", caregiverUser.id)
          .eq("status", "active")
          .maybeSingle();
        if (existingConsentError) throw existingConsentError;

        let consent = existingConsent;
        if (!consent) {
          const { data: createdConsent, error: createdConsentError } = await supabase.from("caregiver_consents").insert({
            caregiver_user_id: caregiverUser.id,
            decided_at: new Date().toISOString(),
            granted_by_user_id: principal.userId,
            patient_id: inquiry.patient_id,
            permission_scope: demoPermissionScope,
            relationship: "Family member",
            status: "active"
          }).select("id").single();
          if (createdConsentError) throw createdConsentError;
          consent = createdConsent;
        }
        if (!consent) throw new Error("Unable to create demo caregiver consent.");

        const { error: linkError } = await supabase.from("caregiver_links").upsert({
          caregiver_user_id: caregiverUser.id,
          consent_id: consent.id,
          dependent_patient_id: inquiry.patient_id,
          permission_scope: demoPermissionScope,
          relationship: "Family member"
        }, { onConflict: "caregiver_user_id,dependent_patient_id" });
        if (linkError) throw linkError;
      }

      return NextResponse.json({ created, persisted: true }, { status: 201 });
    }

    const eventType = parsed.data.action === "offer_appointment"
      ? "APPOINTMENT_OFFERED"
      : parsed.data.action === "request_information"
        ? "INFORMATION_REQUESTED"
        : parsed.data.action === "complete_care"
          ? "CARE_COMPLETED"
          : "CLINIC_REVIEW_STARTED";
    const metadata = parsed.data.action === "offer_appointment"
      ? { startsAt: parsed.data.startsAt, timezone: "Asia/Dubai" }
      : parsed.data.action === "request_information"
        ? {
            patientCopy: `The clinic needs ${parsed.data.requirementLabel.toLowerCase()} to continue.`,
            requirementLabel: parsed.data.requirementLabel,
            requirementSource: "ayati_pilot_admin",
            requirementType: parsed.data.requirementType,
            verificationStatus: "unverified" as const
          }
        : {};
    const transition = await transitionJourney({
      actorId: principal.userId,
      actorType: "ayati_admin",
      eventType,
      idempotencyKey: `admin:${randomUUID()}`,
      metadata,
      reference: parsed.data.reference
    });
    return NextResponse.json({ persisted: true, transition });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to perform pilot action", error);
    return safeApiError(error);
  }
}
