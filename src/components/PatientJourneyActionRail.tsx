"use client";

import { useState } from "react";
import { PrimaryAction } from "@/components/ui/confidence";
import { TimelineDots, type LockedJourneyStage } from "@/components/TimelineDots";
import {
  applyOptimisticAppointmentConfirm,
  rollbackOptimisticAppointmentConfirm,
  settleOptimisticAppointmentConfirm,
  type OptimisticConfirmState
} from "@/lib/optimistic-confirm";
import { trackPilotEvent } from "@/lib/pilot/analytics-client";

export function PatientJourneyActionRail({
  actionLabel,
  careActionId,
  currentStage,
  direction = "ltr",
  isAppointmentOffer,
  needsPatientAction,
  reference,
  statusText
}: {
  actionLabel?: string;
  careActionId?: string;
  currentStage: LockedJourneyStage;
  direction?: "ltr" | "rtl";
  isAppointmentOffer: boolean;
  needsPatientAction: boolean;
  reference: string;
  statusText: string;
}) {
  const [state, setState] = useState<OptimisticConfirmState>({
    isPending: false,
    stage: currentStage,
    statusText
  });
  const [informationShared, setInformationShared] = useState(false);

  const confirmAppointment = async () => {
    const previousState = state;
    trackPilotEvent({ eventName: "appointment_confirm_clicked", reference, surface: "patient" });
    setState(applyOptimisticAppointmentConfirm(previousState));

    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/confirm-appointment`, {
        method: "POST"
      });

      if (!response.ok) {
        setState(rollbackOptimisticAppointmentConfirm(previousState, "Something did not update. Try again."));
        return;
      }

      setState((current) => settleOptimisticAppointmentConfirm(current));
      trackPilotEvent({ eventName: "appointment_confirm_success", reference, surface: "patient" });
    } catch {
      trackPilotEvent({ eventName: "error_encountered", metadata: { target: "appointment_confirm" }, reference, surface: "patient" });
      setState(rollbackOptimisticAppointmentConfirm(previousState, "Something did not update. Try again."));
    }
  };

  const confirmInformationShared = async () => {
    if (!careActionId || state.isPending) return;

    setInformationShared(true);
    setState((current) => ({ ...current, error: undefined, isPending: true }));
    trackPilotEvent({ eventName: "document_action_started", reference, surface: "patient" });

    try {
      const response = await fetch(`/api/patient/care-actions/${encodeURIComponent(careActionId)}/confirm-completed`, {
        body: JSON.stringify({ reference }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; persisted?: boolean };

      if (!response.ok || !result.persisted) {
        setInformationShared(false);
        setState((current) => ({
          ...current,
          error: result.error ?? "Something did not update. Try again.",
          isPending: false
        }));
        return;
      }

      setState((current) => ({ ...current, error: undefined, isPending: false }));
    } catch {
      setInformationShared(false);
      setState((current) => ({ ...current, error: "Something did not update. Try again.", isPending: false }));
      trackPilotEvent({ eventName: "error_encountered", metadata: { target: "information_shared" }, reference, surface: "patient" });
    }
  };

  const actionNeeded = needsPatientAction && state.stage !== "appointment_confirmed" && !informationShared;

  return (
    <section aria-label="Journey progress" className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line" dir={direction}>
      <TimelineDots currentStage={state.stage} direction={direction} />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        {actionNeeded && isAppointmentOffer ? (
          <PrimaryAction type="button" disabled={state.isPending} onClick={confirmAppointment} className="w-fit">
            {state.isPending ? "Confirming" : "Confirm appointment"}
          </PrimaryAction>
        ) : null}
        {actionNeeded && !isAppointmentOffer && actionLabel && careActionId ? (
          <PrimaryAction type="button" disabled={state.isPending} onClick={confirmInformationShared} className="w-fit">
            {state.isPending ? "Updating" : actionLabel}
          </PrimaryAction>
        ) : null}
        {actionNeeded && !isAppointmentOffer && actionLabel && !careActionId ? (
          <a href="#support" className="focus-ring min-h-11 rounded-full px-3 py-3 text-sm font-medium text-ayati-teal">
            Contact support
          </a>
        ) : null}
        {!actionNeeded ? <p className="text-sm font-medium text-ayati-muted">Nothing needed right now</p> : null}
        {actionNeeded && isAppointmentOffer ? (
          <a href="#support" className="focus-ring min-h-11 rounded-full px-3 py-3 text-sm font-medium text-ayati-muted hover:text-ayati-ink">
            Reschedule
          </a>
        ) : null}
      </div>
      {state.error ? (
        <p role="alert" className="mt-3 rounded-md bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
      {state.stage === "appointment_confirmed" ? (
        <p role="status" className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
          Appointment confirmed.
        </p>
      ) : null}
      {informationShared && !state.error ? (
        <p role="status" className="mt-3 rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
          Information shared. The clinic can continue.
        </p>
      ) : null}
    </section>
  );
}
