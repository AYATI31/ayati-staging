import type { AssignmentDueStatus, CanonicalTimelineEvent, Inquiry, InquiryAssignment, InquiryAssignmentPriority } from "@/types";

const terminalStates = new Set(["booked", "completed", "closed"]);

function addMinutes(value: string, minutes: number) {
  const date = new Date(value);
  const base = Number.isNaN(date.getTime()) ? Date.now() : date.getTime();
  return new Date(base + minutes * 60000).toISOString();
}

function latestTimelineDate(events: CanonicalTimelineEvent[]) {
  return [...events].sort((a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime())[0]?.occurredAt;
}

function minutesForPriority(priority: InquiryAssignmentPriority, currentState?: string) {
  if (currentState === "awaiting_patient" || currentState === "awaiting_insurance" || currentState === "follow_up_due") {
    return 24 * 60;
  }

  if (priority === "urgent") return 15;
  if (priority === "soon") return 60;
  return 240;
}

function formatRelative(dueAt: string | null, status: AssignmentDueStatus["status"]) {
  if (!dueAt || status === "none") return "No active due point";

  const dueTime = new Date(dueAt).getTime();

  if (Number.isNaN(dueTime)) return "Due time unavailable";

  const diffMinutes = Math.round((dueTime - Date.now()) / 60000);
  const absoluteMinutes = Math.abs(diffMinutes);
  const unit = absoluteMinutes >= 120 ? `${Math.round(absoluteMinutes / 60)}h` : `${absoluteMinutes}m`;

  if (status === "overdue") return `Overdue by ${unit}`;
  if (status === "due_soon") return `Due soon: ${unit}`;
  return `On track: ${unit}`;
}

function dueStatus(dueAt: string | null): AssignmentDueStatus["status"] {
  if (!dueAt) return "none";

  const dueTime = new Date(dueAt).getTime();

  if (Number.isNaN(dueTime)) return "none";

  const diffMinutes = Math.round((dueTime - Date.now()) / 60000);

  if (diffMinutes < 0) return "overdue";
  if (diffMinutes <= 30) return "due_soon";
  return "on_track";
}

export function deriveAssignmentDue({
  assignment,
  inquiry,
  timeline = []
}: {
  assignment?: InquiryAssignment;
  inquiry?: Inquiry | null;
  timeline?: CanonicalTimelineEvent[];
}): AssignmentDueStatus {
  const currentState = assignment?.currentState;

  if (currentState && terminalStates.has(currentState)) {
    return {
      dueAt: null,
      relativeLabel: "No active due point",
      source: "none",
      status: "none"
    };
  }

  if (assignment?.dueAt) {
    const status = dueStatus(assignment.dueAt);

    return {
      dueAt: assignment.dueAt,
      relativeLabel: formatRelative(assignment.dueAt, status),
      source: "explicit",
      status
    };
  }

  if (!inquiry && !assignment) {
    return {
      dueAt: null,
      relativeLabel: "No assignment context",
      source: "none",
      status: "none"
    };
  }

  const priority = assignment?.priority ?? (inquiry?.urgency === "Urgent" ? "urgent" : inquiry?.urgency === "Soon" ? "soon" : "routine");
  const baseAt = latestTimelineDate(timeline) ?? inquiry?.createdAt ?? assignment?.createdAt ?? new Date().toISOString();
  const dueAt = addMinutes(baseAt, minutesForPriority(priority, currentState));
  const status = dueStatus(dueAt);

  return {
    dueAt,
    relativeLabel: formatRelative(dueAt, status),
    source: "derived",
    status
  };
}
