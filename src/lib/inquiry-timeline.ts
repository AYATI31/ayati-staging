import "server-only";

import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import type {
  CanonicalTimelineEvent,
  CanonicalTimelineSnapshot,
  InquiryClinicMilestone,
  InquiryEventType,
  InquiryPatientMilestone,
  PatientJourneySignal,
  PatientJourneyTimelineItem
} from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];
type InquiryEventRow = Database["public"]["Tables"]["inquiry_events"]["Row"];
type InquiryStatusEventRow = Database["public"]["Tables"]["inquiry_status_events"]["Row"];

type SemanticEvent =
  | "REQUEST_RECEIVED"
  | "CLINIC_REVIEWING"
  | "ACTION_REQUIRED"
  | "APPOINTMENT_OPTION_AVAILABLE"
  | "WAITING_FOR_PATIENT"
  | "BOOKED"
  | "COMPLETED"
  | "ASSIGNMENT_UPDATED"
  | "INTERNAL_NOTE"
  | "INTERNAL_SIGNAL";

const sourceRank: Record<CanonicalTimelineEvent["sourceTable"], number> = {
  inquiry_events: 3,
  inquiry_status_events: 2,
  synthetic: 1
};

const patientEventKeyByMilestone = {
  ACTION_REQUIRED: "more_information_needed",
  APPOINTMENT_OPTION_AVAILABLE: "appointment_offered",
  BOOKED: "appointment_booked",
  CLINIC_REVIEWING: "clinic_reviewed",
  COMPLETED: "care_step_completed",
  REQUEST_RECEIVED: "request_received",
  WAITING_FOR_PATIENT: "reminder_sent"
} satisfies Record<InquiryPatientMilestone, NonNullable<PatientJourneyTimelineItem["eventKey"]>>;

const assignmentFallbackSource = "clinic_assignment_fallback";
const assignmentFallbackNotePrefix = "AYATI_ASSIGNMENT:";

function normalizeText(value?: string | null) {
  return (value ?? "").trim().toLowerCase();
}

function normalizeActorType(value?: string | null): CanonicalTimelineEvent["actorType"] {
  if (value === "patient" || value === "caregiver") return "patient";
  if (value === "system") return "system";
  return "clinic_staff";
}

function actorLabel(value?: string | null) {
  if (value === "patient") return "Patient";
  if (value === "caregiver") return "Caregiver";
  if (value === "system") return "AYATI system";
  return "Clinic staff";
}

function titleizeSlug(value?: string | null) {
  return (value ?? "Selected clinic")
    .replaceAll("-", " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function minuteBucket(value: string) {
  const time = new Date(value).getTime();
  return Number.isNaN(time) ? "unknown" : String(Math.round(time / 60000));
}

function semanticFromStatus(status: InquiryStatusEventRow["status"], note?: string | null, source?: string | null): SemanticEvent {
  const normalizedNote = normalizeText(note);

  if (source === assignmentFallbackSource || note?.startsWith(assignmentFallbackNotePrefix)) return "ASSIGNMENT_UPDATED";
  if (normalizedNote.includes("appointment option") || normalizedNote.includes("offered")) return "APPOINTMENT_OPTION_AVAILABLE";
  if (normalizedNote.includes("insurance") || normalizedNote.includes("more information")) return "ACTION_REQUIRED";
  if (normalizedNote.includes("reminder")) return "WAITING_FOR_PATIENT";
  if (normalizedNote.includes("booked")) return "BOOKED";
  if (normalizedNote.includes("journey completed") || normalizedNote.includes("complete")) return "COMPLETED";
  if (status === "new") return "REQUEST_RECEIVED";
  if (status === "contacted") return "CLINIC_REVIEWING";
  if (status === "needs_more_info") return "ACTION_REQUIRED";
  if (status === "booked") return "BOOKED";
  if (status === "closed" || status === "not_suitable") return "COMPLETED";
  return "CLINIC_REVIEWING";
}

function semanticFromEvent(eventType: InquiryEventType, note?: string | null): SemanticEvent {
  const normalizedNote = normalizeText(note);

  if (eventType === "inquiry_created") return "REQUEST_RECEIVED";
  if (eventType === "coordinator_called" || eventType === "language_support_confirmed" || eventType === "journey_started") {
    return "CLINIC_REVIEWING";
  }
  if (eventType === "insurance_requested" || eventType === "missing_information_requested") return "ACTION_REQUIRED";
  if (eventType === "appointment_offered") return "APPOINTMENT_OPTION_AVAILABLE";
  if (eventType === "patient_no_response" || eventType === "reminder_sent" || eventType === "follow_up_due") return "WAITING_FOR_PATIENT";
  if (eventType === "appointment_booked") return "BOOKED";
  if (eventType === "journey_completed" || eventType === "follow_up_completed" || eventType === "referral_loop_closed") return "COMPLETED";
  if (eventType === "assignment_updated") return "ASSIGNMENT_UPDATED";
  if (eventType === "note_added") return "INTERNAL_NOTE";
  if (eventType === "continuity_signal_generated") return "INTERNAL_SIGNAL";
  if (eventType === "status_changed") {
    if (normalizedNote.includes("appointment option")) return "APPOINTMENT_OPTION_AVAILABLE";
    if (normalizedNote.includes("insurance") || normalizedNote.includes("information")) return "ACTION_REQUIRED";
    if (normalizedNote.includes("booked")) return "BOOKED";
    if (normalizedNote.includes("completed") || normalizedNote.includes("closed")) return "COMPLETED";
  }
  return "CLINIC_REVIEWING";
}

function patientMilestoneFromSemantic(semantic: SemanticEvent): InquiryPatientMilestone {
  if (semantic === "REQUEST_RECEIVED") return "REQUEST_RECEIVED";
  if (semantic === "ACTION_REQUIRED") return "ACTION_REQUIRED";
  if (semantic === "APPOINTMENT_OPTION_AVAILABLE") return "APPOINTMENT_OPTION_AVAILABLE";
  if (semantic === "WAITING_FOR_PATIENT") return "WAITING_FOR_PATIENT";
  if (semantic === "BOOKED") return "BOOKED";
  if (semantic === "COMPLETED") return "COMPLETED";
  return "CLINIC_REVIEWING";
}

function readableAssignmentNote(note?: string | null) {
  if (!note?.startsWith(assignmentFallbackNotePrefix)) {
    return note;
  }

  try {
    const value = JSON.parse(note.slice(assignmentFallbackNotePrefix.length)) as Partial<{
      assignedTo: string;
      currentState: string;
      dueAt: string | null;
      priority: string;
    }>;

    return `Owner: ${value.assignedTo ?? "Clinic coordinator"}. Priority: ${value.priority ?? "routine"}. State: ${value.currentState ?? "new"}. Due: ${value.dueAt ?? "not set"}.`;
  } catch {
    return "Assignment owner, priority, state, or due date changed.";
  }
}

function clinicMilestoneFromSemantic(semantic: SemanticEvent): InquiryClinicMilestone {
  if (semantic === "REQUEST_RECEIVED") return "NEW";
  if (semantic === "ASSIGNMENT_UPDATED") return "ASSIGNED";
  if (semantic === "ACTION_REQUIRED") return "NEEDS_INFO";
  if (semantic === "APPOINTMENT_OPTION_AVAILABLE") return "APPOINTMENT_OFFERED";
  if (semantic === "WAITING_FOR_PATIENT") return "WAITING_FOR_PATIENT";
  if (semantic === "BOOKED") return "BOOKED";
  if (semantic === "COMPLETED") return "CLOSED";
  return "REVIEWING";
}

function copyForSemantic({
  clinicName,
  note,
  semantic
}: {
  clinicName: string;
  note?: string | null;
  semantic: SemanticEvent;
}) {
  if (semantic === "REQUEST_RECEIVED") {
    return {
      description: "AYATI received a patient navigation inquiry.",
      patientDescription: `${clinicName} received your request.`,
      patientTitle: "Request received",
      title: "Inquiry received"
    };
  }

  if (semantic === "CLINIC_REVIEWING") {
    return {
      description: note ?? "The clinic reviewed or contacted the patient.",
      patientDescription: "The clinic is reviewing your request.",
      patientTitle: "Clinic reviewing",
      title: "Clinic reviewing"
    };
  }

  if (semantic === "ACTION_REQUIRED") {
    const insurance = normalizeText(note).includes("insurance");

    return {
      description: note ?? "The clinic requested non-clinical information before booking.",
      patientDescription: insurance ? "Insurance information was requested." : "The clinic needs one more detail to continue.",
      patientTitle: insurance ? "Insurance information requested" : "Action needed",
      title: insurance ? "Insurance information requested" : "More information requested"
    };
  }

  if (semantic === "APPOINTMENT_OPTION_AVAILABLE") {
    return {
      description: note ?? "An appointment option was offered.",
      patientDescription: "An appointment option became available.",
      patientTitle: "Appointment option available",
      title: "Appointment option offered"
    };
  }

  if (semantic === "WAITING_FOR_PATIENT") {
    return {
      description: note ?? "The clinic sent a reminder or is waiting for the patient.",
      patientDescription: "The clinic sent a reminder or follow-up.",
      patientTitle: "Reminder sent",
      title: "Reminder sent"
    };
  }

  if (semantic === "BOOKED") {
    return {
      description: note ?? "The appointment was confirmed.",
      patientDescription: "Your appointment was confirmed.",
      patientTitle: "Appointment confirmed",
      title: "Appointment confirmed"
    };
  }

  if (semantic === "COMPLETED") {
    return {
      description: note ?? "The operational continuity loop was completed.",
      patientDescription: "This care step was completed.",
      patientTitle: "Care step completed",
      title: "Care step completed"
    };
  }

  if (semantic === "ASSIGNMENT_UPDATED") {
    return {
      description: note ?? "Assignment owner, priority, state, or due date changed.",
      patientDescription: "The clinic updated its internal workflow.",
      patientTitle: "Internal update",
      title: "Assignment updated"
    };
  }

  if (semantic === "INTERNAL_NOTE") {
    return {
      description: "A coordinator note was added.",
      patientDescription: "The clinic updated its internal workflow.",
      patientTitle: "Internal update",
      title: "Coordinator note added"
    };
  }

  return {
    description: note ?? "An operational signal was generated.",
    patientDescription: "The clinic updated its internal workflow.",
    patientTitle: "Internal update",
    title: "Continuity signal generated"
  };
}

function isPatientVisible(semantic: SemanticEvent) {
  return semantic !== "ASSIGNMENT_UPDATED" && semantic !== "INTERNAL_NOTE" && semantic !== "INTERNAL_SIGNAL";
}

function makeEvent({
  actorType,
  clinicName,
  eventType,
  inquiry,
  note,
  occurredAt,
  rawStatus,
  semantic,
  sourceRowId,
  sourceTable
}: {
  actorType?: string | null;
  clinicName: string;
  eventType: string;
  inquiry: InquiryRow;
  note?: string | null;
  occurredAt: string;
  rawStatus?: string | null;
  semantic: SemanticEvent;
  sourceRowId: string | null;
  sourceTable: CanonicalTimelineEvent["sourceTable"];
}): CanonicalTimelineEvent {
  const copy = copyForSemantic({ clinicName, note, semantic });
  const normalizedActor = normalizeActorType(actorType);
  const dedupeKey = `${inquiry.public_reference}:${semantic}:${normalizedActor}:${minuteBucket(occurredAt)}`;

  return {
    actorLabel: actorLabel(actorType),
    actorType: normalizedActor,
    clinicSafeStatus: clinicMilestoneFromSemantic(semantic),
    dedupeKey,
    description: copy.description,
    eventType,
    id: `${sourceTable}:${sourceRowId ?? `${semantic}:${occurredAt}`}`,
    inquiryId: inquiry.id,
    isPatientVisible: isPatientVisible(semantic),
    metadata: {},
    occurredAt,
    patientDescription: copy.patientDescription,
    patientSafeStatus: patientMilestoneFromSemantic(semantic),
    patientTitle: copy.patientTitle,
    rawStatus: rawStatus ?? null,
    reference: inquiry.public_reference,
    sourceRowId,
    sourceTable,
    title: copy.title
  };
}

function dedupeCanonicalEvents(events: CanonicalTimelineEvent[]) {
  const deduped = new Map<string, CanonicalTimelineEvent>();

  for (const event of [...events].sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime())) {
    const existing = deduped.get(event.dedupeKey);

    if (!existing) {
      deduped.set(event.dedupeKey, event);
      continue;
    }

    const existingTime = new Date(existing.occurredAt).getTime();
    const nextTime = new Date(event.occurredAt).getTime();
    const occurredAt = nextTime < existingTime ? event.occurredAt : existing.occurredAt;
    const shouldPreferNext = sourceRank[event.sourceTable] > sourceRank[existing.sourceTable];

    if (shouldPreferNext) {
      deduped.set(event.dedupeKey, {
        ...event,
        occurredAt
      });
    } else if (nextTime < existingTime && sourceRank[event.sourceTable] === sourceRank[existing.sourceTable]) {
      deduped.set(event.dedupeKey, event);
    }
  }

  return [...deduped.values()].sort((a, b) => new Date(a.occurredAt).getTime() - new Date(b.occurredAt).getTime());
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

async function readClinicName(inquiry: InquiryRow) {
  if (!inquiry.clinic_id && !inquiry.clinic_slug) {
    return "Selected clinic";
  }

  const supabase = createSupabaseAdminClient();
  let query = supabase.from("clinics").select("name").limit(1);

  if (inquiry.clinic_id) {
    query = query.eq("id", inquiry.clinic_id);
  } else if (inquiry.clinic_slug) {
    query = query.eq("slug", inquiry.clinic_slug);
  }

  const { data, error } = await query.maybeSingle();

  if (error) {
    return titleizeSlug(inquiry.clinic_slug);
  }

  return data?.name ?? titleizeSlug(inquiry.clinic_slug);
}

async function readInquiryEvents(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_events")
    .select("*")
    .eq("inquiry_reference", reference)
    .order("created_at", { ascending: true });

  if (error) {
    return [];
  }

  return data ?? [];
}

async function readStatusEvents(inquiryId: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiry_status_events")
    .select("*")
    .eq("inquiry_id", inquiryId)
    .order("created_at", { ascending: true });

  if (error) {
    return [];
  }

  return data ?? [];
}

function buildCanonicalEvents({
  clinicName,
  inquiry,
  inquiryEvents,
  statusEvents
}: {
  clinicName: string;
  inquiry: InquiryRow;
  inquiryEvents: InquiryEventRow[];
  statusEvents: InquiryStatusEventRow[];
}) {
  const synthetic = makeEvent({
    actorType: "system",
    clinicName,
    eventType: "inquiry_created",
    inquiry,
    note: "AYATI received a patient navigation inquiry.",
    occurredAt: inquiry.created_at,
    rawStatus: "new",
    semantic: "REQUEST_RECEIVED",
    sourceRowId: null,
    sourceTable: "synthetic"
  });
  const eventRows = inquiryEvents.map((event) =>
    makeEvent({
      actorType: event.actor_type,
      clinicName,
      eventType: event.event_type,
      inquiry,
      note: event.event_note ?? event.event_label,
      occurredAt: event.created_at,
      rawStatus: null,
      semantic: semanticFromEvent(event.event_type, event.event_note ?? event.event_label),
      sourceRowId: event.id,
      sourceTable: "inquiry_events"
    })
  );
  const statusRows = statusEvents.map((event) =>
    makeEvent({
      actorType: event.source === "patient" ? "patient" : "clinic_admin",
      clinicName,
      eventType: event.source === assignmentFallbackSource ? "assignment_updated" : event.note ?? event.status,
      inquiry,
      note: readableAssignmentNote(event.note),
      occurredAt: event.created_at,
      rawStatus: event.status,
      semantic: semanticFromStatus(event.status, event.note, event.source),
      sourceRowId: event.id,
      sourceTable: "inquiry_status_events"
    })
  );

  return dedupeCanonicalEvents([synthetic, ...eventRows, ...statusRows]);
}

function latestByTime<T extends { occurredAt: string }>(items: T[]) {
  return [...items].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
}

export async function getCanonicalInquiryTimeline(reference: string): Promise<CanonicalTimelineSnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      clinic: [],
      currentClinicMilestone: "NEW",
      currentPatientMilestone: "REQUEST_RECEIVED",
      inquiryReference: reference,
      patient: [],
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    };
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return {
      clinic: [],
      currentClinicMilestone: "NEW",
      currentPatientMilestone: "REQUEST_RECEIVED",
      inquiryReference: reference,
      patient: [],
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    };
  }

  const [clinicName, inquiryEvents, statusEvents] = await Promise.all([
    readClinicName(inquiry),
    readInquiryEvents(reference),
    readStatusEvents(inquiry.id)
  ]);
  const clinic = buildCanonicalEvents({
    clinicName,
    inquiry,
    inquiryEvents,
    statusEvents
  });
  const patient = clinic.filter((event) => event.isPatientVisible);

  return {
    clinic,
    currentClinicMilestone: latestByTime(clinic)?.clinicSafeStatus ?? "NEW",
    currentPatientMilestone: latestByTime(patient)?.patientSafeStatus ?? "REQUEST_RECEIVED",
    inquiryReference: reference,
    patient,
    persisted: true
  };
}

export function timelineToPatientJourneyItems(events: CanonicalTimelineEvent[]): PatientJourneyTimelineItem[] {
  return events.map((event) => ({
    createdAt: event.occurredAt,
    description: event.patientDescription,
    eventKey: patientEventKeyForEvent(event),
    id: event.id,
    label: event.patientTitle
  }));
}

function patientEventKeyForEvent(event: CanonicalTimelineEvent): NonNullable<PatientJourneyTimelineItem["eventKey"]> {
  if (event.patientSafeStatus === "ACTION_REQUIRED") {
    const text = `${event.eventType} ${event.title} ${event.description} ${event.patientTitle} ${event.patientDescription}`.toLowerCase();
    return text.includes("insurance") ? "insurance_requested" : "more_information_needed";
  }

  return patientEventKeyByMilestone[event.patientSafeStatus];
}

export function patientSignalFromMilestone(
  milestone: InquiryPatientMilestone,
  latestEvent?: CanonicalTimelineEvent
): PatientJourneySignal {
  if (milestone === "REQUEST_RECEIVED") return "new";
  if (milestone === "CLINIC_REVIEWING") return "contacted";
  if (milestone === "APPOINTMENT_OPTION_AVAILABLE") return "appointment_offered";
  if (milestone === "WAITING_FOR_PATIENT") return "reminder_sent";
  if (milestone === "BOOKED") return "booked";
  if (milestone === "COMPLETED") return "continuity_complete";
  if (latestEvent?.eventType.toLowerCase().includes("insurance")) return "insurance_requested";
  return "needs_more_info";
}
