import type { JourneyTransitionMetadata } from "@/lib/journey-engine/types";

export function serializeJourneyTransitionMetadata(metadata: JourneyTransitionMetadata) {
  return Object.fromEntries(
    Object.entries({
      due_at: metadata.dueAt,
      patient_copy: metadata.patientCopy,
      patient_copy_ar: metadata.patientCopyAr,
      requirement_id: metadata.requirementId,
      requirement_label: metadata.requirementLabel,
      requirement_source: metadata.requirementSource,
      requirement_type: metadata.requirementType,
      responsible_party: metadata.responsibleParty,
      starts_at: metadata.startsAt,
      timezone: metadata.timezone,
      verification_status: metadata.verificationStatus
    }).filter((entry) => entry[1] !== undefined)
  );
}
