import { NextResponse } from "next/server";
import { assertSameOrigin, safeApiError } from "@/lib/api-security";
import { assertStaffCanAccessCareAction } from "@/lib/auth/principal";
import {
  blockerTypes,
  careActionStatuses,
  isBlockerType,
  isCareActionStatus,
  isResponsibleParty,
  responsibleParties
} from "@/lib/care-actions/state";
import { transitionCareAction } from "@/lib/supabase/care-actions";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function readMetadata(value: unknown) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    return undefined;
  }

  return Object.fromEntries(
    Object.entries(value as Record<string, unknown>).filter(([, entry]) => (
      entry === null || typeof entry === "string" || typeof entry === "number" || typeof entry === "boolean"
    ))
  ) as Record<string, string | number | boolean | null>;
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    assertSameOrigin(request);
    const { id } = await params;
    const body = asRecord(await request.json());
    const status = body.status;
    const responsibleParty = body.responsibleParty;
    const blockerType = body.blockerType;

    if (!id || !isCareActionStatus(status)) {
      return NextResponse.json({ acceptedStatuses: careActionStatuses, error: "Care action id and valid status are required." }, { status: 400 });
    }
    await assertStaffCanAccessCareAction(id);

    if (responsibleParty !== undefined && !isResponsibleParty(responsibleParty)) {
      return NextResponse.json({ acceptedResponsibleParties: responsibleParties, error: "Invalid responsible party." }, { status: 400 });
    }

    if (blockerType !== undefined && blockerType !== null && !isBlockerType(blockerType)) {
      return NextResponse.json({ acceptedBlockerTypes: blockerTypes, error: "Invalid blocker type." }, { status: 400 });
    }

    const result = await transitionCareAction(id, {
      actorType: "clinic_staff",
      blockerType: blockerType === undefined ? undefined : blockerType,
      metadata: readMetadata(body.metadata),
      responsibleParty,
      status
    });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Care Action was not updated." }, { status: 409 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to transition care action", error);
    return safeApiError(error);
  }
}
