import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { accessDeniedResponse } from "@/lib/auth/principal";
import { authorizeJourneyTransition } from "@/lib/journey-engine/access";
import { transitionJourney } from "@/lib/journey-engine/server";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "care_action_confirm", 20, 60);
    const { id } = await params;
    const body = asRecord(await request.json());
    const reference = typeof body.reference === "string" ? body.reference.trim() : "";

    if (!id || !reference) {
      return NextResponse.json({ error: "Care action id and inquiry reference are required." }, { status: 400 });
    }

    const supabase = createSupabaseAdminClient();
    const { data: action, error: actionError } = await supabase
      .from("care_actions")
      .select("action_type, inquiry_id")
      .eq("id", id)
      .maybeSingle();
    if (actionError) throw actionError;
    if (!action) return NextResponse.json({ error: "This next action was not found." }, { status: 404 });

    const eventType = action.action_type === "appointment" ? "APPOINTMENT_CONFIRMED" : "INFORMATION_PROVIDED";
    const actor = await authorizeJourneyTransition(request, reference, eventType);
    const transition = await transitionJourney({
      ...actor,
      eventType,
      idempotencyKey: `care-action-complete:${id}`,
      metadata: {},
      reference
    });

    return NextResponse.json({ persisted: true, transition }, { status: 200 });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Unable to confirm patient care action", error);
    return safeApiError(error);
  }
}
