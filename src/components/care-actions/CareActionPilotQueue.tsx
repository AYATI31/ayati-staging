"use client";

import { CheckCircle2, FileText, Phone, RefreshCw, ShieldCheck } from "lucide-react";
import { type FormEvent, useEffect, useMemo, useState } from "react";
import {
  blockerTypes,
  careActionStatuses,
  careActionTypes,
  responsibleParties
} from "@/lib/care-actions/state";
import { maskPhoneNumber } from "@/lib/ui-mode";
import type {
  CareAction,
  CareActionBlockerType,
  CareActionEvent,
  CareActionIntervention,
  CareActionQueueSnapshot,
  CareActionQueueTab,
  CareActionResponsibleParty,
  CareActionStatus,
  CareActionType
} from "@/types";

function labelize(value: string) {
  return value.replaceAll("_", " ");
}

function formatDateTime(value?: string) {
  if (!value) return "No due time";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "No due time";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

function actionAge(value: string) {
  const createdAt = new Date(value).getTime();

  if (Number.isNaN(createdAt)) return "Waiting";

  const minutes = Math.max(1, Math.round((Date.now() - createdAt) / 60000));
  if (minutes < 60) return `${minutes}m`;
  if (minutes < 2880) return `${Math.round(minutes / 60)}h`;
  return `${Math.round(minutes / 1440)}d`;
}

function queueTabForAction(action: CareAction): CareActionQueueTab {
  if (action.status === "completed" || action.status === "cancelled") return "Completed";
  if (action.status === "waiting_on_clinic" || action.status === "waiting_on_payer" || action.status === "waiting_on_caregiver") {
    return "Waiting";
  }
  return "Needs Attention";
}

function statusTone(action: CareAction) {
  if (action.status === "completed") return "bg-emerald-50 text-emerald-800 ring-emerald-100";
  if (action.status === "cancelled") return "bg-gray-100 text-gray-700 ring-gray-200";
  if (action.responsibleParty === "patient") return "bg-amber-50 text-amber-900 ring-amber-100";
  if (action.responsibleParty === "payer") return "bg-blue-50 text-blue-800 ring-blue-100";
  return "bg-ayati-paper text-ayati-ink ring-ayati-line";
}

function responsibleSummary(action: CareAction) {
  if (action.status === "completed") return "Verified";
  if (action.responsibleParty === "patient") return "Waiting on patient";
  if (action.responsibleParty === "clinic") return "Waiting on clinic";
  if (action.responsibleParty === "payer") return "Waiting on payer";
  if (action.responsibleParty === "caregiver") return "Waiting on caregiver";
  return "Owner unknown";
}

const emptySnapshot: CareActionQueueSnapshot = {
  actions: [],
  enabled: false,
  events: [],
  interventions: [],
  outcomes: [],
  persisted: false
};

export function CareActionPilotQueue({ clinicSlug }: { clinicSlug: string }) {
  const [snapshot, setSnapshot] = useState<CareActionQueueSnapshot>(emptySnapshot);
  const [activeTab, setActiveTab] = useState<CareActionQueueTab>("Needs Attention");
  const [selectedId, setSelectedId] = useState("");
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const [createDraft, setCreateDraft] = useState({
    actionType: "referral" as CareActionType,
    blockerType: "missing_referral" as CareActionBlockerType,
    dueAt: "",
    inquiryReference: "",
    patientDisplayName: "",
    patientInstruction: "",
    patientPhone: "",
    requiredBefore: "",
    responsibleParty: "patient" as CareActionResponsibleParty,
    status: "waiting_on_patient" as CareActionStatus,
    title: ""
  });

  const loadQueue = async () => {
    setIsLoading(true);
    try {
      const response = await fetch(`/api/care-actions?clinicSlug=${encodeURIComponent(clinicSlug)}`, { cache: "no-store" });
      const result = (await response.json()) as CareActionQueueSnapshot & { error?: string };

      if (!response.ok || !result.persisted) {
        setSnapshot({ ...emptySnapshot, reason: result.error ?? result.reason });
        setError(result.error ?? result.reason ?? "Care Actions are not available.");
        return;
      }

      setSnapshot(result);
      setError("");
      setSelectedId((current) => current || result.actions[0]?.id || "");
    } catch {
      setSnapshot(emptySnapshot);
      setError("Care Actions are not available.");
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timeoutId = window.setTimeout(() => {
      void loadQueue();
    }, 0);

    return () => window.clearTimeout(timeoutId);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clinicSlug]);

  const rowsByTab = useMemo<Record<CareActionQueueTab, CareAction[]>>(
    () => ({
      Completed: snapshot.actions.filter((action) => queueTabForAction(action) === "Completed"),
      "Needs Attention": snapshot.actions.filter((action) => queueTabForAction(action) === "Needs Attention"),
      Waiting: snapshot.actions.filter((action) => queueTabForAction(action) === "Waiting")
    }),
    [snapshot.actions]
  );
  const visibleRows = rowsByTab[activeTab];
  const selected = snapshot.actions.find((action) => action.id === selectedId) ?? visibleRows[0] ?? snapshot.actions[0];
  const selectedEvents = selected ? snapshot.events.filter((event) => event.careActionId === selected.id) : [];
  const selectedInterventions = selected ? snapshot.interventions.filter((intervention) => intervention.careActionId === selected.id) : [];
  const isTerminal = selected?.status === "completed" || selected?.status === "cancelled";

  async function transition(status: CareActionStatus, options: { blockerType?: CareActionBlockerType | null; responsibleParty?: CareActionResponsibleParty } = {}) {
    if (!selected || isSaving) return;

    setIsSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/care-actions/${encodeURIComponent(selected.id)}/transition`, {
        body: JSON.stringify({
          blockerType: options.blockerType,
          metadata: { source: "clinic_care_action_queue" },
          responsibleParty: options.responsibleParty,
          status
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted) {
        setError(result.error ?? "Something did not update. Try again.");
        return;
      }

      await loadQueue();
    } catch {
      setError("Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function logIntervention(interventionType: "call" | "whatsapp" | "request_document" | "explain_requirement") {
    if (!selected || isSaving) return;

    setIsSaving(true);
    setError("");

    try {
      const response = await fetch(`/api/care-actions/${encodeURIComponent(selected.id)}/interventions`, {
        body: JSON.stringify({
          interventionType,
          notes: "Logged from clinic care action queue.",
          outcome: interventionType === "call" || interventionType === "whatsapp" ? "still_pending" : "acknowledged"
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted) {
        setError(result.error ?? "Something did not update. Try again.");
        return;
      }

      if (interventionType === "request_document") {
        await transition("waiting_on_patient", { blockerType: "missing_document", responsibleParty: "patient" });
        return;
      }

      await loadQueue();
    } catch {
      setError("Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function createAction(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (isSaving) return;

    setIsSaving(true);
    setError("");

    try {
      const response = await fetch("/api/care-actions", {
        body: JSON.stringify({
          ...createDraft,
          clinicSlug,
          dueAt: createDraft.dueAt ? new Date(createDraft.dueAt).toISOString() : undefined
        }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { action?: CareAction; error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted || !result.action) {
        setError(result.error ?? "Something did not update. Try again.");
        return;
      }

      setCreateDraft((current) => ({
        ...current,
        dueAt: "",
        inquiryReference: "",
        patientDisplayName: "",
        patientInstruction: "",
        patientPhone: "",
        requiredBefore: "",
        title: ""
      }));
      setSelectedId(result.action.id);
      await loadQueue();
    } catch {
      setError("Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  if (!snapshot.enabled && !snapshot.actions.length && !isLoading) {
    return null;
  }

  return (
    <section className="rounded-md border border-ayati-line bg-white p-4 shadow-sm">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ayati-muted">Care Action pilot</p>
          <h2 className="mt-1 text-2xl font-medium text-ayati-ink">Who needs execution?</h2>
        </div>
        <button
          type="button"
          onClick={() => void loadQueue()}
          className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ayati-line px-4 py-2 text-sm font-medium text-ayati-ink"
        >
          <RefreshCw className="h-4 w-4" aria-hidden="true" />
          Refresh
        </button>
      </div>

      {error ? <p role="alert" className="mt-3 text-sm font-medium text-red-700">{error}</p> : null}

      <div className="mt-4 grid gap-4 xl:grid-cols-[0.8fr_1.2fr]">
        <div className="rounded-md bg-ayati-paper p-3">
          <div className="grid grid-cols-3 gap-2">
            {(["Needs Attention", "Waiting", "Completed"] as CareActionQueueTab[]).map((tab) => (
              <button
                type="button"
                key={tab}
                onClick={() => setActiveTab(tab)}
                className={`focus-ring min-h-11 rounded-md px-3 py-2 text-sm font-medium ${
                  activeTab === tab ? "bg-white text-ayati-ink shadow-sm ring-1 ring-ayati-line" : "text-ayati-muted"
                }`}
              >
                {tab} {rowsByTab[tab].length}
              </button>
            ))}
          </div>

          <div className="mt-3 grid max-h-[24rem] gap-2 overflow-y-auto pr-1">
            {visibleRows.length ? (
              visibleRows.map((action) => (
                <button
                  type="button"
                  key={action.id}
                  onClick={() => setSelectedId(action.id)}
                  className={`focus-ring grid min-h-24 gap-2 rounded-md border bg-white p-3 text-left ${
                    selected?.id === action.id ? "border-ayati-teal ring-1 ring-ayati-teal" : "border-ayati-line"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-ayati-ink">{action.patientDisplayName}</p>
                      <p className="mt-1 truncate text-sm text-ayati-muted">{action.title}</p>
                    </div>
                    <span className={`rounded-full px-2 py-1 text-xs font-medium capitalize ring-1 ${statusTone(action)}`}>
                      {labelize(action.status)}
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-ayati-muted">
                    <span>{responsibleSummary(action)}</span>
                    <span aria-hidden="true">·</span>
                    <span>{actionAge(action.createdAt)}</span>
                    {action.patientPhoneLast4 ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{maskPhoneNumber(`+97150${action.patientPhoneLast4}`)}</span>
                      </>
                    ) : null}
                  </div>
                </button>
              ))
            ) : (
              <p className="rounded-md bg-white p-4 text-sm text-ayati-muted">{isLoading ? "Loading." : "No care actions in this tab."}</p>
            )}
          </div>

          <details className="mt-3 rounded-md bg-white p-3">
            <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Add manual Care Action</summary>
            <form onSubmit={createAction} className="mt-3 grid gap-2">
              <input
                required
                aria-label="Patient display name"
                value={createDraft.patientDisplayName}
                onChange={(event) => setCreateDraft((current) => ({ ...current, patientDisplayName: event.target.value }))}
                placeholder="Patient identifier"
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                aria-label="Inquiry reference"
                value={createDraft.inquiryReference}
                onChange={(event) => setCreateDraft((current) => ({ ...current, inquiryReference: event.target.value }))}
                placeholder="Inquiry reference"
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                aria-label="Patient phone"
                value={createDraft.patientPhone}
                onChange={(event) => setCreateDraft((current) => ({ ...current, patientPhone: event.target.value }))}
                placeholder="Phone, stored as last 4 only"
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                required
                aria-label="Action title"
                value={createDraft.title}
                onChange={(event) => setCreateDraft((current) => ({ ...current, title: event.target.value }))}
                placeholder="Submit GP referral"
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                required
                aria-label="Patient instruction"
                value={createDraft.patientInstruction}
                onChange={(event) => setCreateDraft((current) => ({ ...current, patientInstruction: event.target.value }))}
                placeholder="Bring or confirm the referral is complete."
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                aria-label="Required before"
                value={createDraft.requiredBefore}
                onChange={(event) => setCreateDraft((current) => ({ ...current, requiredBefore: event.target.value }))}
                placeholder="Required before specialist appointment"
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <input
                aria-label="Due date"
                type="datetime-local"
                value={createDraft.dueAt}
                onChange={(event) => setCreateDraft((current) => ({ ...current, dueAt: event.target.value }))}
                className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm"
              />
              <div className="grid gap-2 sm:grid-cols-2">
                <select
                  aria-label="Action type"
                  value={createDraft.actionType}
                  onChange={(event) => setCreateDraft((current) => ({ ...current, actionType: event.target.value as CareActionType }))}
                  className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm capitalize"
                >
                  {careActionTypes.map((type) => (
                    <option key={type} value={type}>{labelize(type)}</option>
                  ))}
                </select>
                <select
                  aria-label="Responsible party"
                  value={createDraft.responsibleParty}
                  onChange={(event) => setCreateDraft((current) => ({ ...current, responsibleParty: event.target.value as CareActionResponsibleParty }))}
                  className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm capitalize"
                >
                  {responsibleParties.map((party) => (
                    <option key={party} value={party}>{labelize(party)}</option>
                  ))}
                </select>
                <select
                  aria-label="Status"
                  value={createDraft.status}
                  onChange={(event) => setCreateDraft((current) => ({ ...current, status: event.target.value as CareActionStatus }))}
                  className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm capitalize"
                >
                  {careActionStatuses.map((status) => (
                    <option key={status} value={status}>{labelize(status)}</option>
                  ))}
                </select>
                <select
                  aria-label="Blocker"
                  value={createDraft.blockerType}
                  onChange={(event) => setCreateDraft((current) => ({ ...current, blockerType: event.target.value as CareActionBlockerType }))}
                  className="focus-ring min-h-11 rounded-md border border-ayati-line px-3 py-2 text-sm capitalize"
                >
                  {blockerTypes.map((blocker) => (
                    <option key={blocker} value={blocker}>{labelize(blocker)}</option>
                  ))}
                </select>
              </div>
              <button
                type="submit"
                disabled={isSaving}
                className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-ayati-teal px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
              >
                Create Care Action
              </button>
            </form>
          </details>
        </div>

        <div className="rounded-md bg-white p-4 ring-1 ring-ayati-line">
          {selected ? (
            <div className="grid gap-4">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-ayati-muted">{selected.patientDisplayName}</p>
                  <h3 className="mt-1 text-2xl font-medium text-ayati-ink">{selected.title}</h3>
                  <p className="mt-2 text-sm font-medium text-ayati-muted">{selected.patientInstruction}</p>
                </div>
                <span className={`inline-flex items-center rounded-full px-3 py-1 text-xs font-medium capitalize ring-1 ${statusTone(selected)}`}>
                  {responsibleSummary(selected)}
                </span>
              </div>

              <dl className="grid gap-2 sm:grid-cols-4">
                <div className="rounded-md bg-ayati-warm p-3">
                  <dt className="text-xs font-medium uppercase text-ayati-muted">Status</dt>
                  <dd className="mt-1 text-sm font-medium capitalize text-ayati-ink">{labelize(selected.status)}</dd>
                </div>
                <div className="rounded-md bg-ayati-warm p-3">
                  <dt className="text-xs font-medium uppercase text-ayati-muted">Owner</dt>
                  <dd className="mt-1 text-sm font-medium capitalize text-ayati-ink">{labelize(selected.responsibleParty)}</dd>
                </div>
                <div className="rounded-md bg-ayati-warm p-3">
                  <dt className="text-xs font-medium uppercase text-ayati-muted">Blocker</dt>
                  <dd className="mt-1 text-sm font-medium capitalize text-ayati-ink">{labelize(selected.blockerType ?? "none")}</dd>
                </div>
                <div className="rounded-md bg-ayati-warm p-3">
                  <dt className="text-xs font-medium uppercase text-ayati-muted">Due</dt>
                  <dd className="mt-1 text-sm font-medium text-ayati-ink">{formatDateTime(selected.dueAt)}</dd>
                </div>
              </dl>

              <div className="flex flex-wrap gap-2">
                {!isTerminal ? (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={() => void transition("completed")}
                    className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-ayati-teal px-4 py-2 text-sm font-medium text-white disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    Mark completed
                  </button>
                ) : null}
                {!isTerminal ? (
                  <>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void logIntervention("call")}
                      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-ink disabled:opacity-60"
                    >
                      <Phone className="h-4 w-4" aria-hidden="true" />
                      Call patient
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void logIntervention("whatsapp")}
                      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-ink disabled:opacity-60"
                    >
                      <ShieldCheck className="h-4 w-4" aria-hidden="true" />
                      Send reminder
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void logIntervention("request_document")}
                      className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-ink disabled:opacity-60"
                    >
                      <FileText className="h-4 w-4" aria-hidden="true" />
                      Request document
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void transition("active", { blockerType: null, responsibleParty: "clinic" })}
                      className="focus-ring inline-flex min-h-11 items-center rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-ink disabled:opacity-60"
                    >
                      Mark received
                    </button>
                    <button
                      type="button"
                      disabled={isSaving}
                      onClick={() => void transition("cancelled")}
                      className="focus-ring inline-flex min-h-11 items-center rounded-md border border-ayati-line px-3 py-2 text-sm font-medium text-ayati-ink disabled:opacity-60"
                    >
                      Cancel action
                    </button>
                  </>
                ) : null}
              </div>

              <details className="rounded-md bg-ayati-paper p-4">
                <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Change owner</summary>
                <div className="mt-3 flex flex-wrap gap-2">
                  {responsibleParties.map((party) => (
                    <button
                      type="button"
                      key={party}
                      disabled={isSaving || selected.responsibleParty === party}
                      onClick={() => void transition(selected.status, { responsibleParty: party })}
                      className="focus-ring min-h-11 rounded-md border border-ayati-line bg-white px-3 py-2 text-sm font-medium capitalize text-ayati-ink disabled:opacity-50"
                    >
                      {labelize(party)}
                    </button>
                  ))}
                </div>
              </details>

              <details className="rounded-md bg-ayati-paper p-4">
                <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Action history</summary>
                <CareActionEventList events={selectedEvents} />
              </details>

              <details className="rounded-md bg-ayati-paper p-4">
                <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Intervention history</summary>
                <CareActionInterventionList interventions={selectedInterventions} />
              </details>
            </div>
          ) : (
            <p className="text-sm text-ayati-muted">{isLoading ? "Loading." : "No Care Action selected."}</p>
          )}
        </div>
      </div>
    </section>
  );
}

function CareActionEventList({ events }: { events: CareActionEvent[] }) {
  if (!events.length) {
    return <p className="mt-3 text-sm text-ayati-muted">No events yet.</p>;
  }

  return (
    <ol className="mt-3 grid gap-2">
      {events.map((event) => (
        <li key={event.id} className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 text-sm">
          <span className="font-medium capitalize text-ayati-ink">{labelize(event.eventType)}</span>
          <span className="text-ayati-muted">{formatDateTime(event.createdAt)}</span>
        </li>
      ))}
    </ol>
  );
}

function CareActionInterventionList({ interventions }: { interventions: CareActionIntervention[] }) {
  if (!interventions.length) {
    return <p className="mt-3 text-sm text-ayati-muted">No staff interventions yet.</p>;
  }

  return (
    <ol className="mt-3 grid gap-2">
      {interventions.map((intervention) => (
        <li key={intervention.id} className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2 text-sm">
          <span className="font-medium capitalize text-ayati-ink">{labelize(intervention.interventionType)}</span>
          <span className="text-ayati-muted">{formatDateTime(intervention.performedAt)}</span>
        </li>
      ))}
    </ol>
  );
}
