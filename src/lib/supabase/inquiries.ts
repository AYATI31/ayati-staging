import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";
import { recordInquiryEvent } from "@/lib/supabase/continuity";
import { inquiryStatusFromDatabase, inquiryStatusToDatabase } from "@/lib/inquiry-status";
import type { Database } from "@/lib/supabase/database.types";
import type { Inquiry, InquiryStatus, PreVisitForm, PreVisitSubmission } from "@/types";

type UrgencyValue = Database["public"]["Enums"]["urgency_level"];
type ClinicRow = Database["public"]["Tables"]["clinics"]["Row"];
type InquiryRow = Database["public"]["Tables"]["inquiries"]["Row"];
type PreVisitFormRow = Database["public"]["Tables"]["pre_visit_forms"]["Row"];

export type SupabasePersistenceResult = {
  persisted: boolean;
  reference: string;
  inquiry?: Inquiry;
  preVisitForm?: PreVisitForm;
  reason?: string;
};

export type SupabaseInquirySnapshotResult = {
  activeClinicId?: string | null;
  activeClinicSlug?: string;
  persisted: boolean;
  inquiries: Inquiry[];
  preVisitForms: PreVisitForm[];
  returnedInquiryCount?: number;
  reason?: string;
};

export type UpdateInquiryStatusInput = {
  status: InquiryStatus;
  reasonIfNotBooked?: string;
  statusNote?: string;
  timeToFirstResponseMinutes?: number;
};

const urgencyToDatabase: Record<PreVisitSubmission["urgency"], UrgencyValue> = {
  Routine: "routine",
  Soon: "soon",
  Urgent: "urgent"
};

const urgencyFromDatabase: Record<UrgencyValue, Inquiry["urgency"]> = {
  routine: "Routine",
  soon: "Soon",
  urgent: "Urgent"
};

function optionalText(value?: string | null) {
  const trimmed = value?.trim() ?? "";
  return trimmed ? trimmed : null;
}

function isUuid(value: string | null) {
  return Boolean(value && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value));
}

function isMissingClinicSlugColumnError(error: unknown) {
  if (!error || typeof error !== "object") {
    return false;
  }

  const record = error as { code?: string; message?: string };
  return record.code === "42703" || record.code === "PGRST204" || Boolean(record.message?.includes("clinic_slug"));
}

function withoutClinicSlug<T extends { clinic_slug?: string | null }>(payload: T) {
  const nextPayload = { ...payload };
  delete nextPayload.clinic_slug;
  return nextPayload;
}

function continuityEventForInquiryStatus(status: InquiryStatus, note?: string) {
  const normalizedNote = optionalText(note)?.toLowerCase() ?? "";

  if (normalizedNote.includes("appointment option")) {
    return {
      eventLabel: "Appointment option offered",
      eventType: "appointment_offered" as const
    };
  }

  if (normalizedNote.includes("insurance")) {
    return {
      eventLabel: "Insurance details requested",
      eventType: "insurance_requested" as const
    };
  }

  if (normalizedNote.includes("reminder")) {
    return {
      eventLabel: "Reminder sent",
      eventType: "reminder_sent" as const
    };
  }

  if (normalizedNote.includes("appointment booked")) {
    return {
      eventLabel: "Appointment booked",
      eventType: "appointment_booked" as const
    };
  }

  if (normalizedNote.includes("journey completed") || normalizedNote.includes("continuity")) {
    return {
      eventLabel: "Journey completed",
      eventType: "journey_completed" as const
    };
  }

  if (status === "Contacted") {
    return {
      eventLabel: "Coordinator called patient",
      eventType: "coordinator_called" as const
    };
  }

  if (status === "Needs more info") {
    return {
      eventLabel: "Missing information requested",
      eventType: "missing_information_requested" as const
    };
  }

  if (status === "Booked") {
    return {
      eventLabel: "Appointment booked",
      eventType: "appointment_booked" as const
    };
  }

  if (status === "Closed") {
    return {
      eventLabel: "Journey completed",
      eventType: "journey_completed" as const
    };
  }

  if (status === "Not suitable") {
    return {
      eventLabel: "Inquiry redirected or closed as not suitable",
      eventType: "status_changed" as const
    };
  }

  return {
    eventLabel: "Inquiry status changed",
    eventType: "status_changed" as const
  };
}

async function syncContinuityAfterInquiryChange(reference: string, status?: InquiryStatus, note?: string) {
  try {
    if (!status) {
      return;
    }

    const event = continuityEventForInquiryStatus(status, note);
    await recordInquiryEvent({
      actorType: "clinic_admin",
      eventLabel: event.eventLabel,
      eventNote: note,
      eventType: event.eventType,
      inquiryReference: reference
    });
  } catch (error) {
    console.error("Unable to sync continuity intelligence", error);
  }
}

function mapSupabaseInquiry(row: InquiryRow, clinicSlugById: Record<string, string>): Inquiry {
  const clinicSlug = row.clinic_slug ?? (row.clinic_id ? clinicSlugById[row.clinic_id] : undefined);
  const nextBestAction = row.next_best_action && typeof row.next_best_action === "object" && !Array.isArray(row.next_best_action)
    ? row.next_best_action as Record<string, unknown>
    : {};
  const responsibleParty = typeof nextBestAction.responsible_party === "string" &&
    ["patient", "caregiver", "clinic", "insurer", "none"].includes(nextBestAction.responsible_party)
    ? nextBestAction.responsible_party as Inquiry["responsibleParty"]
    : undefined;

  return {
    accessibilityNeeds: row.accessibility_needs ?? undefined,
    budgetPreference: row.budget_preference ?? undefined,
    clinicId: row.clinic_id ?? undefined,
    clinicSlug: clinicSlug ?? "not-sure-yet",
    confusionReason: row.confusion_reason ?? undefined,
    contact: row.contact_value,
    createdAt: row.created_at,
    hasReports: row.has_reports ?? undefined,
    id: row.public_reference,
    insuranceProvider: row.insurance_provider_text ?? undefined,
    patientFor: row.patient_for ?? undefined,
    patientName: row.patient_name,
    preferredLanguage: row.preferred_language_text,
    reasonIfNotBooked: row.reason_if_not_booked ?? undefined,
    responsibleParty,
    serviceInterest: row.service_interest,
    status: inquiryStatusFromDatabase[row.status],
    summary: row.summary,
    timeToFirstResponseMinutes: row.time_to_first_response_minutes ?? undefined,
    urgency: urgencyFromDatabase[row.urgency]
  };
}

function mapSupabasePreVisitForm(
  row: PreVisitFormRow,
  clinicSlugById: Record<string, string>,
  referenceByInquiryId: Record<string, string>
): PreVisitForm {
  const clinicSlug = row.clinic_slug ?? (row.clinic_id ? clinicSlugById[row.clinic_id] : undefined);

  return {
    accessibilityNeeds: row.accessibility_needs ?? undefined,
    budgetPreference: row.budget_preference ?? undefined,
    clinicId: row.clinic_id ?? undefined,
    clinicSlug,
    concern: row.concern,
    createdAt: row.created_at,
    duration: row.duration,
    hasReports: row.has_reports,
    id: row.inquiry_id ? referenceByInquiryId[row.inquiry_id] ?? row.id : row.id,
    insuranceProvider: row.insurance_provider_text ?? undefined,
    patientFor: row.patient_for ?? undefined,
    preferredLanguage: row.preferred_language_text,
    urgency: row.urgency ? urgencyFromDatabase[row.urgency] : undefined,
    worry: row.worry ?? ""
  };
}

async function findClinicBySlug(slug?: string | null) {
  if (!slug) {
    return null;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("clinics").select("id, slug, name, status, emirate, area").eq("slug", slug).maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

async function findClinicById(id?: string | null) {
  if (!id || !isUuid(id)) {
    return null;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("clinics").select("id, slug, name, status, emirate, area").eq("id", id).maybeSingle();

  if (error) {
    throw error;
  }

  return data;
}

async function resolveClinicIdentity({
  clinicId,
  clinicSlug
}: {
  clinicId?: string | null;
  clinicSlug?: string | null;
}): Promise<Pick<ClinicRow, "id" | "slug"> | { id: null; slug: string | null }> {
  const normalizedSlug = optionalText(clinicSlug);
  const normalizedId = optionalText(clinicId);
  const clinicBySlug = await findClinicBySlug(normalizedSlug);

  if (clinicBySlug) {
    return {
      id: clinicBySlug.id,
      slug: clinicBySlug.slug
    };
  }

  const clinicById = await findClinicById(normalizedId);

  if (clinicById) {
    return {
      id: clinicById.id,
      slug: clinicById.slug
    };
  }

  return {
    id: null,
    slug: normalizedSlug
  };
}

async function getClinicSlugByIdMap(clinicIds: Array<string | null>) {
  const ids = Array.from(new Set(clinicIds.filter((id): id is string => Boolean(id))));

  if (ids.length === 0) {
    return {};
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("clinics").select("id, slug").in("id", ids);

  if (error) {
    throw error;
  }

  return Object.fromEntries((data ?? []).map((clinic) => [clinic.id, clinic.slug]));
}

async function findLanguageId(languageName: string) {
  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("languages")
    .select("id")
    .ilike("name", languageName)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.id ?? null;
}

async function findInsuranceProviderId(providerName: string) {
  const normalizedProvider = optionalText(providerName);

  if (!normalizedProvider || normalizedProvider === "Not stated" || normalizedProvider === "Cash/self-pay") {
    return null;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("insurance_providers")
    .select("id")
    .ilike("name", normalizedProvider)
    .maybeSingle();

  if (error) {
    throw error;
  }

  return data?.id ?? null;
}

export async function createSupabaseInquiryWithPreVisit(
  submission: PreVisitSubmission
): Promise<SupabasePersistenceResult> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      reference: submission.reference
    };
  }

  const supabase = createSupabaseAdminClient();
  const [clinicIdentity, languageId, insuranceProviderId] = await Promise.all([
    resolveClinicIdentity({
      clinicId: submission.clinicId,
      clinicSlug: submission.clinicSlug
    }),
    findLanguageId(submission.preferredLanguage),
    findInsuranceProviderId(submission.insuranceProvider)
  ]);

  const inquiryPayload: Database["public"]["Tables"]["inquiries"]["Insert"] = {
    accessibility_needs: optionalText(submission.accessibilityNeeds),
    budget_preference: optionalText(submission.budgetPreference),
    clinic_id: clinicIdentity.id,
    clinic_slug: clinicIdentity.slug,
    confusion_reason: optionalText(submission.worry),
    contact_value: submission.contact,
    created_at: submission.createdAt,
    has_reports: submission.hasReports,
    insurance_provider_id: insuranceProviderId,
    insurance_provider_text: optionalText(submission.insuranceProvider),
    patient_for: optionalText(submission.patientFor),
    patient_name: submission.name || "Patient inquiry",
    preferred_language_id: languageId,
    preferred_language_text: submission.preferredLanguage,
    public_reference: submission.reference,
    service_interest: submission.concern || "Pre-visit inquiry",
    source_channel: "web",
    status: "new",
    summary: submission.summary,
    urgency: urgencyToDatabase[submission.urgency]
  };
  const writeInquiry = (payload: Database["public"]["Tables"]["inquiries"]["Insert"]) =>
    supabase.from("inquiries").upsert(payload, { onConflict: "public_reference" }).select("*").single();
  let { data: inquiry, error: inquiryError } = await writeInquiry(inquiryPayload);

  if (inquiryError && isMissingClinicSlugColumnError(inquiryError)) {
    ({ data: inquiry, error: inquiryError } = await writeInquiry(withoutClinicSlug(inquiryPayload)));
  }

  if (inquiryError || !inquiry) {
    throw inquiryError ?? new Error("Unable to persist inquiry.");
  }

  const preVisitPayload: Database["public"]["Tables"]["pre_visit_forms"]["Insert"] = {
    accessibility_needs: optionalText(submission.accessibilityNeeds),
    budget_preference: optionalText(submission.budgetPreference),
    clinic_id: clinicIdentity.id,
    clinic_slug: clinicIdentity.slug,
    concern: submission.concern,
    created_at: submission.createdAt,
    duration: submission.duration,
    has_reports: submission.hasReports,
    inquiry_id: inquiry.id,
    insurance_provider_text: optionalText(submission.insuranceProvider),
    patient_for: optionalText(submission.patientFor),
    preferred_language_id: languageId,
    preferred_language_text: submission.preferredLanguage,
    summary: submission.summary,
    urgency: urgencyToDatabase[submission.urgency],
    worry: optionalText(submission.worry)
  };
  const writePreVisitForm = (payload: Database["public"]["Tables"]["pre_visit_forms"]["Insert"]) =>
    supabase.from("pre_visit_forms").upsert(payload, { onConflict: "inquiry_id" }).select("*").single();
  let { data: preVisitForm, error: preVisitError } = await writePreVisitForm(preVisitPayload);

  if (preVisitError && isMissingClinicSlugColumnError(preVisitError)) {
    ({ data: preVisitForm, error: preVisitError } = await writePreVisitForm(withoutClinicSlug(preVisitPayload)));
  }

  if (preVisitError || !preVisitForm) {
    throw preVisitError ?? new Error("Unable to persist pre-visit form.");
  }

  const clinicSlugById = clinicIdentity.id && clinicIdentity.slug ? { [clinicIdentity.id]: clinicIdentity.slug } : {};
  await syncContinuityAfterInquiryChange(inquiry.public_reference);

  return {
    inquiry: mapSupabaseInquiry(inquiry, clinicSlugById),
    persisted: true,
    preVisitForm: mapSupabasePreVisitForm(preVisitForm, clinicSlugById, { [inquiry.id]: inquiry.public_reference }),
    reference: submission.reference
  };
}

export async function getSupabaseInquirySnapshot({
  clinicSlug,
  reference
}: {
  clinicSlug?: string;
  reference?: string;
} = {}): Promise<SupabaseInquirySnapshotResult> {
  if (!getSupabaseServerConfig().isConfigured) {
    return {
      inquiries: [],
      persisted: false,
      preVisitForms: [],
      reason: "Supabase server environment variables are not configured."
    };
  }

  const clinicIdentity = clinicSlug
    ? await resolveClinicIdentity({
        clinicSlug
      })
    : { id: null, slug: undefined };
  const activeClinicId = clinicIdentity.id;
  const activeClinicSlug = clinicIdentity.slug ?? clinicSlug;

  const supabase = createSupabaseAdminClient();
  const buildInquiryQuery = (includeClinicSlug: boolean) => {
    let inquiryQuery = supabase.from("inquiries").select("*").order("created_at", { ascending: false }).limit(100);

    if (clinicSlug) {
      if (activeClinicId && activeClinicSlug && includeClinicSlug) {
        inquiryQuery = inquiryQuery.or(`clinic_id.eq.${activeClinicId},clinic_slug.eq.${activeClinicSlug}`);
      } else if (activeClinicId) {
        inquiryQuery = inquiryQuery.eq("clinic_id", activeClinicId);
      } else if (activeClinicSlug && includeClinicSlug) {
        inquiryQuery = inquiryQuery.eq("clinic_slug", activeClinicSlug);
      } else {
        inquiryQuery = inquiryQuery.eq("clinic_id", "00000000-0000-0000-0000-000000000000");
      }
    }

    if (reference) {
      inquiryQuery = inquiryQuery.eq("public_reference", reference);
    }

    return inquiryQuery;
  };
  let { data: inquiryRows, error: inquiryError } = await buildInquiryQuery(true);

  if (inquiryError && isMissingClinicSlugColumnError(inquiryError)) {
    ({ data: inquiryRows, error: inquiryError } = await buildInquiryQuery(false));
  }

  if (inquiryError) {
    throw inquiryError;
  }

  const rows = inquiryRows ?? [];

  if (rows.length === 0) {
    return {
      activeClinicId,
      activeClinicSlug,
      inquiries: [],
      persisted: true,
      preVisitForms: [],
      returnedInquiryCount: 0
    };
  }

  const inquiryIds = rows.map((row) => row.id);
  const referenceByInquiryId = Object.fromEntries(rows.map((row) => [row.id, row.public_reference]));
  const formQuery = supabase
    .from("pre_visit_forms")
    .select("*")
    .in("inquiry_id", inquiryIds)
    .order("created_at", { ascending: false });
  const { data: formRows, error: formError } = await formQuery;

  if (formError) {
    throw formError;
  }

  const clinicSlugById = await getClinicSlugByIdMap([
    ...rows.map((row) => row.clinic_id),
    ...(formRows ?? []).map((row) => row.clinic_id)
  ]);

  return {
    activeClinicId,
    activeClinicSlug,
    inquiries: rows.map((row) => mapSupabaseInquiry(row, clinicSlugById)),
    persisted: true,
    preVisitForms: (formRows ?? []).map((row) => mapSupabasePreVisitForm(row, clinicSlugById, referenceByInquiryId)),
    returnedInquiryCount: rows.length
  };
}

export async function getSupabaseInquiryByReference(reference: string): Promise<SupabasePersistenceResult> {
  const snapshot = await getSupabaseInquirySnapshot({ reference });
  const inquiry = snapshot.inquiries[0];

  return {
    inquiry,
    persisted: snapshot.persisted,
    preVisitForm: snapshot.preVisitForms[0],
    reason: snapshot.reason,
    reference
  };
}

export async function updateSupabaseInquiryStatus(
  reference: string,
  input: InquiryStatus | UpdateInquiryStatusInput
): Promise<SupabasePersistenceResult> {
  const statusUpdate = typeof input === "string" ? { status: input } : input;

  if (!getSupabaseServerConfig().isConfigured) {
    return {
      persisted: false,
      reason: "Supabase server environment variables are not configured.",
      reference
    };
  }

  const supabase = createSupabaseAdminClient();
  const updatePayload: Database["public"]["Tables"]["inquiries"]["Update"] = {
    status: inquiryStatusToDatabase[statusUpdate.status],
    updated_at: new Date().toISOString()
  };

  if (statusUpdate.reasonIfNotBooked !== undefined) {
    updatePayload.reason_if_not_booked = optionalText(statusUpdate.reasonIfNotBooked);
  }

  if (typeof statusUpdate.timeToFirstResponseMinutes === "number") {
    updatePayload.time_to_first_response_minutes = statusUpdate.timeToFirstResponseMinutes;
  }

  const { data, error } = await supabase
    .from("inquiries")
    .update(updatePayload)
    .eq("public_reference", reference)
    .select("*")
    .maybeSingle();

  if (error) {
    throw error;
  }

  if (!data) {
    return {
      persisted: false,
      reason: "Inquiry reference was not found in Supabase.",
      reference
    };
  }

  const { error: eventError } = await supabase.from("inquiry_status_events").insert({
    inquiry_id: data.id,
    note: optionalText(statusUpdate.statusNote ?? statusUpdate.reasonIfNotBooked),
    source: "clinic_admin_dashboard",
    status: inquiryStatusToDatabase[statusUpdate.status]
  });

  if (eventError) {
    throw eventError;
  }

  await syncContinuityAfterInquiryChange(reference, statusUpdate.status, statusUpdate.statusNote ?? statusUpdate.reasonIfNotBooked);

  const clinicSlugById = await getClinicSlugByIdMap([data.clinic_id]);

  return {
    inquiry: mapSupabaseInquiry(data, clinicSlugById),
    persisted: true,
    reference
  };
}
