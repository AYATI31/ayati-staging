import type {
  JourneyMilestoneState,
  JourneyStatus,
  InquiryPatientMilestone,
  PatientConfidenceRailStage,
  PatientJourneyLocale,
  PatientJourneySignal,
  PatientJourneyTimelineItem
} from "@/types";
import { journeyCopy } from "@/lib/i18n/journey";

export type { JourneyStatus } from "@/types";

export const coreMilestoneOrder: JourneyStatus[] = ["RECEIVED", "REVIEWING", "BOOKED", "VISIT_COMPLETED", "CLOSED"];

export const fullMilestoneOrder: JourneyStatus[] = [
  "RECEIVED",
  "REVIEWING",
  "ACTION_REQUIRED",
  "BOOKED",
  "VISIT_COMPLETED",
  "FOLLOW_UP",
  "CLOSED"
];

export const inquiryPatientMilestoneOrder: InquiryPatientMilestone[] = [
  "REQUEST_RECEIVED",
  "CLINIC_REVIEWING",
  "ACTION_REQUIRED",
  "APPOINTMENT_OPTION_AVAILABLE",
  "WAITING_FOR_PATIENT",
  "BOOKED",
  "COMPLETED"
];

const actionSignals: PatientJourneySignal[] = ["appointment_offered", "insurance_requested", "needs_more_info", "reminder_sent"];

export function deriveJourneyStatus(signal: PatientJourneySignal): JourneyStatus {
  if (signal === "new") return "RECEIVED";
  if (signal === "contacted") return "REVIEWING";
  if (actionSignals.includes(signal)) return "ACTION_REQUIRED";
  if (signal === "booked") return "BOOKED";
  if (signal === "closed" || signal === "continuity_complete") return "CLOSED";
  return "RECEIVED";
}

export function journeyStatusFromPatientMilestone(milestone: InquiryPatientMilestone): JourneyStatus {
  if (milestone === "REQUEST_RECEIVED") return "RECEIVED";
  if (milestone === "CLINIC_REVIEWING") return "REVIEWING";
  if (milestone === "ACTION_REQUIRED" || milestone === "APPOINTMENT_OPTION_AVAILABLE" || milestone === "WAITING_FOR_PATIENT") {
    return "ACTION_REQUIRED";
  }
  if (milestone === "BOOKED") return "BOOKED";
  return "CLOSED";
}

export function buildVisibleMilestoneOrder(status: JourneyStatus, timeline: PatientJourneyTimelineItem[] = []) {
  const hasAction = status === "ACTION_REQUIRED" || timeline.some((item) =>
    item.eventKey === "insurance_requested" ||
    item.eventKey === "appointment_offered" ||
    item.eventKey === "more_information_needed" ||
    item.eventKey === "reminder_sent"
  );
  const hasFollowUp = status === "FOLLOW_UP" || timeline.some((item) => item.eventKey === "reminder_sent");
  const order = [...coreMilestoneOrder];

  if (hasAction) {
    order.splice(2, 0, "ACTION_REQUIRED");
  }

  if (hasFollowUp) {
    order.splice(order.indexOf("CLOSED"), 0, "FOLLOW_UP");
  }

  return order;
}

export function buildMilestoneDisplayStates({
  locale,
  status,
  timeline
}: {
  locale: PatientJourneyLocale;
  status: JourneyStatus;
  timeline?: PatientJourneyTimelineItem[];
}) {
  const order = buildVisibleMilestoneOrder(status, timeline);
  const activeStatus = order.includes(status) ? status : order[0] ?? "RECEIVED";
  const currentIndex = Math.max(0, order.indexOf(activeStatus));
  const copy = journeyCopy[locale];

  return order.map<PatientConfidenceRailStage>((id, index) => {
    const state: JourneyMilestoneState = index < currentIndex ? "complete" : index === currentIndex ? "current" : "upcoming";
    const stateLabel = copy.stateLabels[state];
    const label = copy.statusLabels[id];

    return {
      assistiveText: `${stateLabel}: ${label}`,
      id,
      label,
      state
    };
  });
}

export function reverseForRtl(stages: PatientConfidenceRailStage[], locale: PatientJourneyLocale) {
  return locale === "ar" ? [...stages].reverse() : stages;
}

export function getNextMilestoneLabel({
  locale,
  status,
  timeline
}: {
  locale: PatientJourneyLocale;
  status: JourneyStatus;
  timeline?: PatientJourneyTimelineItem[];
}) {
  const order = buildVisibleMilestoneOrder(status, timeline);
  const currentIndex = order.indexOf(status);
  const next = currentIndex >= 0 ? order[currentIndex + 1] : undefined;
  return next ? journeyCopy[locale].statusLabels[next] : undefined;
}

export function dedupePatientTimeline(timeline: PatientJourneyTimelineItem[]) {
  const sorted = [...timeline].sort((a, b) => new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime());
  const seen = new Set<string>();
  const deduped: PatientJourneyTimelineItem[] = [];

  for (const item of sorted) {
    const key = `${item.eventKey ?? item.label}:${item.description}`;

    if (seen.has(key)) {
      continue;
    }

    seen.add(key);
    deduped.push(item);
  }

  return deduped;
}

export function getLatestTimelineTimestamp(timeline: PatientJourneyTimelineItem[]) {
  return [...timeline]
    .map((item) => item.createdAt)
    .filter(Boolean)
    .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];
}
