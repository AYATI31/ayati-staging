import "server-only";

import { getSupabaseContinuitySnapshot } from "@/lib/supabase/continuity";
import type { Database } from "@/lib/supabase/database.types";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import type {
  ContinuityDecision,
  ContinuityDecisionSnapshot,
  ContinuityDecisionType,
  ContinuitySignal,
  ContinuitySignalSeverity,
  CoordinatorNote,
  InquiryAssignment,
  InquiryEvent,
  InquiryEventType
} from "@/types";

type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];
type ContinuityDecisionRow = Database["public"]["Tables"]["continuity_decisions"]["Row"];

type DecisionDraft = Omit<ContinuityDecision, "createdAt" | "id" | "updatedAt">;

export const continuityDecisionTypes = [
  "confidence_drop_risk",
  "booking_hesitation",
  "insurance_delay",
  "no_response_risk",
  "unclear_next_step",
  "follow_up_gap",
  "caregiver_dependency",
  "language_support_needed",
  "referral_loop_open",
  "appointment_readiness"
] as const satisfies readonly ContinuityDecisionType[];

const severityPriority = { high: 3, medium: 2, low: 1 } satisfies Record<ContinuitySignalSeverity, number>;
const selfPatientTerms = ["me", "myself", "self"];
const caregiverTerms = ["caregiver", "family", "father", "mother", "parent", "spouse", "husband", "wife", "son", "daughter"];
const nonProgressEvents = new Set<InquiryEventType>([
  "assignment_updated",
  "continuity_signal_generated",
  "follow_up_due",
  "missing_information_requested",
  "note_added",
  "patient_no_response",
  "reminder_sent",
  "status_changed"
]);

function mapDecision(row: ContinuityDecisionRow): ContinuityDecision {
  return {
    confidenceScore: Number(row.confidence_score),
    createdAt: row.created_at,
    decisionType: row.decision_type,
    evidenceSummary: row.evidence_summary,
    id: row.id,
    inquiryReference: row.inquiry_reference,
    reason: row.reason,
    recommendedNextAction: row.recommended_next_action,
    severity: row.severity,
    updatedAt: row.updated_at
  };
}

function optionalText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function normalized(value?: string | null) {
  return optionalText(value)?.toLowerCase() ?? "";
}

function hoursSince(value?: string | null) {
  if (!value) {
    return 0;
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return 0;
  }

  return Math.max(0, (Date.now() - date.getTime()) / 36e5);
}

function formatHours(hours: number) {
  if (hours < 1) {
    return "less than 1 hour";
  }

  if (hours < 48) {
    return `${Math.round(hours)} hours`;
  }

  return `${Math.round(hours / 24)} days`;
}

function latestEvent(events: InquiryEvent[], eventType: InquiryEventType) {
  return events
    .filter((event) => event.eventType === eventType)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())[0];
}

function hasEventAfter(events: InquiryEvent[], eventType: InquiryEventType, after?: string) {
  const afterTime = after ? new Date(after).getTime() : 0;

  return events.some((event) => {
    if (event.eventType !== eventType) {
      return false;
    }

    const eventTime = new Date(event.createdAt).getTime();
    return Number.isNaN(afterTime) || Number.isNaN(eventTime) ? true : eventTime >= afterTime;
  });
}

function hasProgressEventAfter(events: InquiryEvent[], after: string) {
  const afterTime = new Date(after).getTime();

  return events.some((event) => {
    const eventTime = new Date(event.createdAt).getTime();

    if (Number.isNaN(afterTime) || Number.isNaN(eventTime) || eventTime < afterTime) {
      return false;
    }

    return !nonProgressEvents.has(event.eventType);
  });
}

function containsAny(value: string, terms: string[]) {
  return terms.some((term) => value.includes(term));
}

function signalByType(signals: ContinuitySignal[], signalType: ContinuitySignal["signalType"]) {
  return signals.find((signal) => signal.signalType === signalType);
}

function confidenceBase(severity: ContinuitySignalSeverity) {
  if (severity === "high") return 0.62;
  if (severity === "medium") return 0.74;
  return 0.86;
}

function clampConfidence(value: number) {
  return Math.min(0.96, Math.max(0.35, Number(value.toFixed(4))));
}

function decision({
  confidenceScore,
  decisionType,
  evidenceSummary,
  inquiryReference,
  reason,
  recommendedNextAction,
  severity
}: {
  confidenceScore?: number;
  decisionType: ContinuityDecisionType;
  evidenceSummary: string;
  inquiryReference: string;
  reason: string;
  recommendedNextAction: string;
  severity: ContinuitySignalSeverity;
}): DecisionDraft {
  return {
    confidenceScore: confidenceScore ?? confidenceBase(severity),
    decisionType,
    evidenceSummary,
    inquiryReference,
    reason,
    recommendedNextAction,
    severity
  };
}

function sortDecisions(decisions: ContinuityDecision[]) {
  return [...decisions].sort((a, b) => {
    const severityDifference = severityPriority[b.severity] - severityPriority[a.severity];

    if (severityDifference !== 0) {
      return severityDifference;
    }

    const confidenceDifference = a.confidenceScore - b.confidenceScore;

    if (confidenceDifference !== 0) {
      return confidenceDifference;
    }

    return new Date(b.updatedAt).getTime() - new Date(a.updatedAt).getTime();
  });
}

function applyGlobalConfidencePenalty(drafts: DecisionDraft[], signals: ContinuitySignal[]) {
  const highSignalCount = signals.filter((signal) => signal.severity === "high").length;
  const riskCount = drafts.filter((draft) => draft.severity === "high" || draft.severity === "medium").length;
  const penalty = Math.min(0.25, Math.max(0, riskCount - 1) * 0.04 + highSignalCount * 0.03);

  return drafts.map((draft) => ({
    ...draft,
    confidenceScore: clampConfidence(draft.confidenceScore - penalty)
  }));
}

function getOverallConfidence(decisions: ContinuityDecision[]) {
  if (decisions.length === 0) {
    return 0.92;
  }

  return clampConfidence(Math.min(...decisions.map((decisionItem) => decisionItem.confidenceScore)));
}

function buildDecisionSnapshot({
  decisions,
  inquiryReference,
  persisted,
  reason
}: {
  decisions: ContinuityDecision[];
  inquiryReference: string;
  persisted: boolean;
  reason?: string;
}): ContinuityDecisionSnapshot {
  const ordered = sortDecisions(decisions);
  const topDecision = ordered[0];

  return {
    confidenceScore: getOverallConfidence(ordered),
    decisions: ordered,
    inquiryReference,
    persisted,
    reason,
    recommendedNextAction:
      topDecision?.recommendedNextAction ??
      (persisted
        ? "No current operational decision requires action. Continue monitoring the inquiry timeline."
        : "Connect Supabase before using the continuity decision engine."),
    topDecision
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

async function readStoredDecisions(reference: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("continuity_decisions")
    .select("*")
    .eq("inquiry_reference", reference)
    .order("updated_at", { ascending: false });

  if (error) {
    throw error;
  }

  return (data ?? []).map(mapDecision);
}

function generateDecisionDrafts({
  assignment,
  events,
  inquiry,
  notes,
  signals
}: {
  assignment?: InquiryAssignment;
  events: InquiryEvent[];
  inquiry: InquiryRow;
  notes: CoordinatorNote[];
  signals: ContinuitySignal[];
}) {
  const drafts: DecisionDraft[] = [];
  const reference = inquiry.public_reference;
  const isClosed = inquiry.status === "closed";
  const insuranceRequested = latestEvent(events, "insurance_requested");
  const appointmentOffered = latestEvent(events, "appointment_offered");
  const appointmentBooked = latestEvent(events, "appointment_booked");
  const reminderSent = latestEvent(events, "reminder_sent");
  const followUpDue = latestEvent(events, "follow_up_due");
  const referralSent = latestEvent(events, "referral_sent");
  const noteText = notes.map((note) => note.note).join(" ").toLowerCase();
  const patientFor = normalized(inquiry.patient_for);
  const preferredLanguage = optionalText(inquiry.preferred_language_text);
  const languageIsNotEnglish = Boolean(preferredLanguage && preferredLanguage.toLowerCase() !== "english");

  if (reminderSent && hoursSince(reminderSent.createdAt) >= 72 && !hasProgressEventAfter(events, reminderSent.createdAt) && !isClosed) {
    drafts.push(
      decision({
        decisionType: "no_response_risk",
        evidenceSummary: `Reminder sent ${formatHours(hoursSince(reminderSent.createdAt))} ago with no recorded progress event after it.`,
        inquiryReference: reference,
        reason: "Patient response is not visible after the reminder window.",
        recommendedNextAction: "Call once, send one clear follow-up message, then document reachable, not reachable, or booked.",
        severity: inquiry.urgency === "urgent" ? "high" : "medium"
      })
    );
  }

  if (
    insuranceRequested &&
    hoursSince(insuranceRequested.createdAt) >= 48 &&
    !hasEventAfter(events, "insurance_confirmed", insuranceRequested.createdAt) &&
    !isClosed
  ) {
    drafts.push(
      decision({
        decisionType: "insurance_delay",
        evidenceSummary: `Insurance was requested ${formatHours(hoursSince(insuranceRequested.createdAt))} ago and no confirmation event is recorded.`,
        inquiryReference: reference,
        reason: "Insurance/payment clarity is delaying the booking path.",
        recommendedNextAction: "Ask for insurance card/network or confirm self-pay, then update the assignment state.",
        severity: inquiry.urgency === "urgent" ? "high" : "medium"
      })
    );
  }

  if (
    appointmentOffered &&
    hoursSince(appointmentOffered.createdAt) >= 48 &&
    !hasEventAfter(events, "appointment_booked", appointmentOffered.createdAt) &&
    !isClosed
  ) {
    drafts.push(
      decision({
        decisionType: "booking_hesitation",
        evidenceSummary: `Appointment was offered ${formatHours(hoursSince(appointmentOffered.createdAt))} ago with no booking event after it.`,
        inquiryReference: reference,
        reason: "The patient may be uncertain, unavailable, or blocked before booking.",
        recommendedNextAction: "Offer two concrete slot options and ask what is stopping the patient from confirming.",
        severity: "medium"
      })
    );
  }

  if (
    followUpDue &&
    !hasEventAfter(events, "follow_up_completed", followUpDue.createdAt) &&
    !hasEventAfter(events, "journey_completed", followUpDue.createdAt) &&
    !isClosed
  ) {
    drafts.push(
      decision({
        decisionType: "follow_up_gap",
        evidenceSummary: `Follow-up due event exists from ${formatHours(hoursSince(followUpDue.createdAt))} ago with no completion event after it.`,
        inquiryReference: reference,
        reason: "Follow-up ownership is open and may be missed.",
        recommendedNextAction: "Complete the follow-up or record why it is no longer required.",
        severity: hoursSince(followUpDue.createdAt) >= 24 ? "medium" : "low"
      })
    );
  }

  if (
    signalByType(signals, "caregiver_dependency") ||
    containsAny(noteText, caregiverTerms) ||
    (patientFor && !selfPatientTerms.includes(patientFor))
  ) {
    drafts.push(
      decision({
        decisionType: "caregiver_dependency",
        evidenceSummary: "Inquiry context or coordinator notes mention a caregiver, family member, parent, spouse, or non-self patient.",
        inquiryReference: reference,
        reason: "The communication owner and patient consent path may need clarification.",
        recommendedNextAction: "Confirm who should receive updates, who can book, and whether patient consent is required.",
        severity: "medium"
      })
    );
  }

  if (
    (languageIsNotEnglish || signalByType(signals, "language_barrier")) &&
    !hasEventAfter(events, "language_support_confirmed", inquiry.created_at) &&
    !isClosed
  ) {
    drafts.push(
      decision({
        decisionType: "language_support_needed",
        evidenceSummary: preferredLanguage
          ? `Patient requested ${preferredLanguage}; no language support confirmation event is recorded.`
          : "A language barrier signal exists without a language support confirmation event.",
        inquiryReference: reference,
        reason: "Language support is not yet operationally confirmed.",
        recommendedNextAction: "Assign a matching language speaker or prepare translated call notes before the next contact.",
        severity: inquiry.urgency === "urgent" ? "high" : "medium"
      })
    );
  }

  if (
    appointmentBooked &&
    !hasEventAfter(events, "prep_checklist_completed", appointmentBooked.createdAt) &&
    !hasEventAfter(events, "reminder_sent", appointmentBooked.createdAt) &&
    !hasEventAfter(events, "journey_started", appointmentBooked.createdAt) &&
    !isClosed
  ) {
    drafts.push(
      decision({
        decisionType: "appointment_readiness",
        evidenceSummary: "Appointment is booked, but no preparation checklist, reminder, or journey-start event is recorded after booking.",
        inquiryReference: reference,
        reason: "The patient may not be fully prepared for the visit.",
        recommendedNextAction: "Send preparation instructions, confirm documents/payment expectations, and record readiness.",
        severity: "medium"
      })
    );
  }

  if (
    (referralSent && !hasEventAfter(events, "referral_loop_closed", referralSent.createdAt)) ||
    (inquiry.status === "not_suitable" && Boolean(optionalText(inquiry.reason_if_not_booked)))
  ) {
    drafts.push(
      decision({
        decisionType: "referral_loop_open",
        evidenceSummary: referralSent
          ? "Referral event exists without a matching referral loop closure event."
          : "Inquiry was marked not suitable with a reason, but no referral closure is visible.",
        inquiryReference: reference,
        reason: "The patient may need a clearer next care starting point outside this clinic.",
        recommendedNextAction: "Document the redirected pathway or close the referral loop with a clear non-clinical reason.",
        severity: "medium"
      })
    );
  }

  if (
    signalByType(signals, "unclear_next_step") ||
    ((inquiry.status === "new" || inquiry.status === "needs_more_info") &&
      !appointmentOffered &&
      !appointmentBooked &&
      !insuranceRequested &&
      !latestEvent(events, "coordinator_called"))
  ) {
    drafts.push(
      decision({
        decisionType: "unclear_next_step",
        evidenceSummary: assignment
          ? `Current assignment state is ${assignment.currentState}; no clear next booking action is visible.`
          : "No assignment or clear next booking action is visible.",
        inquiryReference: reference,
        reason: "The patient journey lacks one clear operational next step.",
        recommendedNextAction: "Choose one action: call, request missing information, offer an appointment, or redirect with a documented reason.",
        severity: inquiry.urgency === "urgent" ? "high" : "medium"
      })
    );
  }

  const riskFactorCount = drafts.filter((draft) => draft.severity === "high" || draft.severity === "medium").length;
  const activeSignalCount = signals.filter((signal) => signal.severity === "high" || signal.severity === "medium").length;

  if (riskFactorCount >= 2 || activeSignalCount >= 2) {
    drafts.push(
      decision({
        decisionType: "confidence_drop_risk",
        evidenceSummary: `${riskFactorCount} active decision risk(s) and ${activeSignalCount} medium/high continuity signal(s) are visible.`,
        inquiryReference: reference,
        reason: "Multiple operational risks are reducing confidence that the patient journey will progress smoothly.",
        recommendedNextAction: "Escalate ownership, agree the next contact attempt, and resolve the highest-risk blocker first.",
        severity: riskFactorCount >= 3 || activeSignalCount >= 3 ? "high" : "medium"
      })
    );
  }

  return applyGlobalConfidencePenalty(drafts, signals);
}

export async function getSupabaseContinuityDecisions(reference: string): Promise<ContinuityDecisionSnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return buildDecisionSnapshot({
      decisions: [],
      inquiryReference: reference,
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    });
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return buildDecisionSnapshot({
      decisions: [],
      inquiryReference: reference,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    });
  }

  const decisions = await readStoredDecisions(reference);

  return buildDecisionSnapshot({
    decisions,
    inquiryReference: reference,
    persisted: true
  });
}

export async function recalculateSupabaseContinuityDecisions(reference: string): Promise<ContinuityDecisionSnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return buildDecisionSnapshot({
      decisions: [],
      inquiryReference: reference,
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    });
  }

  const inquiry = await readInquiry(reference);

  if (!inquiry) {
    return buildDecisionSnapshot({
      decisions: [],
      inquiryReference: reference,
      persisted: false,
      reason: "Inquiry reference was not found in Supabase."
    });
  }

  const continuitySnapshot = await getSupabaseContinuitySnapshot(reference);

  if (!continuitySnapshot.persisted) {
    return buildDecisionSnapshot({
      decisions: [],
      inquiryReference: reference,
      persisted: false,
      reason: continuitySnapshot.reason ?? "Continuity intelligence is not available."
    });
  }

  const generatedDecisions = generateDecisionDrafts({
    assignment: continuitySnapshot.assignment,
    events: continuitySnapshot.events,
    inquiry,
    notes: continuitySnapshot.notes,
    signals: continuitySnapshot.signals
  });
  const supabase = createSupabaseAdminClient();
  const { data: existingRows, error: existingError } = await supabase
    .from("continuity_decisions")
    .select("*")
    .eq("inquiry_reference", reference);

  if (existingError) {
    throw existingError;
  }

  const generatedTypes = new Set(generatedDecisions.map((decisionItem) => decisionItem.decisionType));
  const staleIds = (existingRows ?? [])
    .filter((decisionItem) => !generatedTypes.has(decisionItem.decision_type))
    .map((decisionItem) => decisionItem.id);

  if (staleIds.length > 0) {
    const { error: deleteError } = await supabase.from("continuity_decisions").delete().in("id", staleIds);

    if (deleteError) {
      throw deleteError;
    }
  }

  if (generatedDecisions.length > 0) {
    const { error: upsertError } = await supabase
      .from("continuity_decisions")
      .upsert(
        generatedDecisions.map((decisionItem) => ({
          confidence_score: decisionItem.confidenceScore,
          decision_type: decisionItem.decisionType,
          evidence_summary: decisionItem.evidenceSummary,
          inquiry_reference: decisionItem.inquiryReference,
          reason: decisionItem.reason,
          recommended_next_action: decisionItem.recommendedNextAction,
          severity: decisionItem.severity,
          updated_at: new Date().toISOString()
        })),
        { onConflict: "inquiry_reference,decision_type" }
      );

    if (upsertError) {
      throw upsertError;
    }
  }

  const decisions = await readStoredDecisions(reference);

  return buildDecisionSnapshot({
    decisions,
    inquiryReference: reference,
    persisted: true
  });
}

export function isContinuityDecisionType(value: unknown): value is ContinuityDecisionType {
  return typeof value === "string" && continuityDecisionTypes.includes(value as ContinuityDecisionType);
}
