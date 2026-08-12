import { NextResponse } from "next/server";
import { assertSameOrigin, safeApiError } from "@/lib/api-security";
import { assertStaffCanAccessCareAction } from "@/lib/auth/principal";
import {
  careActionInterventionOutcomes,
  careActionInterventionTypes,
  isCareActionInterventionOutcome,
  isCareActionInterventionType
} from "@/lib/care-actions/state";
import { createCareActionIntervention } from "@/lib/supabase/care-actions";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const { id } = await params;
    const body = asRecord(await request.json());
    const interventionType = body.interventionType;
    const outcome = body.outcome;

    if (!id || !isCareActionInterventionType(interventionType)) {
      return NextResponse.json(
        { acceptedInterventionTypes: careActionInterventionTypes, error: "Care action id and valid intervention type are required." },
        { status: 400 }
      );
    }
    await assertStaffCanAccessCareAction(id);

    if (outcome !== undefined && !isCareActionInterventionOutcome(outcome)) {
      return NextResponse.json({ acceptedOutcomes: careActionInterventionOutcomes, error: "Invalid intervention outcome." }, { status: 400 });
    }

    const result = await createCareActionIntervention(id, {
      interventionType,
      notes: typeof body.notes === "string" ? body.notes : undefined,
      outcome
    });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Intervention was not logged." }, { status: 409 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Unable to log care action intervention", error);
    return safeApiError(error);
  }
}
