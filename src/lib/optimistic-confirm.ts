import type { LockedJourneyStage } from "@/components/TimelineDots";

export type OptimisticConfirmState = {
  error?: string;
  isPending: boolean;
  stage: LockedJourneyStage;
  statusText: string;
};

export function applyOptimisticAppointmentConfirm(state: OptimisticConfirmState): OptimisticConfirmState {
  return {
    ...state,
    error: undefined,
    isPending: true,
    stage: "appointment_confirmed",
    statusText: "Appointment confirmed."
  };
}

export function rollbackOptimisticAppointmentConfirm(
  previousState: OptimisticConfirmState,
  error = "Could not confirm the appointment. Try again."
): OptimisticConfirmState {
  return {
    ...previousState,
    error,
    isPending: false
  };
}

export function settleOptimisticAppointmentConfirm(state: OptimisticConfirmState): OptimisticConfirmState {
  return {
    ...state,
    error: undefined,
    isPending: false
  };
}
