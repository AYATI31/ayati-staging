import { NextResponse } from "next/server";
import { assertSameOrigin, requireStaffInquiryReference, safeApiError } from "@/lib/api-security";
import { createCoordinatorNote, getSupabaseContinuitySnapshot } from "@/lib/supabase/continuity";

function asRecord(value: unknown) {
  return value && typeof value === "object" ? (value as Record<string, unknown>) : {};
}

export async function GET(_request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    const reference = await requireStaffInquiryReference(params);

    const result = await getSupabaseContinuitySnapshot(reference);

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Coordinator notes are not available." }, { status: 503 });
    }

    return NextResponse.json({ notes: result.notes, persisted: true }, { status: 200 });
  } catch (error) {
    console.error("Unable to read coordinator notes", error);
    return safeApiError(error, "Unable to read coordinator notes.");
  }
}

export async function POST(request: Request, { params }: { params: Promise<{ reference: string }> }) {
  try {
    assertSameOrigin(request);
    const reference = await requireStaffInquiryReference(params);
    const body = asRecord(await request.json());
    const note = typeof body.note === "string" ? body.note.trim() : "";
    const authorName = typeof body.authorName === "string" && body.authorName.trim() ? body.authorName.trim() : "Clinic coordinator";

    if (!reference || !note) {
      return NextResponse.json({ error: "Invalid coordinator note payload." }, { status: 400 });
    }

    const result = await createCoordinatorNote({ authorName, inquiryReference: reference, note });

    if (!result.persisted) {
      return NextResponse.json({ ...result, error: result.reason ?? "Coordinator notes are not available." }, { status: 503 });
    }

    return NextResponse.json(result, { status: 201 });
  } catch (error) {
    console.error("Unable to create coordinator note", error);
    return safeApiError(error);
  }
}
