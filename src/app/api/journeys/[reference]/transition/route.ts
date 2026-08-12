import { NextRequest, NextResponse } from "next/server";
import { assertSameOrigin, requireRateLimit, safeApiError } from "@/lib/api-security";
import { accessDeniedResponse } from "@/lib/auth/principal";
import { authorizeJourneyTransition } from "@/lib/journey-engine/access";
import { journeyTransitionSchema } from "@/lib/journey-engine/schemas";
import { transitionJourney } from "@/lib/journey-engine/server";

export async function POST(request: NextRequest, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    await requireRateLimit(request, "journey_transition", 30, 60);

    const { reference } = await params;
    const parsed = journeyTransitionSchema.safeParse(await request.json());
    if (!reference || !parsed.success) {
      return NextResponse.json({ error: "Check the requested action and try again." }, { status: 400 });
    }

    const actor = await authorizeJourneyTransition(request, reference, parsed.data.eventType);
    const result = await transitionJourney({
      ...actor,
      eventType: parsed.data.eventType,
      idempotencyKey: parsed.data.idempotencyKey,
      metadata: parsed.data.metadata,
      reference
    });

    return NextResponse.json({ persisted: true, transition: result });
  } catch (error) {
    const denied = accessDeniedResponse(error);
    if (denied) return denied;
    console.error("Journey transition failed", error);
    return safeApiError(error);
  }
}
