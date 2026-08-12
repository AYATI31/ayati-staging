import { describe, expect, it } from "vitest";
import {
  applyOptimisticAppointmentConfirm,
  rollbackOptimisticAppointmentConfirm,
  settleOptimisticAppointmentConfirm,
  type OptimisticConfirmState
} from "@/lib/optimistic-confirm";

const previous: OptimisticConfirmState = {
  isPending: false,
  stage: "appointment_offered",
  statusText: "Appointment option available."
};

describe("optimistic appointment confirmation", () => {
  it("advances immediately and settles", () => {
    const optimistic = applyOptimisticAppointmentConfirm(previous);
    expect(optimistic).toMatchObject({ error: undefined, isPending: true, stage: "appointment_confirmed", statusText: "Appointment confirmed." });
    expect(settleOptimisticAppointmentConfirm(optimistic)).toMatchObject({ error: undefined, isPending: false, stage: "appointment_confirmed" });
  });

  it("restores the offered state after failure", () => {
    expect(rollbackOptimisticAppointmentConfirm(previous, "Network failed.")).toEqual({
      ...previous,
      error: "Network failed.",
      isPending: false
    });
  });
});
