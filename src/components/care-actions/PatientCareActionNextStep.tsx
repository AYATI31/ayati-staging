"use client";

import { CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { useMemo, useState } from "react";
import type { CareAction, PatientCareActionSummary } from "@/types";

function formatDateTime(value?: string) {
  if (!value) return "No due time";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "No due time";
  }

  const iso = date.toISOString();
  return `${iso.slice(8, 10)}/${iso.slice(5, 7)} ${iso.slice(11, 16)}`;
}

function labelize(value: string) {
  return value.replaceAll("_", " ");
}

function completedAction(action: CareAction): CareAction {
  const now = new Date().toISOString();

  return {
    ...action,
    completedAt: now,
    nothingRequiredFromPatient: true,
    responsibleParty: "unknown",
    status: "completed",
    updatedAt: now
  };
}

export function PatientCareActionNextStep({
  clinicName,
  reference,
  summary
}: {
  clinicName: string;
  reference: string;
  summary: PatientCareActionSummary;
}) {
  const [current, setCurrent] = useState(summary.current);
  const [completed, setCompleted] = useState(summary.previousCompleted);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");

  const waitingOn = useMemo(() => {
    if (!current) return "Completed";
    if (current.status === "completed") return "Completed";
    if (current.responsibleParty === "patient") return "Waiting on you";
    if (current.responsibleParty === "payer") return "Waiting on clinic / insurer";
    if (current.responsibleParty === "clinic") return "Waiting on clinic";
    if (current.responsibleParty === "caregiver") return "Waiting on caregiver";
    return "Waiting on confirmation";
  }, [current]);
  const nothingNeeded = !current || current.status === "completed" || current.nothingRequiredFromPatient || current.responsibleParty !== "patient";
  const title = current?.title ?? summary.nextStepTitle;
  const reason = current?.requiredBefore ? `Needed before: ${current.requiredBefore}` : summary.nextStepReason;
  const canConfirm = Boolean(current && current.responsibleParty === "patient" && current.status !== "completed");

  async function confirmCompleted() {
    if (!current || isSaving) return;

    const previousCurrent = current;
    const previousCompleted = completed;

    setIsSaving(true);
    setError("");
    setCurrent(completedAction(current));
    setCompleted((items) => [completedAction(current), ...items]);

    try {
      const response = await fetch(`/api/patient/care-actions/${encodeURIComponent(current.id)}/confirm-completed`, {
        body: JSON.stringify({ reference }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted) {
        setCurrent(previousCurrent);
        setCompleted(previousCompleted);
        setError(result.error ?? "Something did not update. Try again.");
      }
    } catch {
      setCurrent(previousCurrent);
      setCompleted(previousCompleted);
      setError("Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <section aria-live="polite" className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
      <div className="flex flex-col gap-4 md:flex-row md:items-start md:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium uppercase tracking-normal text-ayati-teal">Next step</p>
          <h1 className="mt-2 text-4xl font-medium leading-tight text-ayati-ink">{title}</h1>
          <p className="mt-2 text-base font-medium leading-7 text-ayati-muted">{reason}</p>
        </div>
        <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ayati-paper px-4 py-2 text-sm font-medium text-ayati-ink">
          {nothingNeeded ? <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" /> : <Clock3 className="h-4 w-4 text-amber-700" aria-hidden="true" />}
          {waitingOn}
        </span>
      </div>

      <dl className="mt-4 grid gap-2 sm:grid-cols-4">
        <div className="rounded-md bg-ayati-warm px-3 py-2">
          <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">Clinic</dt>
          <dd className="mt-1 truncate text-sm font-medium text-ayati-ink">{clinicName}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm px-3 py-2">
          <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">Status</dt>
          <dd className="mt-1 text-sm font-medium capitalize text-ayati-ink">{labelize(current?.status ?? "completed")}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm px-3 py-2">
          <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">Owner</dt>
          <dd className="mt-1 text-sm font-medium capitalize text-ayati-ink">{labelize(current?.responsibleParty ?? "verified")}</dd>
        </div>
        <div className="rounded-md bg-ayati-warm px-3 py-2">
          <dt className="text-xs font-medium uppercase tracking-normal text-ayati-muted">Due</dt>
          <dd className="mt-1 text-sm font-medium text-ayati-ink">{formatDateTime(current?.dueAt)}</dd>
        </div>
      </dl>

      <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center">
        {canConfirm ? (
          <button
            type="button"
            onClick={() => void confirmCompleted()}
            disabled={isSaving}
            className="focus-ring inline-flex min-h-11 items-center justify-center rounded-md bg-ayati-teal px-5 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSaving ? "Confirming" : summary.primaryActionLabel ?? "Confirm completed"}
          </button>
        ) : (
          <p className="inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ayati-muted">
            <ShieldCheck className="h-4 w-4 text-ayati-teal" aria-hidden="true" />
            Nothing needed from you right now.
          </p>
        )}
        {error ? <p role="alert" className="text-sm font-medium text-red-700">{error}</p> : null}
      </div>

      {completed.length ? (
        <details className="mt-4 rounded-md bg-ayati-paper p-4">
          <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Completed steps</summary>
          <ul className="mt-3 grid gap-2 text-sm text-ayati-muted">
            {completed.slice(0, 4).map((action) => (
              <li key={action.id} className="flex items-center justify-between gap-3 rounded-md bg-white px-3 py-2">
                <span className="font-medium text-ayati-ink">{action.title}</span>
                <span>{formatDateTime(action.completedAt ?? action.updatedAt)}</span>
              </li>
            ))}
          </ul>
        </details>
      ) : null}
    </section>
  );
}
