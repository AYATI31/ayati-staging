import { NextResponse } from "next/server";
import { assertSameOrigin, requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import {
  getSupabaseContinuitySnapshot,
  isAssignmentPriority,
  isAssignmentState,
  upsertInquiryAssignment
} from "@/lib/supabase/continuity";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuitySnapshot(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Inquiry assignment is not available." }, { status: 503 });
    }

    return NextResponse.json({ assignment: result.assignment, persisted: true }, { status: 200 });
  } catch (error) {
    console.error("Unable to read inquiry assignment", error);
    return safeApiError(error);
  }
}

async function writeAssignment(request: Request, reference: string) {
  const body = asRecord(await request.json());
  const priority = body.priority;
  const currentState = body.currentState;

  if (priority !== undefined && !isAssignmentPriority(priority)) {
    return NextResponse.json({ error: "Invalid assignment priority." }, { status: 400 });
  }

  if (currentState !== undefined && !isAssignmentState(currentState)) {
    return NextResponse.json({ error: "Invalid assignment state." }, { status: 400 });
  }

  const assignedTo = typeof body.assignedTo === "string" ? body.assignedTo : undefined;
  const dueAt = typeof body.dueAt === "string" || body.dueAt === null ? body.dueAt : undefined;
  const result = await upsertInquiryAssignment({
    assignedTo,
    currentState,
    dueAt,
    inquiryReference: reference,
    priority
  });

  if (!result.persisted) {
    return NextResponse.json({ ...result, error: result.reason ?? "Inquiry assignment is not available." }, { status: 503 });
  }

  return NextResponse.json(result, { status: 200 });
}

export async function PATCH(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    const reference = await requireStaffInquiryReference(params);

    return writeAssignment(request, reference);
  } catch (error) {
    console.error("Unable to update inquiry assignment", error);
    return safeApiError(error);
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  return PATCH(request, { params });
}
