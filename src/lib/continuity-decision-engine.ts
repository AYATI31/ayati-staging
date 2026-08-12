import "server-only";

import { getCanonicalInquiryTimeline } from "@/lib/inquiry-timeline";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import type { CanonicalTimelineEvent, OperationalContinuityDecision, OperationalDecisionSnapshot } from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];

function optionalText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function hoursSince(value?: string | null) {
  if (!value) return 0;

  const time = new Date(value).getTime();

  if (Number.isNaN(time)) return 0;

  return Math.max(0, (Date.now() - time) / 36e5);
}

function latest(events: CanonicalTimelineEvent[], predicate: (event: CanonicalTimelineEvent) => boolean) {
  return events
    .filter(predicate)
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
}

function decision(input: OperationalContinuityDecision): OperationalContinuityDecision {
  return input;
}

function emptyDecision(reference: string, persisted: boolean, reason?: string): OperationalDecisionSnapshot {
  return {
    confidence: "low",
    description: reason ?? "No operational decision is available.",
    evidence: reason ? [reason] : ["No inquiry context was available."],
    inquiryReference: reference,
    persisted,
    recommendation: "no_action",
    requiresHumanReview: true,
    title: "Decision unavailable",
    reason
  };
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
    return null;
  }

  return data;
}

function paymentSuggestsInsurance(inquiry: InquiryRow) {
  const insurance = optionalText(inquiry.insurance_provider_text)?.toLowerCase();
  return Boolean(insurance && !["cash", "cash/self-pay", "self-pay", "not stated", "not sure yet"].includes(insurance));
}

function enoughNonClinicalContext(inquiry: InquiryRow) {
  return Boolean(optionalText(inquiry.service_interest) && optionalText(inquiry.preferred_language_text) && optionalText(inquiry.contact_value));
}

function buildDecision(inquiry: InquiryRow, events: CanonicalTimelineEvent[]): OperationalContinuityDecision {
  const coordinatorAction = latest(
    events,
    (event) => event.sourceTable === "inquiry_events" && event.eventType !== "inquiry_created" && event.eventType !== "assignment_updated"
  );
  const appointmentOffered = latest(events, (event) => event.patientSafeStatus === "APPOINTMENT_OPTION_AVAILABLE");
  const appointmentBooked = latest(events, (event) => event.patientSafeStatus === "BOOKED");
  const completed = latest(events, (event) => event.patientSafeStatus === "COMPLETED");
  const insuranceRequested = latest(events, (event) => event.eventType === "insurance_requested" || event.patientTitle.includes("Insurance"));
  const insuranceConfirmed = latest(events, (event) => event.eventType === "insurance_confirmed");
  const actionPending = latest(events, (event) => event.patientSafeStatus === "ACTION_REQUIRED" || event.patientSafeStatus === "WAITING_FOR_PATIENT");

  if (inquiry.status === "new" && !coordinatorAction) {
    return decision({
      confidence: "high",
      description: "Start the operational review before asking the patient for more steps.",
      evidence: ["Inquiry is still in NEW state.", "No coordinator action recorded."],
      recommendation: "review_inquiry",
      requiresHumanReview: true,
      title: "Review inquiry first"
    });
  }

  if (paymentSuggestsInsurance(inquiry) && !insuranceConfirmed && !appointmentBooked && (!insuranceRequested || inquiry.status === "needs_more_info")) {
    return decision({
      confidence: "high",
      description: "Resolve insurance or self-pay clarity before pushing the patient toward booking.",
      evidence: ["Insurance context is selected or expected.", "No insurance confirmation or uploaded details found."],
      recommendation: "request_insurance",
      requiresHumanReview: true,
      title: "Request insurance information"
    });
  }

  if (actionPending && hoursSince(actionPending.occurredAt) >= 12 && !appointmentBooked && !completed) {
    return decision({
      confidence: "medium",
      description: "Follow up once with a clear operational prompt and document the outcome.",
      evidence: ["Patient action required is still open.", `No progress recorded for ${Math.round(hoursSince(actionPending.occurredAt))}h.`],
      recommendation: "send_reminder",
      requiresHumanReview: true,
      title: "Send a reminder"
    });
  }

  if (enoughNonClinicalContext(inquiry) && !appointmentOffered && !appointmentBooked && !completed) {
    return decision({
      confidence: "medium",
      description: "The inquiry has enough non-clinical context to offer a concrete appointment option.",
      evidence: ["Concern, language, and contact context are present.", "No appointment_offered event recorded."],
      recommendation: "offer_appointment",
      requiresHumanReview: true,
      title: "Offer appointment option"
    });
  }

  if (appointmentBooked && !completed) {
    return decision({
      confidence: "medium",
      description: "Close the operational continuity loop after confirming preparation and next ownership.",
      evidence: ["Appointment booked event exists.", "Loop has not been marked completed."],
      recommendation: "complete_continuity_loop",
      requiresHumanReview: true,
      title: "Complete continuity loop"
    });
  }

  if (appointmentOffered && !appointmentBooked && !completed) {
    return decision({
      confidence: "medium",
      description: "The appointment offer is open; confirm whether the patient accepted, needs another slot, or is blocked.",
      evidence: ["Appointment option was offered.", "No appointment booked event recorded."],
      recommendation: "send_reminder",
      requiresHumanReview: true,
      title: "Confirm appointment response"
    });
  }

  return decision({
    confidence: "high",
    description: "No outstanding operational blocker is visible from the current timeline.",
    evidence: ["No outstanding operational blockers detected.", "No patient-visible action is currently stale."],
    recommendation: "no_action",
    requiresHumanReview: false,
    title: "No action needed right now"
  });
}

export async function getOperationalContinuityDecision(reference: string): Promise<OperationalDecisionSnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return emptyDecision(reference, false, "Supabase server environment variables are not configured.");
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return emptyDecision(reference, false, "Inquiry reference was not found in Supabase.");
  }

  await readPreVisitForm(inquiry.id);
  const timeline = await getCanonicalInquiryTimeline(reference);
  const nextDecision = buildDecision(inquiry, timeline.clinic);

  return {
    ...nextDecision,
    inquiryReference: reference,
    persisted: true
  };
}
