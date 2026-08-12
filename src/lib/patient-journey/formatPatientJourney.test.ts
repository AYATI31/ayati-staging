import { describe, expect, it } from "vitest";
import { formatPatientJourney, inferPatientJourneyLocale } from "./formatPatientJourney";
import type { PatientJourneyTimelineItem } from "@/types";

const duplicateTimeline: PatientJourneyTimelineItem[] = [
  {
    createdAt: "2026-06-29T08:00:00.000Z",
    description: "Status updated to Contacted.",
    eventKey: "clinic_reviewed",
    id: "contacted-1",
    label: "Status updated"
  },
  {
    createdAt: "2026-06-29T08:02:00.000Z",
    description: "Status updated to Contacted.",
    eventKey: "clinic_reviewed",
    id: "contacted-2",
    label: "Status updated"
  },
  {
    createdAt: "2026-06-29T08:10:00.000Z",
    description: "Appointment booked.",
    eventKey: "appointment_booked",
    id: "booked-1",
    label: "Status updated"
  },
  {
    createdAt: "2026-06-29T08:12:00.000Z",
    description: "Appointment booked again.",
    eventKey: "appointment_booked",
    id: "booked-2",
    label: "Status updated"
  }
];

describe("patient journey formatter", () => {
  it("maps states, removes duplicate noise, and supports RTL", () => {
  const newJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    reference: "AYATI-TEST",
    signal: "new",
    timeline: []
  });
  expect(newJourney.metaStage).toBe("request_received");
  expect(newJourney.journeyStatus).toBe("RECEIVED");
  expect(newJourney.ownership).toBe("clinic");
  expect(newJourney.goalLabel).toBe("Goal: Book your visit");
  expect(newJourney.confidenceRailStages.filter((stage) => stage.state === "current")).toHaveLength(1);

  const insuranceJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    reference: "AYATI-TEST",
    signal: "insurance_requested",
    timeline: duplicateTimeline
  });
  expect(insuranceJourney.metaStage).toBe("action_needed");
  expect(insuranceJourney.journeyStatus).toBe("ACTION_REQUIRED");
  expect(insuranceJourney.ownership).toBe("patient");
  expect(insuranceJourney.headline).toBe("Insurance information needed.");
  expect(insuranceJourney.patientSafeTimeline).toHaveLength(2);
  expect(insuranceJourney.patientSafeTimeline[0]?.label).toBe("Clinic reviewed your request");
  expect(insuranceJourney.patientSafeTimeline[1]?.label).toBe("Appointment confirmed");
  expect(insuranceJourney.patientSafeTimeline.some((item) => item.label === "Status updated")).toBe(false);

  const appointmentJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    reference: "AYATI-TEST",
    signal: "appointment_offered",
    timeline: [
      {
        createdAt: "2026-06-29T09:00:00.000Z",
        description: "Appointment option offered.",
        eventKey: "appointment_offered",
        id: "appointment-offered",
        label: "Status updated"
      }
    ]
  });
  expect(appointmentJourney.metaStage).toBe("action_needed");
  expect(appointmentJourney.needsPatientAction).toBe(true);
  expect(appointmentJourney.headline).toBe("Appointment option available.");
  expect(appointmentJourney.nextAction).toBe("Choose or confirm your appointment time.");

  const bookedJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    reference: "AYATI-TEST",
    signal: "booked",
    timeline: duplicateTimeline
  });
  expect(bookedJourney.metaStage).toBe("booked");
  expect(bookedJourney.journeyStatus).toBe("BOOKED");
  expect(bookedJourney.ownership).toBe("none");
  expect(bookedJourney.goalLabel).toBe("Goal reached: Visit booked");
  expect(bookedJourney.confidenceRailStages.filter((stage) => stage.state === "current")).toHaveLength(1);

  const completedJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    reference: "AYATI-TEST",
    signal: "continuity_complete",
    timeline: [
      {
        createdAt: "2026-06-29T10:00:00.000Z",
        description: "Journey completed.",
        eventKey: "care_step_completed",
        id: "completed",
        label: "Status updated"
      }
    ]
  });
  expect(completedJourney.metaStage).toBe("care_step_completed");
  expect(completedJourney.journeyStatus).toBe("CLOSED");
  expect(completedJourney.ownership).toBe("none");
  expect(completedJourney.patientSafeTimeline[0]?.label).toBe("Care step completed");

  const arabicJourney = formatPatientJourney({
    clinicName: "Bayt Dental Care",
    locale: "ar",
    reference: "AYATI-TEST",
    signal: "booked",
    timeline: duplicateTimeline
  });
  expect(inferPatientJourneyLocale("Arabic")).toBe("ar");
  expect(arabicJourney.direction).toBe("rtl");
  expect(arabicJourney.confidenceRailStages[0]?.id).toBe("CLOSED");
  expect(arabicJourney.confidenceRailStages.at(-1)?.id).toBe("RECEIVED");
  expect(arabicJourney.confidenceRailStages.filter((stage) => stage.state === "current")).toHaveLength(1);
  });
});
