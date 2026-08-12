import { NextResponse } from "next/server";
import { assertSameOrigin, safeApiError } from "@/lib/api-security";
import { assertStaffCanAccessClinicSlug } from "@/lib/auth/principal";
import {
  blockerTypes,
  careActionStatuses,
  careActionTypes,
  isBlockerType,
  isCareActionStatus,
  isCareActionType,
  isResponsibleParty,
  responsibleParties
} from "@/lib/care-actions/state";
import { createCareAction, getCareActionQueue } from "@/lib/supabase/care-actions";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

function readText(value: unknown) {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const clinicSlug = searchParams.get("clinicSlug")?.trim();

    if (!clinicSlug) {
      return NextResponse.json({ error: "Clinic slug is required." }, { status: 400 });
    }
    await assertStaffCanAccessClinicSlug(clinicSlug);

    const result = await getCareActionQueue({ clinicSlug });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Care Actions are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    console.error("Unable to read care action queue", error);
    return safeApiError(error, "Something did not load. Try again.");
  }
}

export async function POST(request: Request) {
  try {
    assertSameOrigin(request);
    const body = asRecord(await request.json());
    const clinicSlug = readText(body.clinicSlug);
    const patientDisplayName = readText(body.patientDisplayName);
    const title = readText(body.title);
    const patientInstruction = readText(body.patientInstruction);
    const actionType = body.actionType;
    const status = body.status;
    const responsibleParty = body.responsibleParty;
    const blockerType = body.blockerType;

    if (!clinicSlug || !patientDisplayName || !title || !patientInstruction || !isCareActionType(actionType)) {
      return NextResponse.json(
        {
          acceptedActionTypes: careActionTypes,
          error: "Clinic, patient, title, instruction and valid action type are required."
        },
        { status: 400 }
      );
    }
    await assertStaffCanAccessClinicSlug(clinicSlug);

    if (status !== undefined && !isCareActionStatus(status)) {
      return NextResponse.json({ acceptedStatuses: careActionStatuses, error: "Invalid care action status." }, { status: 400 });
    }

    if (responsibleParty !== undefined && !isResponsibleParty(responsibleParty)) {
      return NextResponse.json({ acceptedResponsibleParties: responsibleParties, error: "Invalid responsible party." }, { status: 400 });
    }

    if (blockerType !== undefined && blockerType !== null && !isBlockerType(blockerType)) {
      return NextResponse.json({ acceptedBlockerTypes: blockerTypes, error: "Invalid blocker type." }, { status: 400 });
    }

    const result = await createCareAction({
      actionType,
      blockerType: blockerType ?? undefined,
      clinicSlug,
      dueAt: readText(body.dueAt),
      inquiryReference: readText(body.inquiryReference),
      patientDisplayName,
      patientInstruction,
      patientPhone: readText(body.patientPhone),
      requiredBefore: readText(body.requiredBefore),
      responsibleParty,
      sourceReference: readText(body.sourceReference),
      status,
      title
    });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Care Action was not created." }, { status: 409 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Unable to create care action", error);
    return safeApiError(error);
  }
}
