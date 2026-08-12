"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { PrimaryAction } from "@/components/ui/confidence";
import {
  applyOptimisticAppointmentConfirm,
  rollbackOptimisticAppointmentConfirm,
  settleOptimisticAppointmentConfirm,
  type OptimisticConfirmState
} from "@/lib/optimistic-confirm";
import type { LockedJourneyStage } from "@/components/TimelineDots";

export function ConfirmAppointmentAction({
  initialStage = "appointment_offered",
  reference,
  statusText = "Appointment option available."
}: {
  initialStage?: LockedJourneyStage;
  reference: string;
  statusText?: string;
}) {
  const router = useRouter();
  const [state, setState] = useState<OptimisticConfirmState>({
    isPending: false,
    stage: initialStage,
    statusText
  });

  const confirmAppointment = async () => {
    const previousState = state;
    setState(applyOptimisticAppointmentConfirm(previousState));

    try {
      const response = await fetch(`/api/inquiries/${encodeURIComponent(reference)}/confirm-appointment`, {
        method: "POST"
      });

      if (!response.ok) {
        const result = (await response.json().catch(() => ({}))) as { error?: string };
        setState(rollbackOptimisticAppointmentConfirm(previousState, result.error));
        return;
      }

      setState((current) => settleOptimisticAppointmentConfirm(current));
      router.refresh();
    } catch {
      setState(rollbackOptimisticAppointmentConfirm(previousState));
    }
  };

  if (state.stage === "appointment_confirmed") {
    return (
      <div className="grid gap-2">
        <p role="status" className="rounded-md bg-emerald-50 px-3 py-2 text-sm font-medium text-emerald-700">
          {state.statusText}
        </p>
        {state.error ? (
          <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
            {state.error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div className="grid gap-2">
      <PrimaryAction type="button" disabled={state.isPending} onClick={confirmAppointment} className="w-fit">
        {state.isPending ? "Confirming" : "Confirm appointment"}
      </PrimaryAction>
      {state.error ? (
        <p role="alert" className="rounded-md bg-rose-50 px-3 py-2 text-sm font-medium text-rose-700">
          {state.error}
        </p>
      ) : null}
    </div>
  );
}
