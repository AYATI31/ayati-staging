import "server-only";

import {
  canTransitionCareAction,
  careActionEventForTransition,
  patientCopyForCareAction,
  responsiblePartyForStatus
} from "@/lib/care-actions/state";
import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import type { Database, Json } from "@/lib/supabase/database.types";
import type {
  CareAction,
  CareActionActorType,
  CareActionBlockerType,
  CareActionEvent,
  CareActionEventType,
  CareActionIntervention,
  CareActionInterventionOutcome,
  CareActionInterventionType,
  CareActionOutcome,
  CareActionPilotMetrics,
  CareActionQueueSnapshot,
  CareActionResponsibleParty,
  CareActionStatus,
  CareActionType,
  PatientCareActionSummary
} from "@/types";

type CareActionRow = Database["public"]["Tables"]["care_actions"]["Row"];
type CareActionInsert = Database["public"]["Tables"]["care_actions"]["Insert"];
type CareActionEventRow = Database["public"]["Tables"]["care_action_events"]["Row"];
type CareActionInterventionRow = Database["public"]["Tables"]["care_action_interventions"]["Row"];
type CareActionOutcomeRow = Database["public"]["Tables"]["care_action_outcomes"]["Row"];
type ClinicRow = Database["public"]["Tables"]["clinics"]["Row"];

export type CreateCareActionInput = {
  clinicSlug: string;
  inquiryReference?: string;
  patientDisplayName: string;
  patientPhone?: string;
  title: string;
  patientInstruction: string;
  actionType: CareActionType;
  status?: CareActionStatus;
  responsibleParty?: CareActionResponsibleParty;
  blockerType?: CareActionBlockerType;
  requiredBefore?: string;
  dueAt?: string;
  sourceReference?: string;
};

export type TransitionCareActionInput = {
  actorType?: CareActionActorType;
  blockerType?: CareActionBlockerType | null;
  metadata?: Record<string, string | number | boolean | null>;
  responsibleParty?: CareActionResponsibleParty;
  status: CareActionStatus;
};

export type CreateCareActionInterventionInput = {
  interventionType: CareActionInterventionType;
  notes?: string;
  outcome?: CareActionInterventionOutcome;
};

function optionalText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function last4(value?: string | null) {
  const digits = (value ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-4) : null;
}

function asMetadata(value?: Record<string, string | number | boolean | null>): Json {
  return value ?? {};
}

function getPilotOverride() {
  const value = process.env.CARE_ACTIONS_PILOT?.trim().toLowerCase();
  if (value === "true") return true;
  if (value === "false") return false;
  return null;
}

function isMissingCareActionRelationError(error: unknown) {
  if (!error || typeof error !== "object") return false;

  const maybeError = error as { code?: string; message?: string };
  return maybeError.code === "PGRST205" || Boolean(maybeError.message?.includes("care_actions"));
}

function mapCareAction(row: CareActionRow, clinicById: Record<string, Pick<ClinicRow, "name" | "slug">> = {}): CareAction {
  const clinic = clinicById[row.organization_id];

  return {
    actionType: row.action_type,
    blockerType: row.blocker_type ?? undefined,
    cancelledAt: row.cancelled_at ?? undefined,
    completedAt: row.completed_at ?? undefined,
    createdAt: row.created_at,
    dueAt: row.due_at ?? undefined,
    id: row.id,
    inquiryId: row.inquiry_id ?? undefined,
    nothingRequiredFromPatient: row.nothing_required_from_patient,
    organizationId: row.organization_id,
    organizationName: clinic?.name,
    organizationSlug: clinic?.slug,
    patientDisplayName: row.patient_display_name,
    patientId: row.patient_id ?? undefined,
    patientInstruction: row.patient_instruction,
    patientPhoneLast4: row.patient_phone_last4 ?? undefined,
    publicReference: row.public_reference,
    requiredBefore: row.required_before ?? undefined,
    responsibleParty: row.responsible_party,
    sourceReference: row.source_reference ?? undefined,
    sourceSystem: row.source_system ?? undefined,
    sourceType: row.source_type,
    status: row.status,
    title: row.title,
    updatedAt: row.updated_at
  };
}

function mapCareActionEvent(row: CareActionEventRow): CareActionEvent {
  return {
    actorId: row.actor_id ?? undefined,
    actorType: row.actor_type,
    careActionId: row.care_action_id,
    createdAt: row.created_at,
    eventType: row.event_type,
    fromStatus: row.from_status as CareActionStatus | undefined,
    id: row.id,
    metadata: typeof row.metadata === "object" && row.metadata && !Array.isArray(row.metadata) ? row.metadata as Record<string, string | number | boolean | null> : {},
    organizationId: row.organization_id,
    toStatus: row.to_status as CareActionStatus | undefined
  };
}

function mapCareActionIntervention(row: CareActionInterventionRow): CareActionIntervention {
  return {
    careActionId: row.care_action_id,
    createdAt: row.created_at,
    id: row.id,
    interventionType: row.intervention_type,
    notes: row.notes ?? undefined,
    organizationId: row.organization_id,
    outcome: row.outcome,
    performedAt: row.performed_at
  };
}

function mapCareActionOutcome(row: CareActionOutcomeRow): CareActionOutcome {
  return {
    careActionId: row.care_action_id,
    createdAt: row.created_at,
    id: row.id,
    organizationId: row.organization_id,
    outcomeType: row.outcome_type,
    staffTouchCount: row.staff_touch_count ?? undefined,
    timeToCompletionSeconds: row.time_to_completion_seconds ?? undefined,
    verifiedAt: row.verified_at ?? undefined
  };
}

async function readClinicBySlug(clinicSlug: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("clinics")
    .select("id, slug, name, status, emirate, area")
    .eq("slug", clinicSlug)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function readInquiryByReference(reference?: string) {
  if (!reference) return null;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select("*")
    .eq("public_reference", reference)
    .maybeSingle();

  if (error) throw error;
  return data;
}

async function isPilotEnabledForOrganization(organizationId: string) {
  const override = getPilotOverride();

  if (override !== null) {
    return override;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("care_action_pilot_organizations")
    .select("enabled")
    .eq("organization_id", organizationId)
    .maybeSingle();

  if (error) throw error;
  return Boolean(data?.enabled);
}

async function recordCareActionEvent({
  action,
  actorType,
  eventType,
  fromStatus,
  metadata,
  toStatus
}: {
  action: Pick<CareActionRow, "id" | "organization_id" | "status">;
  actorType: CareActionActorType;
  eventType: CareActionEventType;
  fromStatus?: CareActionStatus | null;
  metadata?: Record<string, string | number | boolean | null>;
  toStatus?: CareActionStatus | null;
}) {
  const supabase = createSupabaseAdminClient();
  const { error } = await supabase.from("care_action_events").insert({
    actor_type: actorType,
    care_action_id: action.id,
    event_type: eventType,
    from_status: fromStatus ?? null,
    metadata: asMetadata(metadata),
    organization_id: action.organization_id,
    to_status: toStatus ?? null
  });

  if (error) throw error;
}

async function fetchCareActionRelations(actionIds: string[]) {
  if (!actionIds.length) {
    return {
      events: [],
      interventions: [],
      outcomes: []
    };
  }

  const supabase = createSupabaseAdminClient();
  const [eventsResult, interventionsResult, outcomesResult] = await Promise.all([
    supabase.from("care_action_events").select("*").in("care_action_id", actionIds).order("created_at", { ascending: false }),
    supabase.from("care_action_interventions").select("*").in("care_action_id", actionIds).order("created_at", { ascending: false }),
    supabase.from("care_action_outcomes").select("*").in("care_action_id", actionIds).order("created_at", { ascending: false })
  ]);

  if (eventsResult.error) throw eventsResult.error;
  if (interventionsResult.error) throw interventionsResult.error;
  if (outcomesResult.error) throw outcomesResult.error;

  return {
    events: (eventsResult.data ?? []).map(mapCareActionEvent),
    interventions: (interventionsResult.data ?? []).map(mapCareActionIntervention),
    outcomes: (outcomesResult.data ?? []).map(mapCareActionOutcome)
  };
}

function calculateMedian(values: number[]) {
  if (!values.length) return undefined;

  const sorted = [...values].sort((a, b) => a - b);
  const midpoint = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? Math.round((sorted[midpoint - 1] + sorted[midpoint]) / 2) : sorted[midpoint];
}

function calculateMetrics(actions: CareAction[], interventions: CareActionIntervention[], outcomes: CareActionOutcome[]): CareActionPilotMetrics {
  const now = Date.now();
  const blockerCounts = new Map<string, number>();

  for (const action of actions) {
    if (action.blockerType) {
      blockerCounts.set(action.blockerType, (blockerCounts.get(action.blockerType) ?? 0) + 1);
    }
  }

  const completed = actions.filter((action) => action.status === "completed");

  return {
    active: actions.filter((action) => action.status !== "completed" && action.status !== "cancelled").length,
    averageStaffInterventionsPerAction: actions.length ? Number((interventions.length / actions.length).toFixed(2)) : 0,
    completed: completed.length,
    completionRate: actions.length ? Number((completed.length / actions.length).toFixed(2)) : 0,
    medianTimeToCompletionSeconds: calculateMedian(outcomes.flatMap((outcome) => typeof outcome.timeToCompletionSeconds === "number" ? [outcome.timeToCompletionSeconds] : [])),
    overdue: actions.filter((action) => action.dueAt && new Date(action.dueAt).getTime() < now && action.status !== "completed" && action.status !== "cancelled").length,
    topBlockers: [...blockerCounts.entries()]
      .map(([blockerType, count]) => ({ blockerType, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 5),
    total: actions.length,
    waitingOnClinic: actions.filter((action) => action.status === "waiting_on_clinic").length,
    waitingOnPatient: actions.filter((action) => action.status === "waiting_on_patient").length,
    waitingOnPayer: actions.filter((action) => action.status === "waiting_on_payer").length
  };
}

export async function getCareActionQueue({
  clinicSlug
}: {
  clinicSlug: string;
}): Promise<CareActionQueueSnapshot> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      actions: [],
      enabled: false,
      events: [],
      interventions: [],
      outcomes: [],
      persisted: false,
      reason: "Supabase server environment variables are not configured."
    };
  }

  const clinic = await readClinicBySlug(clinicSlug);

  if (!clinic) {
    return {
      actions: [],
      enabled: false,
      events: [],
      interventions: [],
      organizationSlug: clinicSlug,
      outcomes: [],
      persisted: true,
      reason: "Organization not found."
    };
  }

  let enabled = false;

  try {
    enabled = await isPilotEnabledForOrganization(clinic.id);
  } catch (error) {
    if (isMissingCareActionRelationError(error)) {
      return {
        actions: [],
        enabled: false,
        events: [],
        interventions: [],
        organizationSlug: clinic.slug,
        outcomes: [],
        persisted: true,
        reason: "Care Action migration has not been applied."
      };
    }

    throw error;
  }

  if (!enabled) {
    return {
      actions: [],
      enabled: false,
      events: [],
      interventions: [],
      organizationSlug: clinic.slug,
      outcomes: [],
      persisted: true,
      reason: "Care Actions pilot is not enabled for this organization."
    };
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("care_actions")
    .select("*")
    .eq("organization_id", clinic.id)
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false })
    .limit(100);

  if (error) {
    if (isMissingCareActionRelationError(error)) {
      return {
        actions: [],
        enabled: false,
        events: [],
        interventions: [],
        organizationSlug: clinic.slug,
        outcomes: [],
        persisted: true,
        reason: "Care Action migration has not been applied."
      };
    }

    throw error;
  }

  const actions = (data ?? []).map((row) => mapCareAction(row, { [clinic.id]: clinic }));
  const relations = await fetchCareActionRelations(actions.map((action) => action.id));

  return {
    actions,
    enabled,
    events: relations.events,
    interventions: relations.interventions,
    metrics: calculateMetrics(actions, relations.interventions, relations.outcomes),
    organizationSlug: clinic.slug,
    outcomes: relations.outcomes,
    persisted: true
  };
}

export async function createCareAction(input: CreateCareActionInput) {
  const clinic = await readClinicBySlug(input.clinicSlug);

  if (!clinic) {
    return {
      persisted: false,
      reason: "Organization not found."
    };
  }

  if (!(await isPilotEnabledForOrganization(clinic.id))) {
    return {
      persisted: false,
      reason: "Care Actions pilot is not enabled for this organization."
    };
  }

  const inquiry = await readInquiryByReference(input.inquiryReference);
  const linkedPatientId = (inquiry as { patient_id?: string | null } | null)?.patient_id ?? null;
  const status = input.status ?? "waiting_on_patient";
  const responsibleParty = input.responsibleParty ?? responsiblePartyForStatus(status);
  const now = new Date().toISOString();
  const payload: CareActionInsert = {
    action_type: input.actionType,
    blocker_type: input.blockerType ?? null,
    cancelled_at: status === "cancelled" ? now : null,
    completed_at: status === "completed" ? now : null,
    due_at: optionalText(input.dueAt),
    inquiry_id: inquiry?.id ?? null,
    nothing_required_from_patient: responsibleParty !== "patient",
    organization_id: clinic.id,
    patient_display_name: input.patientDisplayName,
    patient_id: linkedPatientId,
    patient_instruction: input.patientInstruction,
    patient_phone_last4: last4(input.patientPhone),
    required_before: optionalText(input.requiredBefore),
    responsible_party: responsibleParty,
    source_reference: optionalText(input.sourceReference ?? input.inquiryReference),
    source_type: "manual",
    status,
    title: input.title
  };
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("care_actions").insert(payload).select("*").single();

  if (error || !data) {
    throw error ?? new Error("Unable to create care action.");
  }

  await recordCareActionEvent({
    action: data,
    actorType: "clinic_staff",
    eventType: "action_created",
    metadata: {
      source: "manual"
    },
    toStatus: data.status
  });

  if (data.status !== "draft") {
    await recordCareActionEvent({
      action: data,
      actorType: "clinic_staff",
      eventType: "action_activated",
      fromStatus: "draft",
      toStatus: data.status
    });
  }

  return {
    action: mapCareAction(data, { [clinic.id]: clinic }),
    persisted: true
  };
}

export async function transitionCareAction(id: string, input: TransitionCareActionInput) {
  const supabase = createSupabaseAdminClient();
  const { data: current, error: readError } = await supabase.from("care_actions").select("*").eq("id", id).maybeSingle();

  if (readError) throw readError;

  if (!current) {
    return {
      persisted: false,
      reason: "Care action not found."
    };
  }

  if (!(await isPilotEnabledForOrganization(current.organization_id))) {
    return {
      persisted: false,
      reason: "Care Actions pilot is not enabled for this organization."
    };
  }

  if (!canTransitionCareAction(current.status, input.status)) {
    return {
      persisted: false,
      reason: "Invalid care action status transition."
    };
  }

  const now = new Date().toISOString();
  const nextResponsibleParty = input.responsibleParty ?? (input.status === current.status ? current.responsible_party : responsiblePartyForStatus(input.status));
  const updatePayload: Database["public"]["Tables"]["care_actions"]["Update"] = {
    blocker_type: input.blockerType === undefined ? current.blocker_type : input.blockerType,
    cancelled_at: input.status === "cancelled" ? now : current.cancelled_at,
    completed_at: input.status === "completed" ? now : current.completed_at,
    nothing_required_from_patient: nextResponsibleParty !== "patient",
    responsible_party: nextResponsibleParty,
    status: input.status,
    updated_at: now
  };
  const { data: updated, error: updateError } = await supabase
    .from("care_actions")
    .update(updatePayload)
    .eq("id", id)
    .select("*")
    .single();

  if (updateError || !updated) {
    throw updateError ?? new Error("Unable to update care action.");
  }

  await recordCareActionEvent({
    action: updated,
    actorType: input.actorType ?? "clinic_staff",
    eventType:
      current.status === updated.status && current.responsible_party !== nextResponsibleParty
        ? "owner_changed"
        : careActionEventForTransition(current.status, updated.status),
    fromStatus: current.status,
    metadata: input.metadata,
    toStatus: updated.status
  });

  if (updated.status === "completed" || updated.status === "cancelled") {
    const interventionCount = await supabase
      .from("care_action_interventions")
      .select("id", { count: "exact", head: true })
      .eq("care_action_id", updated.id);
    const completedAt = updated.completed_at ? new Date(updated.completed_at).getTime() : Date.now();
    const createdAt = new Date(updated.created_at).getTime();

    await supabase.from("care_action_outcomes").upsert(
      {
        care_action_id: updated.id,
        created_at: now,
        organization_id: updated.organization_id,
        outcome_type: updated.status === "completed" ? "completed" : "cancelled",
        staff_touch_count: interventionCount.count ?? 0,
        time_to_completion_seconds: Number.isNaN(createdAt) ? null : Math.max(0, Math.round((completedAt - createdAt) / 1000)),
        verified_at: now
      },
      { onConflict: "care_action_id" }
    );

    await recordCareActionEvent({
      action: updated,
      actorType: input.actorType ?? "clinic_staff",
      eventType: "outcome_verified",
      metadata: {
        outcome: updated.status === "completed" ? "completed" : "cancelled"
      },
      toStatus: updated.status
    });
  }

  return {
    action: mapCareAction(updated),
    persisted: true
  };
}

export async function createCareActionIntervention(id: string, input: CreateCareActionInterventionInput) {
  const supabase = createSupabaseAdminClient();
  const { data: action, error: readError } = await supabase.from("care_actions").select("*").eq("id", id).maybeSingle();

  if (readError) throw readError;

  if (!action) {
    return {
      persisted: false,
      reason: "Care action not found."
    };
  }

  if (!(await isPilotEnabledForOrganization(action.organization_id))) {
    return {
      persisted: false,
      reason: "Care Actions pilot is not enabled for this organization."
    };
  }

  const { data, error } = await supabase
    .from("care_action_interventions")
    .insert({
      care_action_id: action.id,
      intervention_type: input.interventionType,
      notes: optionalText(input.notes),
      organization_id: action.organization_id,
      outcome: input.outcome ?? "still_pending"
    })
    .select("*")
    .single();

  if (error || !data) {
    throw error ?? new Error("Unable to log intervention.");
  }

  await recordCareActionEvent({
    action,
    actorType: "clinic_staff",
    eventType: input.interventionType === "call" ? "staff_called_patient" : input.interventionType === "request_document" ? "document_requested" : "intervention_logged",
    metadata: {
      interventionType: input.interventionType,
      outcome: data.outcome
    },
    toStatus: action.status
  });

  return {
    intervention: mapCareActionIntervention(data),
    persisted: true
  };
}

export async function getPatientCareActionSummaryByInquiryReference(reference: string): Promise<PatientCareActionSummary | undefined> {
  if (!getSupabaseServerConfig().isConfigured) {
    return undefined;
  }

  const inquiry = await readInquiryByReference(reference);

  if (!inquiry) {
    return undefined;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("care_actions")
    .select("*")
    .eq("inquiry_id", inquiry.id)
    .order("due_at", { ascending: true, nullsFirst: false })
    .order("created_at", { ascending: false });

  if (error) {
    if (isMissingCareActionRelationError(error)) {
      return undefined;
    }

    throw error;
  }

  const actions = (data ?? []).map((row) => mapCareAction(row));
  const current = actions.find((action) => action.status !== "completed" && action.status !== "cancelled");
  const previousCompleted = actions.filter((action) => action.status === "completed");
  const relevantActionIds = [current?.id, ...previousCompleted.map((action) => action.id)].filter((value): value is string => Boolean(value));
  let events: CareActionEvent[] = [];

  try {
    events = (await fetchCareActionRelations(relevantActionIds)).events;
  } catch (error) {
    if (!isMissingCareActionRelationError(error)) {
      throw error;
    }
  }
  const patientCopy = current
    ? patientCopyForCareAction(current.status, current.responsibleParty)
    : {
        nextStepReason: "No active care action is waiting.",
        waitingOn: "Completed"
      };

  return {
    current,
    events,
    nextStepReason: current?.requiredBefore ? `Required before: ${current.requiredBefore}` : patientCopy.nextStepReason,
    nextStepTitle: current?.title ?? "No active next step",
    nothingNeeded: !current || current.nothingRequiredFromPatient || current.responsibleParty !== "patient",
    previousCompleted,
    primaryActionLabel: current && current.responsibleParty === "patient" && current.status !== "completed" ? "Confirm completed" : undefined,
    waitingOn: patientCopy.waitingOn
  };
}

export async function confirmPatientCareActionCompleted(id: string, inquiryReference: string) {
  const supabase = createSupabaseAdminClient();
  const { data: action, error } = await supabase.from("care_actions").select("id, inquiry_id, responsible_party, status").eq("id", id).maybeSingle();

  if (error) throw error;

  if (!action) {
    return {
      persisted: false,
      reason: "Care action not found."
    };
  }

  const inquiry = await readInquiryByReference(inquiryReference);

  if (!inquiry || action.inquiry_id !== inquiry.id) {
    return {
      persisted: false,
      reason: "Care action does not match this patient request."
    };
  }

  if (action.responsible_party !== "patient") {
    return {
      persisted: false,
      reason: "This action is not waiting on the patient."
    };
  }

  return transitionCareAction(id, {
    actorType: "patient",
    metadata: {
      source: "patient_next_step"
    },
    status: "completed"
  });
}
