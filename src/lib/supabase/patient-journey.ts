import "server-only";

import {
  getCanonicalInquiryTimeline,
  patientSignalFromMilestone,
  timelineToPatientJourneyItems
} from "@/lib/inquiry-timeline";
import { dedupePatientTimeline } from "@/lib/journey-state";
import type { Database } from "@/lib/supabase/database.types";
import { getPatientCareActionSummaryByInquiryReference } from "@/lib/supabase/care-actions";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import {
  formatPatientJourney,
  inferPatientJourneyLocale,
  type PatientJourneyFormatInput
} from "@/lib/patient-journey/formatPatientJourney";
import type {
  CanonicalTimelineEvent,
  PatientCareActionSummary,
  PatientJourneySignal,
  PatientJourneySnapshot,
  PatientJourneyTimelineItem
} from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];
type JourneyRow = Database["public"]["Tables"]["journeys"]["Row"];
type JourneyEventRow = Database["public"]["Tables"]["journey_events"]["Row"];

const disclaimer =
  "AYATI helps coordinate healthcare next steps. It does not provide medical advice, diagnosis, treatment, emergency triage, or replace licensed healthcare professionals.";

function normalizePhone(value?: string | null) {
  return (value ?? "").replace(/\D/g, "");
}

function toUrgency(value: InquiryRow["urgency"]) {
  if (value === "urgent") return "Urgent";
  if (value === "soon") return "Soon";
  return "Routine";
}

function fallbackClinicName(inquiry: InquiryRow) {
  return inquiry.clinic_slug
    ? inquiry.clinic_slug.replaceAll("-", " ").replace(/\b\w/g, (character) => character.toUpperCase())
    : "Selected clinic";
}

function latestByTime(events: CanonicalTimelineEvent[]) {
  return [...events].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
}

async function readClinicName(inquiry: InquiryRow) {
  if (!inquiry.clinic_id && !inquiry.clinic_slug) {
    return "Clinic not selected yet";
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
    return fallbackClinicName(inquiry);
  }

  return data?.name ?? fallbackClinicName(inquiry);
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

async function readPreVisitForm(inquiryId: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("pre_visit_forms")
    .select("*")
    .eq("inquiry_id", inquiryId)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

async function readCanonicalJourney(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data: journey, error: journeyError } = await supabase
    .from("journeys")
    .select("*")
    .eq("public_reference", reference)
    .maybeSingle();

  if (journeyError) throw journeyError;
  if (!journey) return null;

  const { data: events, error: eventsError } = await supabase
    .from("journey_events")
    .select("*")
    .eq("journey_id", journey.id)
    .eq("patient_visible", true)
    .order("created_at", { ascending: true });

  if (eventsError) throw eventsError;
  return { events: events ?? [], journey };
}

function eventPayload(row: JourneyEventRow) {
  return row.payload && typeof row.payload === "object" && !Array.isArray(row.payload)
    ? row.payload as Record<string, unknown>
    : {};
}

function patientEventCopy(row: JourneyEventRow, clinicName: string): PatientJourneyTimelineItem {
  const payload = eventPayload(row);
  const requirementType = payload.requirement_type;
  const copyByType: Record<string, Pick<PatientJourneyTimelineItem, "description" | "eventKey" | "label">> = {
    ALTERNATE_APPOINTMENT_OFFERED: {
      description: row.patient_copy_en || "A new appointment option is ready for confirmation.",
      eventKey: "appointment_offered",
      label: "New appointment offered"
    },
    APPOINTMENT_CONFIRMED: {
      description: row.patient_copy_en || "Your appointment is confirmed.",
      eventKey: "appointment_booked",
      label: "Appointment confirmed"
    },
    APPOINTMENT_OFFERED: {
      description: row.patient_copy_en || "An appointment is ready for confirmation.",
      eventKey: "appointment_offered",
      label: "Appointment offered"
    },
    CARE_COMPLETED: {
      description: row.patient_copy_en || "This care step is complete.",
      eventKey: "care_step_completed",
      label: "Care step completed"
    },
    CLINIC_REVIEW_STARTED: {
      description: row.patient_copy_en || `${clinicName} is reviewing your request.`,
      eventKey: "clinic_reviewed",
      label: "Clinic reviewing"
    },
    INFORMATION_PROVIDED: {
      description: row.patient_copy_en || "The requested information was received.",
      eventKey: "clinic_reviewed",
      label: "Information received"
    },
    INFORMATION_REQUESTED: {
      description: row.patient_copy_en || "The clinic needs more information to continue.",
      eventKey: requirementType === "insurance" ? "insurance_requested" : "more_information_needed",
      label: requirementType === "insurance" ? "Insurance information requested" : "Information requested"
    },
    INQUIRY_CREATED: {
      description: row.patient_copy_en || `${clinicName} received your request.`,
      eventKey: "request_received",
      label: "Request received"
    },
    REMINDER_SENT: {
      description: row.patient_copy_en || "The clinic sent a reminder.",
      eventKey: "reminder_sent",
      label: "Reminder sent"
    }
  };
  const copy = copyByType[row.event_type] ?? {
    description: row.patient_copy_en || "Your journey moved forward.",
    label: "Journey updated"
  };

  return { createdAt: row.created_at, id: row.id, ...copy };
}

function signalFromJourney(journey: JourneyRow, careAction?: PatientCareActionSummary): PatientJourneySignal {
  if (journey.current_stage === "care_completed") return "closed";
  if (journey.current_stage === "appointment_confirmed") return "booked";

  const action = careAction?.current;
  if (action && ["patient", "caregiver"].includes(action.responsibleParty)) {
    if (journey.current_stage === "appointment_offered" || action.actionType === "appointment") return "appointment_offered";
    if (action.actionType === "insurance") return "insurance_requested";
    return "needs_more_info";
  }

  if (journey.current_stage === "appointment_offered") return "appointment_offered";
  if (journey.current_stage === "reviewing") return "contacted";
  return "new";
}

export async function validatePatientInquiryAccess({
  phone,
  reference
}: {
  phone: string;
  reference: string;
}) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      verified: false
    };
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return {
      persisted: true,
      reason: "Inquiry reference or phone number did not match.",
      verified: false
    };
  }

  const requestedPhone = normalizePhone(phone);
  const storedPhone = normalizePhone(inquiry.contact_value);

  return {
    persisted: true,
    reason: requestedPhone && storedPhone && requestedPhone === storedPhone ? undefined : "Inquiry reference or phone number did not match.",
    verified: Boolean(requestedPhone && storedPhone && requestedPhone === storedPhone)
  };
}

export async function getPatientInquiryJourney(
  reference: string,
  options: { locale?: PatientJourneyFormatInput["locale"] } = {}
): Promise<PatientJourneySnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      clinicName: "Clinic not available",
      currentStatus: "Your request status is not available.",
      mainConcern: "Not available",
      nextBestPatientAction: "Try again later.",
      patientName: "Patient",
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      reference,
      reassuranceCopy: "AYATI could not connect to the live inquiry system.",
      timeline: []
    };
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return {
      clinicName: "Clinic not available",
      currentStatus: "Inquiry not found.",
      mainConcern: "Not available",
      nextBestPatientAction: "Check your inquiry reference and phone number.",
      patientName: "Patient",
      persisted: false,
      reason: "Inquiry reference was not found.",
      reference,
      reassuranceCopy: "AYATI could not find a live inquiry for this reference.",
      timeline: []
    };
  }

  const [clinicName, preVisitForm, canonicalJourney, canonicalTimeline, careAction] = await Promise.all([
    readClinicName(inquiry),
    readPreVisitForm(inquiry.id),
    readCanonicalJourney(reference),
    getCanonicalInquiryTimeline(reference),
    getPatientCareActionSummaryByInquiryReference(reference)
  ]);
  const canonicalPatientTimeline = canonicalJourney
    ? dedupePatientTimeline(canonicalJourney.events.map((event) => patientEventCopy(event, clinicName)))
    : [];
  const patientTimeline = canonicalPatientTimeline.length
    ? canonicalPatientTimeline
    : timelineToPatientJourneyItems(canonicalTimeline.patient);
  const latestPatientEvent = latestByTime(canonicalTimeline.patient);
  const signal = canonicalJourney
    ? signalFromJourney(canonicalJourney.journey, careAction)
    : patientSignalFromMilestone(canonicalTimeline.currentPatientMilestone, latestPatientEvent);
  const locale = options.locale ?? inferPatientJourneyLocale(inquiry.preferred_language_text);
  const confidence = formatPatientJourney({
    clinicName,
    locale,
    reference,
    signal,
    timeline: patientTimeline
  });

  return {
    careAction,
    confidence,
    clinicName,
    currentStatus: confidence.headline,
    mainConcern: preVisitForm?.concern ?? inquiry.service_interest,
    nextBestPatientAction: confidence.nextAction,
    patientName: inquiry.patient_name,
    persisted: true,
    preferredLanguage: inquiry.preferred_language_text,
    reference,
    reassuranceCopy: confidence.reassuranceCopy,
    serviceInterest: inquiry.service_interest,
    timeline: confidence.patientSafeTimeline,
    urgency: toUrgency(inquiry.urgency)
  };
}

export function getPatientJourneyDisclaimer() {
  return disclaimer;
}
