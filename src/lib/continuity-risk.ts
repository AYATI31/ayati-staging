import "server-only";

import { deriveAssignmentDue } from "@/lib/assignment-due";
import { getCanonicalInquiryTimeline } from "@/lib/inquiry-timeline";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import { getSupabaseContinuitySnapshot } from "@/lib/supabase/continuity";
import { inquiryStatusFromDatabase } from "@/lib/inquiry-status";
import type { CanonicalTimelineEvent, Inquiry, OperationalRiskSignal } from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];

const responseTargetsMinutes: Record<InquiryRow["urgency"], number> = {
  routine: 240,
  soon: 60,
  urgent: 15
};

function hoursSince(value?: string | null) {
  if (!value) return 0;

  const time = new Date(value).getTime();

  if (Number.isNaN(time)) return 0;

  return Math.max(0, (Date.now() - time) / 36e5);
}

function formatAge(hours: number) {
  if (hours < 1) return `${Math.max(1, Math.round(hours * 60))}m`;
  if (hours < 48) return `${Math.round(hours)}h`;
  return `${Math.round(hours / 24)}d`;
}

function latest(events: CanonicalTimelineEvent[], predicate: (event: CanonicalTimelineEvent) => boolean) {
  return events
    .filter(predicate)
    .sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0];
}

function count(events: CanonicalTimelineEvent[], predicate: (event: CanonicalTimelineEvent) => boolean) {
  return events.filter(predicate).length;
}

function hasAfter(events: CanonicalTimelineEvent[], after: string, predicate: (event: CanonicalTimelineEvent) => boolean) {
  const afterTime = new Date(after).getTime();

  return events.some((event) => {
    const eventTime = new Date(event.occurredAt).getTime();
    return !Number.isNaN(eventTime) && !Number.isNaN(afterTime) && eventTime > afterTime && predicate(event);
  });
}

function mapInquiry(row: InquiryRow): Inquiry {
  return {
    accessibilityNeeds: row.accessibility_needs ?? undefined,
    budgetPreference: row.budget_preference ?? undefined,
    clinicId: row.clinic_id ?? undefined,
    clinicSlug: row.clinic_slug ?? "not-sure-yet",
    confusionReason: row.confusion_reason ?? undefined,
    contact: row.contact_value,
    createdAt: row.created_at,
    hasReports: row.has_reports ?? undefined,
    id: row.public_reference,
    insuranceProvider: row.insurance_provider_text ?? undefined,
    patientFor: row.patient_for ?? undefined,
    patientName: row.patient_name,
    preferredLanguage: row.preferred_language_text,
    reasonIfNotBooked: row.reason_if_not_booked ?? undefined,
    serviceInterest: row.service_interest,
    status: inquiryStatusFromDatabase[row.status],
    summary: row.summary,
    timeToFirstResponseMinutes: row.time_to_first_response_minutes ?? undefined,
    urgency: row.urgency === "urgent" ? "Urgent" : row.urgency === "soon" ? "Soon" : "Routine"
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

function signal(input: Omit<OperationalRiskSignal, "patientVisible">): OperationalRiskSignal {
  return {
    ...input,
    patientVisible: false
  };
}

export async function getOperationalRiskSignals(reference: string) {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      inquiryReference: reference,
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      signals: [] as OperationalRiskSignal[]
    };
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return {
      inquiryReference: reference,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase.",
      signals: [] as OperationalRiskSignal[]
    };
  }

  const [timeline, continuity] = await Promise.all([
    getCanonicalInquiryTimeline(reference),
    getSupabaseContinuitySnapshot(reference)
  ]);
  const events = timeline.clinic;
  const risks: OperationalRiskSignal[] = [];
  const inquiryAgeHours = hoursSince(inquiry.created_at);
  const targetHours = responseTargetsMinutes[inquiry.urgency] / 60;
  const coordinatorAction = latest(
    events,
    (event) => event.sourceTable === "inquiry_events" && event.eventType !== "inquiry_created" && event.eventType !== "assignment_updated"
  );
  const currentPatient = timeline.currentPatientMilestone;
  const isClosed = timeline.currentClinicMilestone === "CLOSED";

  if (!isClosed && !coordinatorAction && inquiryAgeHours > targetHours) {
    risks.push(
      signal({
        code: "first_contact_overdue",
        description: "The inquiry is still waiting for a documented coordinator action.",
        evidence: [`Inquiry created ${formatAge(inquiryAgeHours)} ago.`, "No coordinator action recorded yet."],
        level: inquiry.urgency === "urgent" ? "high" : "medium",
        title: "First contact overdue"
      })
    );
  }

  const actionRequired = latest(events, (event) => event.patientSafeStatus === "ACTION_REQUIRED" || event.patientSafeStatus === "WAITING_FOR_PATIENT");

  if (
    actionRequired &&
    !isClosed &&
    (currentPatient === "ACTION_REQUIRED" || currentPatient === "WAITING_FOR_PATIENT") &&
    hoursSince(actionRequired.occurredAt) >= 12 &&
    !hasAfter(events, actionRequired.occurredAt, (event) => event.patientSafeStatus === "BOOKED" || event.patientSafeStatus === "COMPLETED")
  ) {
    risks.push(
      signal({
        code: "patient_response_delay",
        description: "The inquiry is waiting on patient-side information or response.",
        evidence: [`${actionRequired.patientTitle} happened ${formatAge(hoursSince(actionRequired.occurredAt))} ago.`, "No booked or completed event recorded."],
        level: "medium",
        title: "Patient response delay"
      })
    );
  }

  const appointmentOffered = latest(events, (event) => event.patientSafeStatus === "APPOINTMENT_OPTION_AVAILABLE");

  if (
    appointmentOffered &&
    !isClosed &&
    hoursSince(appointmentOffered.occurredAt) >= 24 &&
    !hasAfter(events, appointmentOffered.occurredAt, (event) => event.patientSafeStatus === "BOOKED" || event.patientSafeStatus === "COMPLETED")
  ) {
    risks.push(
      signal({
        code: "booking_stall",
        description: "An appointment option exists but has not turned into a booking.",
        evidence: [`Appointment offered ${formatAge(hoursSince(appointmentOffered.occurredAt))} ago.`, "No booking confirmation event found."],
        level: "medium",
        title: "Booking stall"
      })
    );
  }

  const assignmentDue = deriveAssignmentDue({
    assignment: continuity.assignment,
    inquiry: mapInquiry(inquiry),
    timeline: events
  });

  if (assignmentDue.status === "overdue") {
    risks.push(
      signal({
        code: "assignment_overdue",
        description: "The assigned operational due point has passed.",
        evidence: [assignmentDue.relativeLabel, `Assignment due source: ${assignmentDue.source}.`],
        level: "high",
        title: "Assignment overdue"
      })
    );
  }

  const reminderCount = count(events, (event) => event.eventType === "reminder_sent");
  const latestReminder = latest(events, (event) => event.eventType === "reminder_sent");

  if (
    reminderCount >= 2 &&
    latestReminder &&
    !hasAfter(events, latestReminder.occurredAt, (event) => event.patientSafeStatus === "BOOKED" || event.patientSafeStatus === "COMPLETED")
  ) {
    risks.push(
      signal({
        code: "repeat_followup_without_progress",
        description: "Multiple reminders have been sent without a clear booking or completion outcome.",
        evidence: [`${reminderCount} reminders sent.`, "No booking outcome recorded."],
        level: "medium",
        title: "Repeated follow-up without progress"
      })
    );
  }

  return {
    assignmentDue,
    inquiryReference: reference,
    persisted: true,
    signals: risks
  };
}
