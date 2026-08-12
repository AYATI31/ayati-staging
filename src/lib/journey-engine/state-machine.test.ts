import { describe, expect, it } from "vitest";
import { canTransition, deriveJourneyPriority, nextStageForEvent } from "@/lib/journey-engine/state-machine";

describe("AYATI journey transitions", () => {
  it("confirms only an offered appointment", () => {
    expect(canTransition("appointment_offered", "APPOINTMENT_CONFIRMED")).toBe(true);
    expect(canTransition("reviewing", "APPOINTMENT_CONFIRMED")).toBe(false);
    expect(nextStageForEvent("appointment_offered", "APPOINTMENT_CONFIRMED")).toBe("appointment_confirmed");
  });

  it("cannot complete care before confirmation", () => {
    expect(canTransition("appointment_offered", "CARE_COMPLETED")).toBe(false);
    expect(canTransition("appointment_confirmed", "CARE_COMPLETED")).toBe(true);
  });

  it("explains deterministic priority without fake confidence", () => {
    expect(deriveJourneyPriority({
      responsibleParty: "patient",
      stage: "appointment_offered",
      updatedAt: "2026-08-10T00:00:00.000Z",
      urgency: "routine"
    }, new Date("2026-08-11T00:00:00.000Z"))).toEqual({
      level: "high",
      reason: "Appointment offer has awaited a response for 24h",
      waitingHours: 24
    });
  });
});
