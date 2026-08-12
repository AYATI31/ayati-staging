import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import type { Database } from "@/lib/supabase/database.types";
import type {
  ContinuityActorType,
  ContinuitySignal,
  ContinuitySignalSeverity,
  ContinuitySignalType,
  ContinuitySnapshot,
  CoordinatorNote,
  InquiryAssignment,
  InquiryAssignmentPriority,
  InquiryAssignmentState,
  InquiryEvent,
  InquiryEventType
} from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];
type InquiryEventRow = Database["public"]["Tables"]["inquiry_events"]["Row"];
type InquiryAssignmentRow = Database["public"]["Tables"]["inquiry_assignments"]["Row"];
type CoordinatorNoteRow = Database["public"]["Tables"]["coordinator_notes"]["Row"];
type ContinuitySignalRow = Database["public"]["Tables"]["continuity_signals"]["Row"];

const assignmentFallbackSource = "clinic_assignment_fallback";
const assignmentFallbackNotePrefix = "AYATI_ASSIGNMENT:";

export const inquiryEventTypes = [
  "inquiry_created",
  "coordinator_called",
  "insurance_requested",
  "insurance_confirmed",
  "appointment_offered",
  "appointment_booked",
  "patient_no_response",
  "reminder_sent",
  "follow_up_due",
  "follow_up_completed",
  "journey_started",
  "journey_completed",
  "missing_information_requested",
  "status_changed",
  "assignment_updated",
  "note_added",
  "continuity_signal_generated",
  "language_support_confirmed",
  "prep_checklist_completed",
  "referral_sent",
  "referral_loop_closed"
] as const satisfies readonly InquiryEventType[];

export const continuityActorTypes = ["patient", "caregiver", "clinic_admin", "ayati_operator", "system"] as const satisfies readonly ContinuityActorType[];

export const assignmentPriorities = ["routine", "soon", "urgent"] as const satisfies readonly InquiryAssignmentPriority[];

export const assignmentStates = [
  "new",
  "contacting",
  "awaiting_patient",
  "awaiting_insurance",
  "ready_to_book",
  "booked",
  "follow_up_due",
  "completed",
  "closed"
] as const satisfies readonly InquiryAssignmentState[];

export const continuitySignalTypes = [
  "delayed_response",
  "insurance_blocker",
  "unclear_next_step",
  "no_show_risk",
  "follow_up_gap",
  "caregiver_dependency",
  "language_barrier"
] as const satisfies readonly ContinuitySignalType[];

export const continuitySignalSeverities = ["low", "medium", "high"] as const satisfies readonly ContinuitySignalSeverity[];

const responseTargetsMinutes: Record<InquiryRow["urgency"], number> = {
  routine: 240,
  soon: 60,
  urgent: 15
};

function optionalText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function isMissingTableError(error: unknown, tableName: string) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { code?: string; message?: string };
  return record.code === "PGRST205" || Boolean(record.message?.includes(`'public.${tableName}'`) || record.message?.includes(`table '${tableName}'`));
}

function addMinutes(value: string, minutes: number) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return new Date(Date.now() + minutes * 60000).toISOString();
  }

  return new Date(date.getTime() + minutes * 60000).toISOString();
}

function mapEvent(row: InquiryEventRow): InquiryEvent {
  return {
    actorType: row.actor_type,
    createdAt: row.created_at,
    eventLabel: row.event_label,
    eventNote: row.event_note ?? undefined,
    eventType: row.event_type,
    id: row.id,
    inquiryReference: row.inquiry_reference
  };
}

function mapAssignment(row: InquiryAssignmentRow): InquiryAssignment {
  return {
    assignedTo: row.assigned_to,
    createdAt: row.created_at,
    currentState: row.current_state,
    dueAt: row.due_at ?? undefined,
    id: row.id,
    inquiryReference: row.inquiry_reference,
    priority: row.priority,
    updatedAt: row.updated_at
  };
}

function mapNote(row: CoordinatorNoteRow): CoordinatorNote {
  return {
    authorName: row.author_name,
    createdAt: row.created_at,
    id: row.id,
    inquiryReference: row.inquiry_reference,
    note: row.note
  };
}

function mapSignal(row: ContinuitySignalRow): ContinuitySignal {
  return {
    createdAt: row.created_at,
    id: row.id,
    inquiryReference: row.inquiry_reference,
    reason: row.reason,
    recommendedNextAction: row.recommended_next_action,
    severity: row.severity,
    signalType: row.signal_type
  };
}

function fallbackAssignmentNote(assignment: {
  assignedTo: string;
  currentState: InquiryAssignmentState;
  dueAt: string | null;
  priority: InquiryAssignmentPriority;
}) {
  return `${assignmentFallbackNotePrefix}${JSON.stringify(assignment)}`;
}

function parseFallbackAssignmentNote(note?: string | null) {
  if (!note?.startsWith(assignmentFallbackNotePrefix)) {
    return null;
  }

  try {
    const value = JSON.parse(note.slice(assignmentFallbackNotePrefix.length)) as Partial<{
      assignedTo: string;
      currentState: InquiryAssignmentState;
      dueAt: string | null;
      priority: InquiryAssignmentPriority;
    }>;

    if (
      typeof value.assignedTo === "string" &&
      isAssignmentPriority(value.priority) &&
      isAssignmentState(value.currentState) &&
      (typeof value.dueAt === "string" || value.dueAt === null || value.dueAt === undefined)
    ) {
      return {
        assignedTo: value.assignedTo,
        currentState: value.currentState,
        dueAt: value.dueAt ?? null,
        priority: value.priority
      };
    }
  } catch {
    return null;
  }

  return null;
}

async function readFallbackAssignment(inquiry: InquiryRow): Promise<InquiryAssignment | undefined> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_status_events")
    .select("*")
    .eq("inquiry_id", inquiry.id)
    .eq("source", assignmentFallbackSource)
    .order("created_at", { ascending: false })
    .limit(1);

  if (error) {
    return undefined;
  }

  const row = data?.[0];
  const parsed = parseFallbackAssignmentNote(row?.note);

  if (!row || !parsed) {
    return undefined;
  }

  return {
    assignedTo: parsed.assignedTo,
    createdAt: row.created_at,
    currentState: parsed.currentState,
    dueAt: parsed.dueAt ?? undefined,
    id: `inquiry_status_events:${row.id}`,
    inquiryReference: inquiry.public_reference,
    priority: parsed.priority,
    updatedAt: row.created_at
  };
}

async function writeFallbackAssignmentEvent(
  inquiry: InquiryRow,
  assignment: {
    assignedTo: string;
    currentState: InquiryAssignmentState;
    dueAt: string | null;
    priority: InquiryAssignmentPriority;
  }
) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_status_events")
    .insert({
      inquiry_id: inquiry.id,
      note: fallbackAssignmentNote(assignment),
      source: assignmentFallbackSource,
      status: inquiry.status
    })
    .select("*")
    .single();

  if (error) {
    return undefined;
  }

  return {
    assignedTo: assignment.assignedTo,
    createdAt: data.created_at,
    currentState: assignment.currentState,
    dueAt: assignment.dueAt ?? undefined,
    id: `inquiry_status_events:${data.id}`,
    inquiryReference: inquiry.public_reference,
    priority: assignment.priority,
    updatedAt: data.created_at
  } satisfies InquiryAssignment;
}

function stateFromInquiryStatus(status: InquiryRow["status"]): InquiryAssignmentState {
  if (status === "new") return "new";
  if (status === "contacted") return "awaiting_patient";
  if (status === "needs_more_info") return "awaiting_insurance";
  if (status === "booked") return "booked";
  if (status === "closed" || status === "not_suitable") return "closed";
  return "new";
}

function priorityFromUrgency(urgency: InquiryRow["urgency"]): InquiryAssignmentPriority {
  if (urgency === "urgent") return "urgent";
  if (urgency === "soon") return "soon";
  return "routine";
}

function normalizePatientFor(value: string | null) {
  return (value ?? "").toLowerCase().trim();
}

function hasEvent(events: InquiryEvent[], eventType: InquiryEventType) {
  return events.some((event) => event.eventType === eventType);
}

function generateContinuitySignals(
  inquiry: InquiryRow,
  events: InquiryEvent[],
  assignment?: InquiryAssignment
): Array<Omit<ContinuitySignal, "createdAt" | "id">> {
  const signals: Array<Omit<ContinuitySignal, "createdAt" | "id">> = [];
  const now = Date.now();
  const createdAt = new Date(inquiry.created_at).getTime();
  const ageMinutes = Number.isNaN(createdAt) ? 0 : Math.max(0, Math.round((now - createdAt) / 60000));
  const targetMinutes = responseTargetsMinutes[inquiry.urgency];
  const hasFirstResponse = typeof inquiry.time_to_first_response_minutes === "number" && inquiry.time_to_first_response_minutes > 0;
  const isClosed = inquiry.status === "closed" || inquiry.status === "not_suitable";
  const insuranceText = optionalText(inquiry.insurance_provider_text);
  const patientFor = normalizePatientFor(inquiry.patient_for);
  const dueAt = assignment?.dueAt ? new Date(assignment.dueAt).getTime() : null;

  if (!hasFirstResponse && !isClosed && ageMinutes > targetMinutes) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: `First response target was ${targetMinutes} minutes and this inquiry has waited about ${ageMinutes} minutes.`,
      recommendedNextAction: "Call the patient, confirm language preference, and document the first response outcome.",
      severity: inquiry.urgency === "urgent" ? "high" : "medium",
      signalType: "delayed_response"
    });
  }

  if (!insuranceText || insuranceText === "Not stated" || insuranceText === "Not sure yet") {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "Insurance or payment route is not clear enough for confident booking.",
      recommendedNextAction: "Ask for insurer, network, or self-pay preference before offering a confirmed slot.",
      severity: inquiry.urgency === "urgent" ? "medium" : "low",
      signalType: "insurance_blocker"
    });
  }

  if ((inquiry.status === "new" || inquiry.status === "needs_more_info") && !hasEvent(events, "appointment_offered") && !hasEvent(events, "appointment_booked")) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "The patient has not yet been given a clear operational next step.",
      recommendedNextAction: "Choose one next action: call, request missing information, offer a slot, or redirect.",
      severity: inquiry.urgency === "urgent" ? "high" : "medium",
      signalType: "unclear_next_step"
    });
  }

  if (inquiry.status === "booked" && !hasEvent(events, "reminder_sent") && !hasEvent(events, "journey_started")) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "The inquiry is booked but no reminder or preparation event is recorded.",
      recommendedNextAction: "Send preparation instructions and confirm arrival/payment expectations.",
      severity: "medium",
      signalType: "no_show_risk"
    });
  }

  if ((inquiry.status === "contacted" || inquiry.status === "booked") && !hasEvent(events, "follow_up_due") && !hasEvent(events, "journey_completed")) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "No follow-up ownership is recorded after the patient interaction.",
      recommendedNextAction: "Set a follow-up due point and assign the owner.",
      severity: "low",
      signalType: "follow_up_gap"
    });
  }

  if (patientFor && !["myself", "me", "self"].includes(patientFor)) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "The inquiry appears to involve care managed for another person.",
      recommendedNextAction: "Confirm caregiver relationship, patient consent expectations, and who should receive reminders.",
      severity: "medium",
      signalType: "caregiver_dependency"
    });
  }

  if (inquiry.preferred_language_text && inquiry.preferred_language_text.toLowerCase() !== "english") {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: `The patient requested ${inquiry.preferred_language_text} support.`,
      recommendedNextAction: "Assign a matching language speaker or prepare translated call notes before contacting the patient.",
      severity: inquiry.urgency === "urgent" ? "high" : "medium",
      signalType: "language_barrier"
    });
  }

  if (dueAt && dueAt < now && !isClosed) {
    signals.push({
      inquiryReference: inquiry.public_reference,
      reason: "The assigned operational due time has passed while the inquiry remains open.",
      recommendedNextAction: "Escalate the inquiry owner or update the due time with a documented reason.",
      severity: "high",
      signalType: "delayed_response"
    });
  }

  return Object.values(
    signals.reduce<Record<string, Omit<ContinuitySignal, "createdAt" | "id">>>((unique, signal) => {
      const existing = unique[signal.signalType];

      if (!existing || continuitySignalSeverities.indexOf(signal.severity) > continuitySignalSeverities.indexOf(existing.severity)) {
        unique[signal.signalType] = signal;
      }

      return unique;
    }, {})
  );
}

function getNextBestAction(signals: ContinuitySignal[], assignment?: InquiryAssignment) {
  const signalPriority = { high: 3, medium: 2, low: 1 } satisfies Record<ContinuitySignalSeverity, number>;
  const strongestSignal = [...signals].sort((a, b) => signalPriority[b.severity] - signalPriority[a.severity])[0];

  if (strongestSignal) {
    return strongestSignal.recommendedNextAction;
  }

  if (!assignment) {
    return "Assign an owner and due date before contacting the patient.";
  }

  if (assignment.currentState === "new") {
    return "Make first contact and document whether the patient is ready to book.";
  }

  if (assignment.currentState === "awaiting_insurance") {
    return "Confirm insurance/payment before offering a confirmed appointment.";
  }

  if (assignment.currentState === "booked") {
    return "Confirm preparation instructions and follow-up ownership before the visit.";
  }

  if (assignment.currentState === "completed" || assignment.currentState === "closed") {
    return "No open continuity action. Keep the inquiry closed with a clear audit trail.";
  }

  return "Move the inquiry to the next clear operational state.";
}

async function readInquiry(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select("*")
    .eq("public_reference", reference)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

async function ensureInquiryCreatedEvent(inquiry: InquiryRow) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_events")
    .select("id")
    .eq("inquiry_reference", inquiry.public_reference)
    .eq("event_type", "inquiry_created")
    .limit(1);

  if (error) {
    if (isMissingTableError(error, "inquiry_events")) {
      return;
    }

    throw error;
  }

  if ((data ?? []).length > 0) {
    return;
  }

  const { error: insertError } = await supabase.from("inquiry_events").insert({
    actor_type: "system",
    created_at: inquiry.created_at,
    event_label: "Inquiry created",
    event_note: "AYATI received a patient navigation inquiry.",
    event_type: "inquiry_created",
    inquiry_reference: inquiry.public_reference
  });

  if (insertError) {
    if (isMissingTableError(insertError, "inquiry_events")) {
      return;
    }

    throw insertError;
  }
}

async function getOrCreateAssignment(inquiry: InquiryRow): Promise<InquiryAssignment | undefined> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_assignments")
    .select("*")
    .eq("inquiry_reference", inquiry.public_reference)
    .maybeSingle();

  if (error) {
    if (isMissingTableError(error, "inquiry_assignments")) {
      return readFallbackAssignment(inquiry);
    }

    throw error;
  }

  if (data) {
    return mapAssignment(data);
  }

  const priority = priorityFromUrgency(inquiry.urgency);
  const { error: insertError } = await supabase
    .from("inquiry_assignments")
    .upsert({
      assigned_to: "Clinic coordinator",
      current_state: stateFromInquiryStatus(inquiry.status),
      due_at: addMinutes(inquiry.created_at, responseTargetsMinutes[inquiry.urgency]),
      inquiry_reference: inquiry.public_reference,
      priority
    }, { ignoreDuplicates: true, onConflict: "inquiry_reference" });

  if (insertError) {
    if (isMissingTableError(insertError, "inquiry_assignments")) {
      return readFallbackAssignment(inquiry);
    }

    throw insertError;
  }

  const { data: created, error: readError } = await supabase
    .from("inquiry_assignments")
    .select("*")
    .eq("inquiry_reference", inquiry.public_reference)
    .single();

  if (readError) {
    if (isMissingTableError(readError, "inquiry_assignments")) {
      return readFallbackAssignment(inquiry);
    }

    throw readError;
  }

  return mapAssignment(created);
}

async function readEvents(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_events")
    .select("*")
    .eq("inquiry_reference", reference)
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTableError(error, "inquiry_events")) {
      return [];
    }

    throw error;
  }

  return (data ?? []).map(mapEvent);
}

async function readNotes(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("coordinator_notes")
    .select("*")
    .eq("inquiry_reference", reference)
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTableError(error, "coordinator_notes")) {
      return [];
    }

    throw error;
  }

  return (data ?? []).map(mapNote);
}

async function syncContinuitySignals(inquiry: InquiryRow, events: InquiryEvent[], assignment?: InquiryAssignment) {
  const supabase = createSupabaseAdminClient();
  const generatedSignals = generateContinuitySignals(inquiry, events, assignment);

  const { data: existingRows, error: existingError } = await supabase
    .from("continuity_signals")
    .select("*")
    .eq("inquiry_reference", inquiry.public_reference);

  if (existingError) {
    if (isMissingTableError(existingError, "continuity_signals")) {
      return [];
    }

    throw existingError;
  }

  const generatedTypes = new Set(generatedSignals.map((signal) => signal.signalType));
  const staleIds = (existingRows ?? [])
    .filter((signal) => !generatedTypes.has(signal.signal_type))
    .map((signal) => signal.id);

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase.from("continuity_signals").delete().in("id", staleIds);

    if (deleteError) {
      if (isMissingTableError(deleteError, "continuity_signals")) {
        return [];
      }

      throw deleteError;
    }
  }

  if (generatedSignals.length > 0) {
    const payloads = generatedSignals.map((signal) => ({
      inquiry_reference: signal.inquiryReference,
      reason: signal.reason,
      recommended_next_action: signal.recommendedNextAction,
      severity: signal.severity,
      signal_type: signal.signalType
    }));
    const { error: writeError } = await supabase
      .from("continuity_signals")
      .upsert(payloads, { onConflict: "inquiry_reference,signal_type" });

    if (writeError) {
      if (isMissingTableError(writeError, "continuity_signals")) {
        return [];
      }

      throw writeError;
    }
  }

  const { data, error } = await supabase
    .from("continuity_signals")
    .select("*")
    .eq("inquiry_reference", inquiry.public_reference)
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingTableError(error, "continuity_signals")) {
      return [];
    }

    throw error;
  }

  return (data ?? []).map(mapSignal);
}

export async function getSupabaseContinuitySnapshot(reference: string): Promise<ContinuitySnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      events: [],
      inquiryReference: reference,
      nextBestAction: "Connect Supabase before using continuity intelligence.",
      notes: [],
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      signals: []
    };
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return {
      events: [],
      inquiryReference: reference,
      nextBestAction: "Inquiry was not found in Supabase.",
      notes: [],
      persisted: false,
      reason: "Inquiry reference was not found in Supabase.",
      signals: []
    };
  }

  await ensureInquiryCreatedEvent(inquiry);
  const assignment = await getOrCreateAssignment(inquiry);
  const events = await readEvents(reference);
  const notes = await readNotes(reference);
  const signals = await syncContinuitySignals(inquiry, events, assignment);

  return {
    assignment,
    events,
    inquiryReference: reference,
    nextBestAction: getNextBestAction(signals, assignment),
    notes,
    persisted: true,
    signals
  };
}

export async function recordInquiryEvent({
  actorType = "clinic_admin",
  eventLabel,
  eventNote,
  eventType,
  inquiryReference
}: {
  actorType?: ContinuityActorType;
  eventLabel: string;
  eventNote?: string;
  eventType: InquiryEventType;
  inquiryReference: string;
}) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      event: undefined,
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    };
  }

  const inquiry = await readInquiry(inquiryReference);

  if (!inquiry) {
    return {
      event: undefined,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_events")
    .insert({
      actor_type: actorType,
      event_label: eventLabel,
      event_note: optionalText(eventNote),
      event_type: eventType,
      inquiry_reference: inquiryReference
    })
    .select("*")
    .single();

  if (error) {
    if (isMissingTableError(error, "inquiry_events")) {
      return {
        event: undefined,
        persisted: false,
        reason: "inquiry_events is not available in Supabase; status timeline fallback remains active."
      };
    }

    throw error;
  }

  return {
    event: mapEvent(data),
    persisted: true
  };
}

export async function upsertInquiryAssignment({
  assignedTo,
  currentState,
  dueAt,
  inquiryReference,
  priority,
  recordTimelineEvent = true
}: {
  assignedTo?: string;
  currentState?: InquiryAssignmentState;
  dueAt?: string | null;
  inquiryReference: string;
  priority?: InquiryAssignmentPriority;
  recordTimelineEvent?: boolean;
}) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      assignment: undefined,
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    };
  }

  const inquiry = await readInquiry(inquiryReference);

  if (!inquiry) {
    return {
      assignment: undefined,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    };
  }

  const supabase = createSupabaseAdminClient();
  const { data: existing, error: existingError } = await supabase
    .from("inquiry_assignments")
    .select("*")
    .eq("inquiry_reference", inquiryReference)
    .maybeSingle();

  if (existingError) {
    if (isMissingTableError(existingError, "inquiry_assignments")) {
      if (!recordTimelineEvent) {
        return {
          assignment: undefined,
          persisted: false,
          reason: "inquiry_assignments is not available in Supabase; assignment state was not persisted."
        };
      }

      const fallbackAssignment = await writeFallbackAssignmentEvent(inquiry, {
        assignedTo: optionalText(assignedTo) ?? "Clinic coordinator",
        currentState: currentState ?? stateFromInquiryStatus(inquiry.status),
        dueAt: dueAt === undefined ? addMinutes(inquiry.created_at, responseTargetsMinutes[inquiry.urgency]) : dueAt,
        priority: priority ?? priorityFromUrgency(inquiry.urgency)
      });

      return {
        assignment: fallbackAssignment,
        persisted: Boolean(fallbackAssignment),
        reason: fallbackAssignment
          ? "Assignment persisted through inquiry_status_events because inquiry_assignments is not available in Supabase."
          : "inquiry_assignments is not available in Supabase and assignment fallback could not be written."
      };
    }

    throw existingError;
  }

  const assignmentPayload = {
    assigned_to: optionalText(assignedTo) ?? existing?.assigned_to ?? "Clinic coordinator",
    current_state: currentState ?? existing?.current_state ?? stateFromInquiryStatus(inquiry.status),
    due_at: dueAt === undefined ? existing?.due_at ?? addMinutes(inquiry.created_at, responseTargetsMinutes[inquiry.urgency]) : dueAt,
    inquiry_reference: inquiryReference,
    priority: priority ?? existing?.priority ?? priorityFromUrgency(inquiry.urgency),
    updated_at: new Date().toISOString()
  };
  const { data, error } = existing
    ? await supabase
        .from("inquiry_assignments")
        .update(assignmentPayload)
        .eq("id", existing.id)
        .select("*")
        .single()
    : await supabase
        .from("inquiry_assignments")
        .insert(assignmentPayload)
        .select("*")
        .single();

  if (error) {
    if (isMissingTableError(error, "inquiry_assignments")) {
      if (!recordTimelineEvent) {
        return {
          assignment: undefined,
          persisted: false,
          reason: "inquiry_assignments is not available in Supabase; assignment state was not persisted."
        };
      }

      const fallbackAssignment = await writeFallbackAssignmentEvent(inquiry, {
        assignedTo: assignmentPayload.assigned_to,
        currentState: assignmentPayload.current_state,
        dueAt: assignmentPayload.due_at,
        priority: assignmentPayload.priority
      });

      return {
        assignment: fallbackAssignment,
        persisted: Boolean(fallbackAssignment),
        reason: fallbackAssignment
          ? "Assignment persisted through inquiry_status_events because inquiry_assignments is not available in Supabase."
          : "inquiry_assignments is not available in Supabase and assignment fallback could not be written."
      };
    }

    throw error;
  }

  if (!recordTimelineEvent) {
    return {
      assignment: mapAssignment(data),
      persisted: true
    };
  }

  await writeFallbackAssignmentEvent(inquiry, {
    assignedTo: data.assigned_to,
    currentState: data.current_state,
    dueAt: data.due_at,
    priority: data.priority
  });

  const eventResult = await recordInquiryEvent({
    actorType: "clinic_admin",
    eventLabel: "Assignment updated",
    eventNote: `Owner: ${data.assigned_to}. Priority: ${data.priority}. State: ${data.current_state}. Due: ${data.due_at ?? "not set"}.`,
    eventType: "assignment_updated",
    inquiryReference
  });

  return {
    assignment: mapAssignment(data),
    persisted: true,
    reason: eventResult.persisted ? undefined : eventResult.reason
  };
}

export async function createCoordinatorNote({
  authorName,
  inquiryReference,
  note
}: {
  authorName: string;
  inquiryReference: string;
  note: string;
}) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      note: undefined,
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    };
  }

  const inquiry = await readInquiry(inquiryReference);

  if (!inquiry) {
    return {
      note: undefined,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("coordinator_notes")
    .insert({
      author_name: optionalText(authorName) ?? "Clinic coordinator",
      inquiry_reference: inquiryReference,
      note: note.trim()
    })
    .select("*")
    .single();

  if (error) {
    if (isMissingTableError(error, "coordinator_notes")) {
      return {
        note: undefined,
        persisted: false,
        reason: "coordinator_notes is not available in Supabase."
      };
    }

    throw error;
  }

  await recordInquiryEvent({
    actorType: "clinic_admin",
    eventLabel: "Coordinator note added",
    eventType: "note_added",
    inquiryReference
  });

  return {
    note: mapNote(data),
    persisted: true
  };
}

export async function createContinuitySignal({
  inquiryReference,
  reason,
  recommendedNextAction,
  severity,
  signalType
}: {
  inquiryReference: string;
  reason: string;
  recommendedNextAction: string;
  severity: ContinuitySignalSeverity;
  signalType: ContinuitySignalType;
}) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      signal: undefined
    };
  }

  const inquiry = await readInquiry(inquiryReference);

  if (!inquiry) {
    return {
      persisted: false,
      reason: "Inquiry reference was not found in Supabase.",
      signal: undefined
    };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("continuity_signals")
    .upsert(
      {
        inquiry_reference: inquiryReference,
        reason,
        recommended_next_action: recommendedNextAction,
        severity,
        signal_type: signalType
      },
      { onConflict: "inquiry_reference,signal_type" }
    )
    .select("*")
    .single();

  if (error) {
    if (isMissingTableError(error, "continuity_signals")) {
      return {
        persisted: false,
        reason: "continuity_signals is not available in Supabase.",
        signal: undefined
      };
    }

    throw error;
  }

  await recordInquiryEvent({
    actorType: "system",
    eventLabel: "Continuity signal generated",
    eventNote: reason,
    eventType: "continuity_signal_generated",
    inquiryReference
  });

  return {
    persisted: true,
    signal: mapSignal(data)
  };
}

export function isInquiryEventType(value: unknown): value is InquiryEventType {
  return typeof value === "string" && inquiryEventTypes.includes(value as InquiryEventType);
}

export function isContinuityActorType(value: unknown): value is ContinuityActorType {
  return typeof value === "string" && continuityActorTypes.includes(value as ContinuityActorType);
}

export function isAssignmentPriority(value: unknown): value is InquiryAssignmentPriority {
  return typeof value === "string" && assignmentPriorities.includes(value as InquiryAssignmentPriority);
}

export function isAssignmentState(value: unknown): value is InquiryAssignmentState {
  return typeof value === "string" && assignmentStates.includes(value as InquiryAssignmentState);
}

export function isContinuitySignalType(value: unknown): value is ContinuitySignalType {
  return typeof value === "string" && continuitySignalTypes.includes(value as ContinuitySignalType);
}

export function isContinuitySignalSeverity(value: unknown): value is ContinuitySignalSeverity {
  return typeof value === "string" && continuitySignalSeverities.includes(value as ContinuitySignalSeverity);
}
