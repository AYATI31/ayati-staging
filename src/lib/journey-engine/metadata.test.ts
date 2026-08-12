import { describe, expect, it } from "vitest";
import { serializeJourneyTransitionMetadata } from "@/lib/journey-engine/metadata";

describe("serializeJourneyTransitionMetadata", () => {
  it("maps the API contract to the PostgreSQL metadata contract", () => {
    expect(serializeJourneyTransitionMetadata({
      patientCopy: "Bring your insurance card.",
      requirementLabel: "Insurance card",
      requirementType: "insurance",
      responsibleParty: "caregiver",
      startsAt: "2026-08-15T06:30:00.000Z",
      timezone: "Asia/Dubai"
    })).toEqual({
      patient_copy: "Bring your insurance card.",
      requirement_label: "Insurance card",
      requirement_type: "insurance",
      responsible_party: "caregiver",
      starts_at: "2026-08-15T06:30:00.000Z",
      timezone: "Asia/Dubai"
    });
  });

  it("omits absent values", () => {
    expect(serializeJourneyTransitionMetadata({})).toEqual({});
  });
});
