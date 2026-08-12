import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import type { Json } from "@/lib/supabase/database.types";
import type {
  CanonicalJourneyStage,
  JourneyActorType,
  JourneyActionStatus,
  JourneyResponsibleParty,
  JourneyTransitionMetadata,
  JourneyTransitionResult
} from "@/lib/journey-engine/types";
import type { InquiryCreationInput } from "@/lib/journey-engine/schemas";
import { serializeJourneyTransitionMetadata } from "@/lib/journey-engine/metadata";

type RawTransitionResult = {
  reference?: unknown;
  journey_id?: unknown;
  previous_stage?: unknown;
  stage?: unknown;
  responsible_party?: unknown;
  blocking_reason?: unknown;
  action_status?: unknown;
  current_action_id?: unknown;
  appointment_id?: unknown;
  requirement_id?: unknown;
  idempotent?: unknown;
};

function optionalString(value: unknown) {
  return typeof value === "string" && value ? value : undefined;
}

export async function createCanonicalInquiry(input: InquiryCreationInput, idempotencyKey: string) {
  const supabase = createSupabaseAdminClient();
  const payload: Record<string, Json | undefined> = {
    accessibility_needs: input.accessibilityNeeds,
    budget_preference: input.budgetPreference,
    clinic_slug: input.clinicSlug,
    contact_value: input.contact,
    duration: input.duration,
    has_reports: input.hasReports,
    insurance_provider: input.insuranceProvider,
    is_demo: process.env.NEXT_PUBLIC_AYATI_MODE === "demo",
    patient_for: input.patientFor,
    patient_name: input.name,
    preferred_language: input.preferredLanguage,
    preferred_language_code: input.preferredLanguageCode,
    reference: input.reference,
    service_interest: input.concern,
    summary: input.summary,
    urgency: input.urgency.toLowerCase(),
    worry: input.worry
  };
  const { data, error } = await supabase.rpc("create_ayati_pilot_inquiry", {
    p_idempotency_key: idempotencyKey,
    p_payload: payload as Json
  });

  if (error) throw error;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Journey creation returned an invalid result.");

  const result = data as Record<string, Json | undefined>;
  if (typeof result.reference !== "string" || typeof result.journey_id !== "string") {
    throw new Error("Journey creation did not return an identity.");
  }

  return {
    idempotent: result.idempotent === true,
    journeyId: result.journey_id,
    reference: result.reference,
    stage: result.stage
  };
}

export async function transitionJourney({
  actorId,
  actorType,
  eventType,
  idempotencyKey,
  metadata,
  reference
}: {
  actorId?: string;
  actorType: JourneyActorType;
  eventType: string;
  idempotencyKey: string;
  metadata: JourneyTransitionMetadata;
  reference: string;
}): Promise<JourneyTransitionResult> {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.rpc("transition_ayati_journey", {
    p_actor_id: actorId ?? null,
    p_actor_type: actorType,
    p_event_type: eventType,
    p_idempotency_key: idempotencyKey,
    p_metadata: serializeJourneyTransitionMetadata(metadata) as Json,
    p_reference: reference
  });

  if (error) throw error;
  if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("Journey transition returned an invalid result.");

  const result = data as RawTransitionResult;
  if (typeof result.reference !== "string" || typeof result.journey_id !== "string" || typeof result.stage !== "string") {
    throw new Error("Journey transition did not return a canonical state.");
  }

  return {
    actionStatus: result.action_status as JourneyActionStatus,
    appointmentId: optionalString(result.appointment_id),
    blockingReason: optionalString(result.blocking_reason),
    currentActionId: optionalString(result.current_action_id),
    idempotent: result.idempotent === true,
    journeyId: result.journey_id,
    previousStage: result.previous_stage as CanonicalJourneyStage,
    reference: result.reference,
    requirementId: optionalString(result.requirement_id),
    responsibleParty: result.responsible_party as JourneyResponsibleParty,
    stage: result.stage as CanonicalJourneyStage
  };
}
