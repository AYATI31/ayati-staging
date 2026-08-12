"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, ChevronDown, Clock3, Plus, ShieldCheck } from "lucide-react";
import { DependentCard } from "@/components/DependentCard";
import { SignOutButton } from "@/components/SignOutButton";
import { TimelineDots, type LockedJourneyStage } from "@/components/TimelineDots";
import { CapsuleInput } from "@/components/CapsuleInput";
import type { CaregiverDependentSummary, CaregiverJourneySummary } from "@/lib/supabase/caregiver";
import { trackPilotEvent } from "@/lib/pilot/analytics-client";

function railStage(stage?: CaregiverJourneySummary["currentStage"]): LockedJourneyStage {
  if (stage === "reviewing") return "clinic_reviewing";
  if (stage === "appointment_offered") return "appointment_offered";
  if (stage === "appointment_confirmed") return "appointment_confirmed";
  if (stage === "care_completed") return "care_completed";
  return "inquiry_sent";
}

function currentCopy(dependent: CaregiverDependentSummary) {
  const journey = dependent.journey;
  if (dependent.consentStatus !== "active") return "Consent pending";
  if (!journey) return "No active journey";
  if (journey.responsibleParty === "caregiver") return journey.action?.title ?? "Your action is needed";
  if (journey.responsibleParty === "clinic") return "Waiting on clinic";
  if (journey.responsibleParty === "insurer") return "Waiting on insurance";
  if (journey.responsibleParty === "patient") return "Waiting on patient";
  return "Nothing needed right now";
}

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-AE", { day: "numeric", hour: "numeric", minute: "2-digit", month: "short" }).format(new Date(value));
}

export function CaregiverExperience({ initialDependents }: { initialDependents: CaregiverDependentSummary[] }) {
  const router = useRouter();
  const [dependents, setDependents] = useState(initialDependents);
  const [selectedId, setSelectedId] = useState(initialDependents[0]?.id ?? "");
  const [showAdd, setShowAdd] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState("");
  const selected = dependents.find((dependent) => dependent.id === selectedId) ?? dependents[0];
  const journey = selected?.journey;
  const canConfirm = Boolean(
    selected?.permissions.confirm &&
    journey?.responsibleParty === "caregiver" &&
    journey.currentStage === "appointment_offered"
  );

  async function requestDependent(formData: FormData) {
    setIsSaving(true);
    setError("");
    try {
      const response = await fetch("/api/caregiver/dependents", {
        body: JSON.stringify(Object.fromEntries(formData)),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = await response.json() as { dependent?: CaregiverDependentSummary; error?: string };
      if (!response.ok || !result.dependent) throw new Error(result.error);
      setDependents((current) => [...current, result.dependent as CaregiverDependentSummary]);
      setSelectedId(result.dependent.id);
      setShowAdd(false);
    } catch (caught) {
      setError(caught instanceof Error && caught.message ? caught.message : "Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  async function confirmAppointment() {
    if (!journey || !canConfirm) return;
    const previous = dependents;
    setDependents((current) => current.map((dependent) => dependent.id === selected?.id && dependent.journey
      ? {
          ...dependent,
          journey: {
            ...dependent.journey,
            action: dependent.journey.action
              ? {
                  ...dependent.journey.action,
                  instruction: "Nothing needed from you right now.",
                  title: "Waiting on clinic"
                }
              : undefined,
            currentStage: "appointment_confirmed",
            responsibleParty: "clinic"
          }
        }
      : dependent));
    setError("");
    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(journey.reference)}/confirm-appointment`, { method: "POST" });
      if (!response.ok) throw new Error();
      router.refresh();
    } catch {
      setDependents(previous);
      setError("Something did not update. Try again.");
    }
  }

  return (
    <main className="grid gap-4">
      <header className="flex items-center justify-between gap-4">
        <div>
          <p className="text-sm font-medium text-ayati-teal">Caregiver</p>
          <h1 className="text-3xl font-medium text-ayati-ink">My Family</h1>
        </div>
        <div className="flex items-center gap-1 sm:gap-2">
          <button aria-label="Add a dependant" type="button" onClick={() => setShowAdd((value) => !value)} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md bg-ayati-teal px-3 text-sm font-medium text-white sm:px-4">
            <Plus className="h-4 w-4" aria-hidden="true" />
            <span className="sm:hidden">Add</span>
            <span className="hidden sm:inline">Add a dependant</span>
          </button>
          <SignOutButton />
        </div>
      </header>

      {showAdd ? (
        <form action={requestDependent} className="grid gap-3 rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line sm:grid-cols-2">
          <CapsuleInput label="Name" name="name" required />
          <CapsuleInput label="Phone" name="phone" placeholder="+971..." required />
          <CapsuleInput label="Relationship" name="relationship" required />
          <CapsuleInput label="City" name="city" />
          <div className="sm:col-span-2 flex items-center gap-3">
            <button disabled={isSaving} className="focus-ring min-h-11 rounded-md bg-ayati-teal px-5 text-sm font-medium text-white">{isSaving ? "Sending" : "Request access"}</button>
            <span className="text-sm text-ayati-muted">Journey access starts only after consent.</span>
          </div>
        </form>
      ) : null}

      {error ? <p role="alert" className="rounded-md bg-rose-50 p-3 text-sm font-medium text-rose-700">{error}</p> : null}

      {dependents.length ? (
        <section aria-label="Dependants" className="flex gap-3 overflow-x-auto pb-1">
          {dependents.map((dependent) => (
            <div className="min-w-56" key={dependent.id}>
              <DependentCard
                active={dependent.id === selected?.id}
                label={dependent.relationship}
                meta={currentCopy(dependent)}
                onClick={() => {
                  setSelectedId(dependent.id);
                  trackPilotEvent({ eventName: "caregiver_switched", metadata: { target: "dependent" }, surface: "caregiver" });
                }}
                title={dependent.name}
              />
            </div>
          ))}
        </section>
      ) : (
        <section className="rounded-md bg-white p-5 text-sm text-ayati-muted shadow-sm ring-1 ring-ayati-line">No dependants are linked yet.</section>
      )}

      {selected ? (
        <section className="grid min-w-0 gap-4 lg:grid-cols-[1.2fr_0.8fr]">
          <div className="min-w-0 rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-sm font-medium text-ayati-teal">{selected.relationship}</p>
                <h2 className="text-3xl font-medium text-ayati-ink">{selected.name}</h2>
                <p className="mt-2 text-sm font-medium text-ayati-muted">{currentCopy(selected)}</p>
              </div>
              <span className="inline-flex min-h-11 items-center gap-2 rounded-full bg-ayati-paper px-3 text-sm font-medium text-ayati-ink">
                {selected.consentStatus === "active" ? <CheckCircle2 className="h-4 w-4 text-emerald-700" /> : <Clock3 className="h-4 w-4 text-amber-700" />}
                {selected.consentStatus}
              </span>
            </div>

            {journey ? (
              <div className="mt-5 min-w-0">
                <TimelineDots currentStage={railStage(journey.currentStage)} />
                {canConfirm ? (
                  <button type="button" onClick={() => void confirmAppointment()} className="focus-ring mt-5 min-h-11 rounded-md bg-ayati-teal px-5 text-sm font-medium text-white">Confirm appointment</button>
                ) : (
                  <p className="mt-5 text-sm font-medium text-ayati-muted">{journey.action?.instruction ?? "Nothing needed from you right now."}</p>
                )}
              </div>
            ) : (
              <p className="mt-5 flex items-start gap-2 rounded-md bg-ayati-paper p-4 text-sm text-ayati-muted">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ayati-teal" /> Journey details remain private until consent is active.
              </p>
            )}
          </div>

          <div className="grid content-start gap-3">
            <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
              <summary className="focus-ring flex cursor-pointer list-none items-center justify-between text-sm font-medium text-ayati-ink">Journey updates <ChevronDown className="h-4 w-4" /></summary>
              <ol className="mt-3 grid gap-3">
                {journey?.events.length ? journey.events.map((event) => (
                  <li key={event.id} className="border-s-2 border-ayati-line ps-3 text-sm">
                    <p className="font-medium text-ayati-ink">{event.label}</p>
                    <time className="text-xs text-ayati-muted">{formatTime(event.createdAt)}</time>
                  </li>
                )) : <li className="text-sm text-ayati-muted">No journey updates.</li>}
              </ol>
            </details>
            <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
              <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Details</summary>
              <p className="mt-3 text-sm text-ayati-muted">{selected.city || "City not set"} · {selected.language || "Language not set"}</p>
            </details>
            <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
              <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Support</summary>
              <p className="mt-3 text-sm text-ayati-muted">Clinic contact details appear after they are verified.</p>
            </details>
          </div>
        </section>
      ) : null}
    </main>
  );
}
