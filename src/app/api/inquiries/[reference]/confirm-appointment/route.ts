import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { accessDeniedResponse } from "@/lib/auth/principal";
import { authorizeJourneyTransition } from "@/lib/journey-engine/access";
import { transitionJourney } from "@/lib/journey-engine/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "appointment_confirm", 10, 60);
    const { reference } = await params;

    if (!reference) {
      return NextResponse.json({ error: "Missing inquiry reference." }, { status: 400 });
    }

    const actor = await authorizeJourneyTransition(request, reference, "APPOINTMENT_CONFIRMED");
    const supabase = createSupabaseAdminClient();
    const { data: journey, error: journeyError } = await supabase
      .from("journeys")
      .select("id")
      .eq("public_reference", reference)
      .maybeSingle();
    if (journeyError) throw journeyError;
    if (!journey) return NextResponse.json({ error: "Journey was not found." }, { status: 404 });

    const { data: appointment, error: appointmentError } = await supabase
      .from("appointments")
      .select("id")
      .eq("journey_id", journey.id)
      .eq("status", "offered")
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    if (appointmentError) throw appointmentError;
    if (!appointment) return NextResponse.json({ error: "No appointment offer is waiting for confirmation." }, { status: 409 });

    const transition = await transitionJourney({
      ...actor,
      eventType: "APPOINTMENT_CONFIRMED",
      idempotencyKey: `appointment-confirm:${appointment.id}`,
      metadata: {},
      reference
    });

    return NextResponse.json({ confirmed: true, persisted: true, transition }, { status: 200 });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to confirm appointment", error);
    return safeApiError(error);
  }
}
