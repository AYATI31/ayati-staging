import { createHmac } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { assertSameOrigin, requireRateLimit } from "@/lib/api-security";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

const eventSchema = z.object({
  eventName: z.enum([
    "home_viewed", "start_here_opened", "journey_opened", "journey_expanded",
    "appointment_offer_viewed", "appointment_confirm_clicked", "appointment_confirm_success",
    "request_info_viewed", "document_action_started", "caregiver_switched", "navigation_back", "error_encountered"
  ]),
  metadata: z.record(z.enum(["durationMs", "result", "stage", "target", "screenCount"]), z.union([z.string().max(80), z.number(), z.boolean()])).optional(),
  reference: z.string().trim().regex(/^AYATI-[A-Z0-9-]{6,48}$/i).optional(),
  sessionId: z.string().uuid(),
  surface: z.enum(["patient", "caregiver", "clinic", "admin"])
});

export async function POST(request: NextRequest) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "pilot_event", 120, 60);
    const parsed = eventSchema.safeParse(await request.json());
    if (!parsed.success) return NextResponse.json({ accepted: false }, { status: 400 });

    const secret = process.env.PATIENT_ACCESS_SIGNING_SECRET || process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!secret) return NextResponse.json({ accepted: false }, { status: 503 });

    const supabase = createSupabaseAdminClient();
    let journeyId: string | null = null;
    if (parsed.data.reference) {
      const { data } = await supabase.from("journeys").select("id").eq("public_reference", parsed.data.reference).maybeSingle();
      journeyId = data?.id ?? null;
    }

    const { error } = await supabase.from("pilot_product_events").insert({
      event_name: parsed.data.eventName,
      inquiry_reference: parsed.data.reference ?? null,
      journey_id: journeyId,
      metadata: parsed.data.metadata ?? {},
      session_id_hash: createHmac("sha256", secret).update(parsed.data.sessionId).digest("hex"),
      surface: parsed.data.surface
    });
    if (error) throw error;
    return NextResponse.json({ accepted: true }, { status: 202 });
  } catch (error) {
    console.error("Unable to record pilot event", error);
    return NextResponse.json({ accepted: false }, { status: 202 });
  }
}
