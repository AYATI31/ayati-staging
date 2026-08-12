"use client";

import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  Clock3,
  ShieldCheck
} from "lucide-react";
import { ClinicQueueCard, ClinicQueueTabs, ClinicWorkspacePanel, type ClinicQueueTab } from "@/components/clinic/ClinicQueue";
import { inquiryStatuses } from "@/lib/constants";
import { isDebugMode, isSyntheticPatientName, isSyntheticReference, maskPhoneNumber, shouldHideSyntheticData } from "@/lib/ui-mode";
import type {
  AssignmentDueStatus,
  CanonicalTimelineSnapshot,
  ContinuitySnapshot,
  Inquiry,
  InquiryAssignmentPriority,
  InquiryAssignmentState,
  InquiryStatus,
  OperationalDecisionRecommendation,
  OperationalDecisionSnapshot,
  OperationalRiskSignal,
  PreVisitForm
} from "@/types";
import type { JourneyEventType, JourneyTransitionMetadata } from "@/lib/journey-engine/types";

const terminalStatuses: InquiryStatus[] = ["Closed", "Not suitable"];
const priorityOptions: InquiryAssignmentPriority[] = ["routine", "soon", "urgent"];
const assignmentStateOptions: InquiryAssignmentState[] = [
  "new",
  "contacting",
  "awaiting_patient",
  "awaiting_insurance",
  "ready_to_book",
  "booked",
  "follow_up_due",
  "completed",
  "closed"
];

type RequirementType = NonNullable<JourneyTransitionMetadata["requirementType"]>;
type ClinicActionDraft =
  | { buttonLabel: string; eventType: "APPOINTMENT_OFFERED" | "ALTERNATE_APPOINTMENT_OFFERED"; kind: "appointment" }
  | { buttonLabel: string; kind: "information" }
  | null;

const requirementOptions: Array<{ label: string; type: RequirementType }> = [
  { label: "Insurance card or coverage details", type: "insurance" },
  { label: "Emirates ID", type: "identity" },
  { label: "Referral", type: "referral" },
  { label: "Previous report", type: "report" },
  { label: "Availability", type: "availability" },
  { label: "Other information", type: "other" }
];

const actionLabels = {
  complete_continuity_loop: "View Preparation",
  mark_booked: "Mark Booked",
  no_action: "No Action",
  offer_appointment: "Offer Slot",
  request_insurance: "Request Insurance",
  review_inquiry: "Call Patient",
  send_reminder: "Send Reminder"
} satisfies Record<OperationalDecisionRecommendation, string>;

function labelize(value: string) {
  return value.replaceAll("_", " ");
}

function formatDateTime(value?: string) {
  if (!value) return "Not set";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Not set";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

function waitingTime(value: string) {
  const created = new Date(value).getTime();

  if (Number.isNaN(created)) return "Waiting";

  const minutes = Math.max(0, Math.round((Date.now() - created) / 60000));
  if (minutes < 60) return `${minutes || 1}m`;
  if (minutes < 48 * 60) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function toDateTimeInput(value?: string) {
  if (!value) return "";

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 16);
}

function fromDateTimeInput(value: string) {
  if (!value) return null;

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

function getPriorityScore(row: Inquiry) {
  let score = 0;
  if (row.urgency === "Urgent") score += 60;
  if (row.urgency === "Soon") score += 25;
  if (row.status === "New") score += 50;
  if (row.status === "Needs more info") score += 45;
  if (row.status === "Contacted") score += 30;
  if (row.status === "Booked") score += 10;
  if (terminalStatuses.includes(row.status)) score -= 100;
  return score;
}

function actionForInquiry(row?: Inquiry | null, decision?: OperationalDecisionSnapshot | null): OperationalDecisionRecommendation {
  if (decision?.recommendation) return decision.recommendation;
  if (!row) return "no_action";
  if (row.status === "New") return "review_inquiry";
  if (row.status === "Needs more info") return "request_insurance";
  if (row.status === "Contacted") return "offer_appointment";
  if (row.status === "Booked") return "complete_continuity_loop";
  return "no_action";
}

function confidenceLabel(confidence?: OperationalDecisionSnapshot["confidence"]) {
  if (confidence === "high") return "Strong evidence";
  if (confidence === "medium") return "Some evidence";
  if (confidence === "low") return "Review needed";
  return "Not assessed";
}

function assignmentStateForStatus(status: InquiryStatus): InquiryAssignmentState {
  if (status === "New") return "new";
  if (status === "Contacted") return "awaiting_patient";
  if (status === "Needs more info") return "awaiting_insurance";
  if (status === "Booked") return "booked";
  return "closed";
}

function priorityForUrgency(urgency: Inquiry["urgency"]): InquiryAssignmentPriority {
  if (urgency === "Urgent") return "urgent";
  if (urgency === "Soon") return "soon";
  return "routine";
}

function queueCategory(row: Inquiry): ClinicQueueTab {
  if (row.status === "Booked") return "Booked";
  if (row.status === "Needs more info" || row.status === "Not suitable" || row.status === "Closed") return "Pending";
  return "New";
}

function waitingOwnerForInquiry(row: Inquiry, action?: OperationalDecisionRecommendation) {
  if (row.status === "Booked" || row.status === "Closed" || action === "no_action") return "Nothing needed";
  if (row.responsibleParty === "patient") return "Waiting on: Patient";
  if (row.responsibleParty === "caregiver") return "Waiting on: Caregiver";
  if (row.responsibleParty === "insurer") return "Waiting on: Insurance";
  if (row.responsibleParty === "clinic") return "Waiting on: Clinic";
  if (row.status === "Needs more info" && (row.insuranceProvider || row.summary.toLowerCase().includes("insurance"))) return "Waiting on: Insurance";
  if (row.patientFor?.toLowerCase().includes("caregiver")) return "Waiting on: Caregiver";
  if (row.status === "Needs more info" || action === "send_reminder" || action === "request_insurance") return "Waiting on: Patient";
  return "Waiting on: Clinic";
}

function blockerReasonForInquiry(row: Inquiry) {
  if (row.status === "Needs more info" && (row.insuranceProvider || row.summary.toLowerCase().includes("insurance"))) return "Insurance details needed";
  if (row.status === "Needs more info") return "More details needed";
  if (row.status === "Contacted") return "Patient response pending";
  if (row.status === "Not suitable") return row.reasonIfNotBooked || "Redirect needed";
  if (row.status === "Closed") return "Closed";
  return "No blocker";
}

function secondaryActionsForCategory(category: ClinicQueueTab) {
  if (category === "Booked") return ["Send Reminder", "Reschedule", "Mark Arrived", "Mark Completed"];
  if (category === "Pending") return ["Request Insurance", "Request Details", "Offer New Slot", "Send Reminder", "Mark Resolved"];
  return ["Offer Slot", "Request Insurance", "Request Details", "Send Reminder"];
}

export function ClinicAdminDashboard({
  clinic
}: {
  clinic: { id: string; name: string; slug: string } | null;
}) {
  const [selectedInquiryId, setSelectedInquiryId] = useState("");
  const [advancedOperationsOpen, setAdvancedOperationsOpen] = useState(false);
  const [supabaseRows, setSupabaseRows] = useState<Inquiry[] | null>(null);
  const [supabaseForms, setSupabaseForms] = useState<PreVisitForm[] | null>(null);
  const [isLoadingInquiries, setIsLoadingInquiries] = useState(true);
  const [inquiryError, setInquiryError] = useState("");
  const [inquiryDebug, setInquiryDebug] = useState<{
    activeClinicId?: string | null;
    activeClinicSlug?: string;
    returnedInquiryCount?: number;
  }>({});
  const [continuitySnapshot, setContinuitySnapshot] = useState<ContinuitySnapshot | null>(null);
  const [continuityError, setContinuityError] = useState("");
  const [timelineSnapshot, setTimelineSnapshot] = useState<CanonicalTimelineSnapshot | null>(null);
  const [timelineError, setTimelineError] = useState("");
  const [riskSignals, setRiskSignals] = useState<OperationalRiskSignal[]>([]);
  const [riskError, setRiskError] = useState("");
  const [assignmentDue, setAssignmentDue] = useState<AssignmentDueStatus | null>(null);
  const [operationalDecision, setOperationalDecision] = useState<OperationalDecisionSnapshot | null>(null);
  const [operationalDecisionError, setOperationalDecisionError] = useState("");
  const [noteDraft, setNoteDraft] = useState("");
  const [reasonDraft, setReasonDraft] = useState("");
  const [activeQueueTab, setActiveQueueTab] = useState<ClinicQueueTab>("New");
  const [clinicActionDraft, setClinicActionDraft] = useState<ClinicActionDraft>(null);
  const [appointmentSlot, setAppointmentSlot] = useState("");
  const [appointmentResponder, setAppointmentResponder] = useState<"patient" | "caregiver">("patient");
  const [requirementType, setRequirementType] = useState<RequirementType>("availability");
  const [requirementLabel, setRequirementLabel] = useState("Availability");
  const [isActionSaving, setIsActionSaving] = useState(false);
  const [assignmentDraft, setAssignmentDraft] = useState<{
    assignedTo: string;
    currentState: InquiryAssignmentState;
    dueAt: string;
    priority: InquiryAssignmentPriority;
  }>({
    assignedTo: "Clinic coordinator",
    currentState: "new",
    dueAt: "",
    priority: "routine"
  });

  useEffect(() => {
    if (!clinic) return;
    const activeClinic = clinic;

    let isCancelled = false;

    async function readPersistedInquiries() {
      try {
        const response = await fetch(`/api/inquiries?clinicSlug=${encodeURIComponent(activeClinic.slug)}`, {
          cache: "no-store"
        });
        const result = (await response.json()) as {
          activeClinicId?: string | null;
          activeClinicSlug?: string;
          error?: string;
          inquiries?: Inquiry[];
          persisted?: boolean;
          preVisitForms?: PreVisitForm[];
          reason?: string;
          returnedInquiryCount?: number;
        };

        if (isCancelled) return;

        if (response.ok && result.persisted) {
          setSupabaseRows(result.inquiries ?? []);
          setSupabaseForms(result.preVisitForms ?? []);
          setInquiryDebug({
            activeClinicId: result.activeClinicId,
            activeClinicSlug: result.activeClinicSlug ?? activeClinic.slug,
            returnedInquiryCount: result.returnedInquiryCount ?? result.inquiries?.length ?? 0
          });
          setInquiryError("");
        } else {
          setSupabaseRows([]);
          setSupabaseForms([]);
          setInquiryError(result.error ?? result.reason ?? "Unable to read live inquiries.");
        }
      } catch {
        if (!isCancelled) {
          setSupabaseRows([]);
          setSupabaseForms([]);
          setInquiryError("Unable to read live inquiries.");
        }
      } finally {
        if (!isCancelled) setIsLoadingInquiries(false);
      }
    }

    void readPersistedInquiries();
    const intervalId = window.setInterval(() => void readPersistedInquiries(), 5_000);

    return () => {
      isCancelled = true;
      window.clearInterval(intervalId);
    };
  }, [clinic]);

  const rows = useMemo(() => {
    if (!clinic) return [];
    const liveRows = (supabaseRows ?? []).filter((inquiry) => inquiry.clinicSlug === clinic.slug);

    if (!shouldHideSyntheticData()) {
      return liveRows;
    }

    return liveRows.filter((inquiry) => !isSyntheticPatientName(inquiry.patientName) && !isSyntheticReference(inquiry.id));
  }, [clinic, supabaseRows]);

  const forms = useMemo(() => {
    if (!clinic) return [];
    return (supabaseForms ?? []).filter((form) => form.clinicSlug === clinic.slug);
  }, [clinic, supabaseForms]);

  const orderedRows = useMemo(
    () =>
      [...rows].sort((a, b) => {
        const priorityDifference = getPriorityScore(b) - getPriorityScore(a);
        if (priorityDifference !== 0) return priorityDifference;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      }),
    [rows]
  );

  const rowsByQueueTab = useMemo<Record<ClinicQueueTab, Inquiry[]>>(
    () => ({
      Booked: orderedRows.filter((row) => queueCategory(row) === "Booked"),
      New: orderedRows.filter((row) => queueCategory(row) === "New"),
      Pending: orderedRows.filter((row) => queueCategory(row) === "Pending")
    }),
    [orderedRows]
  );
  const visibleQueueRows = rowsByQueueTab[activeQueueTab];
  const queueCounts = {
    Booked: rowsByQueueTab.Booked.length,
    New: rowsByQueueTab.New.length,
    Pending: rowsByQueueTab.Pending.length
  };
  const selectedInquiry = visibleQueueRows.find((row) => row.id === selectedInquiryId) ?? visibleQueueRows[0] ?? orderedRows[0] ?? null;
  const selectedForm = selectedInquiry ? forms.find((form) => form.id === selectedInquiry.id) : undefined;
  const activeTimeline = selectedInquiry ? timelineSnapshot : null;
  const activeRiskSignals = selectedInquiry ? riskSignals : [];
  const activeContinuitySnapshot = selectedInquiry ? continuitySnapshot : null;
  const selectedAction = actionForInquiry(selectedInquiry, operationalDecision);
  const selectedQueueCategory = selectedInquiry ? queueCategory(selectedInquiry) : activeQueueTab;
  const selectedWaitingOwner = selectedInquiry ? waitingOwnerForInquiry(selectedInquiry, selectedAction) : "Nothing needed";

  const loadContinuity = async (reference: string) => {
    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/continuity`, { cache: "no-store" });
      const result = (await response.json()) as ContinuitySnapshot & { error?: string };

      if (!response.ok || !result.persisted) {
        setContinuitySnapshot(null);
        setContinuityError(result.error ?? result.reason ?? "Continuity unavailable.");
        return;
      }

      setContinuitySnapshot(result);
      setContinuityError("");
      setAssignmentDraft({
        assignedTo: result.assignment?.assignedTo ?? "Clinic coordinator",
        currentState: result.assignment?.currentState ?? assignmentStateForStatus(selectedInquiry?.status ?? "New"),
        dueAt: toDateTimeInput(result.assignment?.dueAt),
        priority: result.assignment?.priority ?? priorityForUrgency(selectedInquiry?.urgency ?? "Routine")
      });
    } catch {
      setContinuitySnapshot(null);
      setContinuityError("Continuity unavailable.");
    }
  };

  const loadTimeline = async (reference: string) => {
    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/timeline`, { cache: "no-store" });
      const result = (await response.json()) as CanonicalTimelineSnapshot & { error?: string };

      if (!response.ok || !result.persisted) {
        setTimelineSnapshot(null);
        setTimelineError(result.error ?? result.reason ?? "Timeline unavailable.");
        return;
      }

      setTimelineSnapshot(result);
      setTimelineError("");
    } catch {
      setTimelineSnapshot(null);
      setTimelineError("Timeline unavailable.");
    }
  };

  const loadRiskSignals = async (reference: string) => {
    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/risk-signals`, { cache: "no-store" });
      const result = (await response.json()) as {
        assignmentDue?: AssignmentDueStatus;
        error?: string;
        persisted?: boolean;
        reason?: string;
        signals?: OperationalRiskSignal[];
      };

      if (!response.ok || !result.persisted) {
        setRiskSignals([]);
        setAssignmentDue(null);
        setRiskError(result.error ?? result.reason ?? "Risk signals unavailable.");
        return;
      }

      setRiskSignals(result.signals ?? []);
      setAssignmentDue(result.assignmentDue ?? null);
      setRiskError("");
    } catch {
      setRiskSignals([]);
      setAssignmentDue(null);
      setRiskError("Risk signals unavailable.");
    }
  };

  const loadOperationalDecision = async (reference: string) => {
    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/decision`, { cache: "no-store" });
      const result = (await response.json()) as OperationalDecisionSnapshot & { error?: string };

      if (!response.ok || !result.persisted) {
        setOperationalDecision(null);
        setOperationalDecisionError(result.error ?? result.reason ?? "Recommendation unavailable.");
        return;
      }

      setOperationalDecision(result);
      setOperationalDecisionError("");
    } catch {
      setOperationalDecision(null);
      setOperationalDecisionError("Recommendation unavailable.");
    }
  };

  useEffect(() => {
    if (!selectedInquiry) return;

    const timeoutId = window.setTimeout(() => {
      setAdvancedOperationsOpen(false);
      setClinicActionDraft(null);
      setAppointmentSlot("");
      setAppointmentResponder("patient");
      setRequirementType("availability");
      setRequirementLabel("Availability");
      void loadContinuity(selectedInquiry.id);
      void loadTimeline(selectedInquiry.id);
      void loadRiskSignals(selectedInquiry.id);
      void loadOperationalDecision(selectedInquiry.id);
    }, 0);

    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedInquiry?.id]);

  const reloadSelectedContinuity = async () => {
    if (!selectedInquiry) return;

    await Promise.all([
      loadContinuity(selectedInquiry.id),
      loadTimeline(selectedInquiry.id),
      loadRiskSignals(selectedInquiry.id),
      loadOperationalDecision(selectedInquiry.id)
    ]);
  };

  const persistInquiryStatus = async (row: Inquiry, status: InquiryStatus, reasonIfNotBooked?: string, statusNote?: string) => {
    const response = await fetch(`/api/inquiries/${encodeURIComponent(row.id)}/status`, {
      body: JSON.stringify({
        reasonIfNotBooked,
        status,
        statusNote,
        timeToFirstResponseMinutes: status === "Contacted" ? Math.max(1, Math.round((Date.now() - new Date(row.createdAt).getTime()) / 60000)) : undefined
      }),
      headers: { "Content-Type": "application/json" },
      method: "PATCH"
    });
    const result = (await response.json()) as { inquiry?: Inquiry; persisted?: boolean };

    if (!response.ok || !result.persisted || !result.inquiry) {
      setInquiryError("Unable to update inquiry.");
      return;
    }

    setSupabaseRows((current) => {
      if (!current) return [result.inquiry as Inquiry];
      return current.map((currentRow) => (currentRow.id === row.id ? (result.inquiry as Inquiry) : currentRow));
    });
    setInquiryError("");
    await reloadSelectedContinuity();
  };

  const patchAssignment = async (updates?: Partial<typeof assignmentDraft>) => {
    if (!selectedInquiry) return;

    const nextAssignment = { ...assignmentDraft, ...updates };
    const response = await fetch(`/api/inquiries/${encodeURIComponent(selectedInquiry.id)}/assignment`, {
      body: JSON.stringify({
        assignedTo: nextAssignment.assignedTo,
        currentState: nextAssignment.currentState,
        dueAt: fromDateTimeInput(nextAssignment.dueAt),
        priority: nextAssignment.priority
      }),
      headers: { "Content-Type": "application/json" },
      method: "PATCH"
    });

    if (!response.ok) {
      setContinuityError("Assignment unavailable.");
      return;
    }

    setAssignmentDraft(nextAssignment);
    await reloadSelectedContinuity();
  };

  const runJourneyTransition = async (eventType: JourneyEventType, metadata: JourneyTransitionMetadata = {}) => {
    if (!selectedInquiry || isActionSaving) return false;

    setIsActionSaving(true);
    setInquiryError("");

    try {
      const response = await fetch(`/api/journeys/${encodeURIComponent(selectedInquiry.id)}/transition`, {
        body: JSON.stringify({
          eventType,
          idempotencyKey: `clinic:${eventType.toLowerCase()}:${crypto.randomUUID()}`,
          metadata
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted) {
        setInquiryError(result.error ?? "Something did not update. Try again.");
        return false;
      }

      const projectedStatus: InquiryStatus = eventType === "INFORMATION_REQUESTED"
        ? "Needs more info"
        : eventType === "APPOINTMENT_CONFIRMED"
          ? "Booked"
          : eventType === "CARE_COMPLETED"
            ? "Closed"
            : eventType === "REMINDER_SENT"
              ? selectedInquiry.status
              : "Contacted";

      setSupabaseRows((current) => current?.map((row) => (
        row.id === selectedInquiry.id ? { ...row, status: projectedStatus } : row
      )) ?? null);
      setClinicActionDraft(null);
      setAppointmentSlot("");
      await reloadSelectedContinuity();
      return true;
    } catch {
      setInquiryError("Something did not update. Try again.");
      return false;
    } finally {
      setIsActionSaving(false);
    }
  };

  const runPrimaryAction = async () => {
    if (!selectedInquiry) return;

    if (clinicActionDraft?.kind === "appointment") {
      const startsAt = fromDateTimeInput(appointmentSlot);
      if (!startsAt || new Date(startsAt).getTime() <= Date.now()) {
        setInquiryError("Choose a future appointment time before offering it.");
        return;
      }
      await runJourneyTransition(clinicActionDraft.eventType, {
        responsibleParty: appointmentResponder,
        startsAt,
        timezone: "Asia/Dubai"
      });
      return;
    }

    if (clinicActionDraft?.kind === "information") {
      if (!requirementLabel.trim()) {
        setInquiryError("Specify the information required.");
        return;
      }
      await runJourneyTransition("INFORMATION_REQUESTED", {
        patientCopy: `The clinic needs ${requirementLabel.trim().toLowerCase()} to continue.`,
        requirementLabel: requirementLabel.trim(),
        requirementSource: "clinic_coordinator",
        requirementType
      });
      return;
    }

    if (selectedAction === "review_inquiry") {
      await runJourneyTransition("CLINIC_REVIEW_STARTED");
      return;
    }

    if (selectedAction === "request_insurance") {
      await runJourneyTransition("INFORMATION_REQUESTED", {
        patientCopy: "The clinic needs your insurance card or coverage details to continue.",
        requirementLabel: "Insurance card or coverage details",
        requirementSource: "clinic_coordinator",
        requirementType: "insurance"
      });
      return;
    }

    if (selectedAction === "offer_appointment") {
      const startsAt = fromDateTimeInput(appointmentSlot);
      if (!startsAt || new Date(startsAt).getTime() <= Date.now()) {
        setInquiryError("Choose a future appointment time before offering it.");
        return;
      }
      await runJourneyTransition("APPOINTMENT_OFFERED", {
        responsibleParty: appointmentResponder,
        startsAt,
        timezone: "Asia/Dubai"
      });
      return;
    }

    if (selectedAction === "send_reminder") {
      await runJourneyTransition("REMINDER_SENT");
      return;
    }

    if (selectedAction === "mark_booked") {
      await runJourneyTransition("APPOINTMENT_CONFIRMED");
      return;
    }

    if (selectedAction === "complete_continuity_loop") {
      setAdvancedOperationsOpen(true);
    }
  };

  const runSecondaryAction = async (action: string) => {
    if (!selectedInquiry) return;

    if (action === "Request Insurance") {
      setRequirementType("insurance");
      setRequirementLabel("Insurance card or coverage details");
      setClinicActionDraft({ buttonLabel: "Request insurance details", kind: "information" });
      return;
    }

    if (action === "Request Details") {
      setRequirementType("availability");
      setRequirementLabel("Availability");
      setClinicActionDraft({ buttonLabel: "Request information", kind: "information" });
      return;
    }

    if (action === "Offer Slot" || action === "Offer New Slot" || action === "Reschedule") {
      setAppointmentSlot("");
      setClinicActionDraft({
        buttonLabel: action === "Offer Slot" ? "Offer appointment" : "Propose another time",
        eventType: action === "Offer Slot" ? "APPOINTMENT_OFFERED" : "ALTERNATE_APPOINTMENT_OFFERED",
        kind: "appointment"
      });
      return;
    }

    if (action === "Send Reminder") {
      await runJourneyTransition("REMINDER_SENT");
      return;
    }

    if (action === "Mark Resolved" || action === "Mark Completed") {
      await runJourneyTransition("CARE_COMPLETED");
      return;
    }

    if (action === "Mark Arrived") {
      setAdvancedOperationsOpen(true);
    }
  };

  const updateStatusFromSelect = async (status: InquiryStatus) => {
    if (!selectedInquiry) return;

    await persistInquiryStatus(selectedInquiry, status, terminalStatuses.includes(status) ? reasonDraft : undefined);
  };

  const saveAssignment = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    await patchAssignment();
  };

  const addNote = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    if (!selectedInquiry || !noteDraft.trim()) return;

    const response = await fetch(`/api/inquiries/${encodeURIComponent(selectedInquiry.id)}/notes`, {
      body: JSON.stringify({
        authorName: "Clinic coordinator",
        note: noteDraft
      }),
      headers: { "Content-Type": "application/json" },
      method: "POST"
    });

    if (!response.ok) {
      setContinuityError("Unable to save note.");
      return;
    }

    setNoteDraft("");
    await reloadSelectedContinuity();
  };

  if (!clinic) {
    return (
      <section className="rounded-md border border-ayati-line bg-white p-6 shadow-sm">
        <h2 className="text-2xl font-medium text-ayati-ink">No clinic connected</h2>
      </section>
    );
  }

  const errors = [inquiryError, continuityError, timelineError, riskError, operationalDecisionError].filter(Boolean);
  const visibleEvidence = operationalDecision?.evidence.slice(0, 3) ?? [];
  const appointmentActionActive = clinicActionDraft?.kind === "appointment" || (!clinicActionDraft && selectedAction === "offer_appointment");
  const effectiveActionLabel = clinicActionDraft?.buttonLabel ?? actionLabels[selectedAction];
  const actionControls = appointmentActionActive ? (
    <div className="grid gap-3 rounded-md bg-ayati-warm p-3 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
        Appointment time
        <input
          className="focus-ring min-h-11 rounded-full border-0 bg-white px-4 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line"
          onChange={(event) => setAppointmentSlot(event.target.value)}
          type="datetime-local"
          value={appointmentSlot}
        />
      </label>
      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
        Confirmation by
        <select
          className="focus-ring min-h-11 rounded-full border-0 bg-white px-4 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line"
          onChange={(event) => setAppointmentResponder(event.target.value as "patient" | "caregiver")}
          value={appointmentResponder}
        >
          <option value="patient">Patient</option>
          <option value="caregiver">Authorised caregiver</option>
        </select>
      </label>
    </div>
  ) : clinicActionDraft?.kind === "information" ? (
    <div className="grid gap-3 rounded-md bg-ayati-warm p-3 sm:grid-cols-2">
      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
        Information type
        <select
          className="focus-ring min-h-11 rounded-full border-0 bg-white px-4 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line"
          onChange={(event) => {
            const nextType = event.target.value as RequirementType;
            const option = requirementOptions.find((item) => item.type === nextType);
            setRequirementType(nextType);
            setRequirementLabel(option?.label ?? "Other information");
          }}
          value={requirementType}
        >
          {requirementOptions.map((option) => <option key={option.type} value={option.type}>{option.label}</option>)}
        </select>
      </label>
      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
        What is needed
        <input
          className="focus-ring min-h-11 rounded-full border-0 bg-white px-4 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line"
          maxLength={120}
          onChange={(event) => setRequirementLabel(event.target.value)}
          value={requirementLabel}
        />
      </label>
    </div>
  ) : null;

  return (
    <main className="grid gap-5">
      <section className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ayati-muted">{clinic.name}</p>
            <h1 className="mt-1 text-3xl font-medium tracking-normal text-ayati-ink">Needs attention</h1>
          </div>
          <p className="text-sm font-medium text-ayati-muted">Total open items: {orderedRows.length}</p>
        </div>
        {errors.length ? <p className="mt-3 text-sm font-medium text-red-700">{errors[0]}</p> : null}
        {isDebugMode ? (
          <details className="mt-3 text-xs text-ayati-muted">
            <summary className="cursor-pointer">Debug</summary>
            <p className="mt-2">
              clinic {inquiryDebug.activeClinicId ?? "not resolved"} / {inquiryDebug.activeClinicSlug ?? clinic.slug} /{" "}
              {inquiryDebug.returnedInquiryCount ?? rows.length} inquiries
            </p>
          </details>
        ) : null}
      </section>

      <section className="grid gap-5 xl:grid-cols-[0.78fr_1.22fr]">
        <section className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-xl font-medium text-ayati-ink">Today&apos;s Action Queue</h2>
            <span className="rounded-full bg-ayati-paper px-3 py-1 text-xs font-medium text-ayati-muted">{orderedRows.length}</span>
          </div>
          <div className="mt-4">
            <ClinicQueueTabs activeTab={activeQueueTab} counts={queueCounts} onChange={setActiveQueueTab} />
          </div>

          <div className="mt-4 grid max-h-[calc(100vh-260px)] gap-2 overflow-y-auto pr-1">
            {visibleQueueRows.length ? (
              visibleQueueRows.map((row) => {
                const action = actionForInquiry(row);

                return (
                  <ClinicQueueCard
                    actionLabel={actionLabels[action]}
                    blockerReason={blockerReasonForInquiry(row)}
                    category={queueCategory(row)}
                    elapsed={`Waiting ${waitingTime(row.createdAt)}`}
                    inquiry={row}
                    isSelected={selectedInquiry?.id === row.id}
                    key={row.id}
                    onSelect={() => setSelectedInquiryId(row.id)}
                    waitingOwner={waitingOwnerForInquiry(row, action)}
                  />
                );
              })
            ) : (
              <p className="rounded-md bg-gray-50 p-4 text-sm text-ayati-muted">
                {isLoadingInquiries ? "Loading." : inquiryError || "No patients in this tab."}
              </p>
            )}
          </div>
        </section>

        {selectedInquiry ? (
          <ClinicWorkspacePanel
            actionControls={actionControls}
            actionLabel={effectiveActionLabel}
            blockerReason={blockerReasonForInquiry(selectedInquiry)}
            category={selectedQueueCategory}
            confidence={confidenceLabel(operationalDecision?.confidence)}
            evidence={visibleEvidence}
            inquiry={selectedInquiry}
            onPrimaryAction={() => void runPrimaryAction()}
            onSecondaryAction={(action) => void runSecondaryAction(action)}
            primaryDisabled={
              isActionSaving ||
              (!clinicActionDraft && selectedAction === "no_action") ||
              (appointmentActionActive && !appointmentSlot) ||
              (clinicActionDraft?.kind === "information" && !requirementLabel.trim())
            }
            secondaryActions={secondaryActionsForCategory(selectedQueueCategory)}
            waitingOwner={selectedWaitingOwner}
          >
            <div className="grid gap-2 text-sm font-medium text-ayati-muted sm:grid-cols-3">
              <span>{selectedInquiry.preferredLanguage}</span>
              <span>{selectedInquiry.insuranceProvider || "Insurance pending"}</span>
              <span>{maskPhoneNumber(selectedInquiry.contact)}</span>
            </div>

            <details
              className="rounded-md bg-ayati-paper p-4"
              onToggle={(event) => setAdvancedOperationsOpen(event.currentTarget.open)}
              open={advancedOperationsOpen}
            >
              <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Timeline</summary>
              <div className="mt-4 flex items-center gap-2">
                <Clock3 className="h-5 w-5 text-blue-700" aria-hidden="true" />
                <h3 className="text-lg font-medium text-ayati-ink">Events</h3>
              </div>
              <ol className="mt-4 grid gap-0">
                {activeTimeline?.clinic.length ? (
                  activeTimeline.clinic.map((event, index) => (
                    <li key={event.id} className="grid grid-cols-[1.25rem_1fr] gap-3">
                      <div className="flex flex-col items-center">
                        <span className="mt-1 h-3 w-3 rounded-full bg-blue-700" aria-hidden="true" />
                        {index < activeTimeline.clinic.length - 1 ? <span className="h-8 w-px bg-ayati-line" aria-hidden="true" /> : null}
                      </div>
                      <div className="pb-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <p className="text-sm font-medium text-ayati-ink">{event.title}</p>
                          <span className="text-xs font-medium text-ayati-muted">{formatDateTime(event.occurredAt)}</span>
                        </div>
                        <p className="mt-1 text-xs font-medium text-ayati-muted">{labelize(event.actorType)}</p>
                      </div>
                    </li>
                  ))
                ) : (
                  <li className="text-sm text-ayati-muted">{timelineError || "Loading timeline."}</li>
                )}
              </ol>
            </details>

            <details className="rounded-md bg-ayati-paper p-4">
              <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Advanced Operations</summary>
              <div className="mt-4 grid gap-5">
                  <section className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Need To Know</h3>
                    <div className="grid gap-2 text-sm font-medium text-ayati-ink sm:grid-cols-2">
                      <span>Concern: {selectedInquiry.serviceInterest}</span>
                      <span>Patient: {selectedInquiry.patientFor || "Not stated"}</span>
                      <span>Due: {assignmentDue?.relativeLabel ?? "Derived on load"}</span>
                      <span>Risk: {activeRiskSignals[0]?.title ?? "None"}</span>
                    </div>
                  </section>

                  <section className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Status</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
                        Stage
                        <select
                          value={selectedInquiry.status}
                          data-testid={`inquiry-status-${selectedInquiry.id}`}
                          onChange={(event) => void updateStatusFromSelect(event.target.value as InquiryStatus)}
                          className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm text-ayati-ink"
                        >
                          {inquiryStatuses.map((status) => (
                            <option key={status}>{status}</option>
                          ))}
                        </select>
                      </label>
                      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
                        Reason if not booked
                        <input
                          value={reasonDraft || selectedInquiry.reasonIfNotBooked || ""}
                          onChange={(event) => setReasonDraft(event.target.value)}
                          className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm"
                        />
                      </label>
                    </div>
                  </section>

                  <form onSubmit={saveAssignment} className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Assignment</h3>
                    <div className="grid gap-3 sm:grid-cols-2">
                      <input
                        aria-label="Owner"
                        value={assignmentDraft.assignedTo}
                        onChange={(event) => setAssignmentDraft((current) => ({ ...current, assignedTo: event.target.value }))}
                        className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm"
                      />
                      <select
                        aria-label="Priority"
                        value={assignmentDraft.priority}
                        onChange={(event) => setAssignmentDraft((current) => ({ ...current, priority: event.target.value as InquiryAssignmentPriority }))}
                        className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm"
                      >
                        {priorityOptions.map((priority) => (
                          <option key={priority} value={priority}>
                            {labelize(priority)}
                          </option>
                        ))}
                      </select>
                      <select
                        aria-label="Current state"
                        value={assignmentDraft.currentState}
                        onChange={(event) => setAssignmentDraft((current) => ({ ...current, currentState: event.target.value as InquiryAssignmentState }))}
                        className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm"
                      >
                        {assignmentStateOptions.map((state) => (
                          <option key={state} value={state}>
                            {labelize(state)}
                          </option>
                        ))}
                      </select>
                      <input
                        aria-label="Due date and time"
                        type="datetime-local"
                        value={assignmentDraft.dueAt}
                        onChange={(event) => setAssignmentDraft((current) => ({ ...current, dueAt: event.target.value }))}
                        className="focus-ring rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm"
                      />
                    </div>
                    <button type="submit" className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md border border-ayati-line px-4 py-2 text-sm font-medium text-ayati-ink">
                      Save Assignment
                    </button>
                  </form>

                  <section className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Risk Signals</h3>
                    {activeRiskSignals.length ? (
                      activeRiskSignals.map((signal) => (
                        <div key={signal.code} className="rounded-md bg-amber-50 p-3 text-sm font-medium text-amber-900">
                          {signal.title}: {signal.evidence[0]}
                        </div>
                      ))
                    ) : (
                      <p className="text-sm text-ayati-muted">{riskError || "No operational risk signals."}</p>
                    )}
                  </section>

                  <section className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Pre-Visit</h3>
                    <p className="text-sm font-medium text-ayati-ink">
                      {selectedForm ? `${selectedForm.concern} · ${selectedForm.duration}` : "No pre-visit form linked."}
                    </p>
                  </section>

                  <form onSubmit={addNote} className="grid gap-3">
                    <h3 className="text-sm font-medium text-ayati-muted">Coordinator Notes</h3>
                    <textarea
                      value={noteDraft}
                      onChange={(event) => setNoteDraft(event.target.value)}
                      className="focus-ring min-h-20 rounded-md border border-ayati-line bg-white px-3 py-2.5 text-sm text-ayati-ink"
                      placeholder="Operational note only. No diagnosis or clinical records."
                    />
                    <button type="submit" className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md border border-ayati-line px-4 py-2 text-sm font-medium text-ayati-ink">
                      Add Note
                    </button>
                    {activeContinuitySnapshot?.notes.length ? (
                      <div className="grid gap-2">
                        {activeContinuitySnapshot.notes.map((note) => (
                          <p key={note.id} className="rounded-md bg-gray-50 p-3 text-sm text-ayati-ink">
                            {note.note}
                          </p>
                        ))}
                      </div>
                    ) : null}
                  </form>
                </div>
              </details>
          </ClinicWorkspacePanel>
        ) : (
          <div className="rounded-md bg-gray-50 p-5 text-sm text-ayati-muted">
            {isLoadingInquiries ? "Loading." : inquiryError || "No patient selected."}
          </div>
        )}
      </section>

      <p className="flex items-start gap-2 rounded-md border border-ayati-line bg-white p-4 text-xs leading-5 text-ayati-muted">
        <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
        AYATI recommendations are operational continuity support only. They are not medical advice, diagnosis, treatment, or emergency triage.
      </p>
    </main>
  );
}
