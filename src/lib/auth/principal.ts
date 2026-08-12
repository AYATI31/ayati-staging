import "server-only";

import { createSupabaseAdminClient } from "@/lib/supabase/server";
import { createSupabaseSessionClient } from "@/lib/supabase/session";

export type AyatiPrincipal = {
  userId: string;
  role: "patient" | "caregiver" | "clinic_staff" | "ayati_admin";
  clinicIds: string[];
};

export class AccessDeniedError extends Error {
  status: number;

  constructor(message = "Access denied.", status = 403) {
    super(message);
    this.name = "AccessDeniedError";
    this.status = status;
  }
}

export async function getAuthenticatedUserId() {
  const supabase = await createSupabaseSessionClient();
  const { data, error } = await supabase.auth.getClaims();
  const subject = data?.claims?.sub;

  if (error || typeof subject !== "string" || !subject) {
    return null;
  }

  return subject;
}

export async function resolvePrincipal(userId: string): Promise<AyatiPrincipal> {
  const supabase = createSupabaseAdminClient();
  const [{ data: adminUser, error: adminError }, { data: memberships, error: membershipError }, { count: caregiverCount, error: caregiverError }] =
    await Promise.all([
      supabase.from("admin_users").select("role, clinic_id").eq("auth_user_id", userId).maybeSingle(),
      supabase.from("clinic_memberships").select("clinic_id").eq("user_id", userId),
      supabase.from("caregiver_links").select("id", { count: "exact", head: true }).eq("caregiver_user_id", userId)
    ]);

  if (adminError || membershipError || caregiverError) {
    throw new Error("Unable to resolve access role.");
  }

  const clinicIds = Array.from(
    new Set([
      ...(memberships ?? []).map((membership) => membership.clinic_id),
      ...(adminUser?.clinic_id ? [adminUser.clinic_id] : [])
    ])
  );

  if (adminUser?.role === "ayati_admin") {
    return { clinicIds, role: "ayati_admin", userId };
  }

  if (clinicIds.length > 0) {
    return { clinicIds, role: "clinic_staff", userId };
  }

  if ((caregiverCount ?? 0) > 0) {
    return { clinicIds: [], role: "caregiver", userId };
  }

  return { clinicIds: [], role: "patient", userId };
}

export async function getPrincipal() {
  const userId = await getAuthenticatedUserId();
  return userId ? resolvePrincipal(userId) : null;
}

export async function requirePrincipal(allowedRoles: AyatiPrincipal["role"][]) {
  const principal = await getPrincipal();

  if (!principal) {
    throw new AccessDeniedError("Sign in is required.", 401);
  }

  if (!allowedRoles.includes(principal.role)) {
    throw new AccessDeniedError();
  }

  return principal;
}

export async function requireStaffPrincipal() {
  return requirePrincipal(["clinic_staff", "ayati_admin"]);
}

export async function requireAyatiAdminPrincipal() {
  return requirePrincipal(["ayati_admin"]);
}

export async function requireCaregiverPrincipal() {
  return requirePrincipal(["caregiver", "ayati_admin"]);
}

export async function assertStaffCanAccessInquiry(reference: string) {
  const principal = await requireStaffPrincipal();

  if (principal.role === "ayati_admin") {
    return principal;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("inquiries")
    .select("clinic_id")
    .eq("public_reference", reference)
    .maybeSingle();

  if (error) throw error;
  if (!data?.clinic_id || !principal.clinicIds.includes(data.clinic_id)) {
    throw new AccessDeniedError();
  }

  return principal;
}

export async function assertStaffCanAccessCareAction(id: string) {
  const principal = await requireStaffPrincipal();

  if (principal.role === "ayati_admin") {
    return principal;
  }

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase
    .from("care_actions")
    .select("organization_id")
    .eq("id", id)
    .maybeSingle();

  if (error) throw error;
  if (!data?.organization_id || !principal.clinicIds.includes(data.organization_id)) {
    throw new AccessDeniedError();
  }

  return principal;
}

export async function assertStaffCanAccessClinicSlug(slug: string) {
  const principal = await requireStaffPrincipal();
  if (principal.role === "ayati_admin") return principal;

  const supabase = createSupabaseAdminClient();
  const { data, error } = await supabase.from("clinics").select("id").eq("slug", slug).maybeSingle();
  if (error) throw error;
  if (!data?.id || !principal.clinicIds.includes(data.id)) throw new AccessDeniedError();
  return principal;
}

function scopeAllows(value: unknown, permission: string) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return false;
  const scope = value as Record<string, unknown>;
  return scope.full_coordination === true || scope[permission] === true;
}

export async function assertCaregiverCanAccessJourney(reference: string, permission: "view" | "coordinate" | "upload" | "confirm") {
  const principal = await requireCaregiverPrincipal();

  if (principal.role === "ayati_admin") return principal;

  const supabase = createSupabaseAdminClient();
  const { data: journey, error: journeyError } = await supabase
    .from("journeys")
    .select("patient_id")
    .eq("public_reference", reference)
    .maybeSingle();

  if (journeyError) throw journeyError;
  if (!journey?.patient_id) throw new AccessDeniedError();

  const { data: link, error: linkError } = await supabase
    .from("caregiver_links")
    .select("consent_id, permission_scope")
    .eq("caregiver_user_id", principal.userId)
    .eq("dependent_patient_id", journey.patient_id)
    .maybeSingle();

  if (linkError) throw linkError;
  if (!link?.consent_id || !scopeAllows(link.permission_scope, permission)) throw new AccessDeniedError();

  const { data: consent, error: consentError } = await supabase
    .from("caregiver_consents")
    .select("status, permission_scope, decided_at, expires_at, revoked_at")
    .eq("id", link.consent_id)
    .eq("caregiver_user_id", principal.userId)
    .eq("patient_id", journey.patient_id)
    .maybeSingle();

  if (consentError) throw consentError;
  const expired = consent?.expires_at ? new Date(consent.expires_at).getTime() <= Date.now() : false;
  if (
    consent?.status !== "active" ||
    !consent.decided_at ||
    consent.revoked_at ||
    expired ||
    !scopeAllows(consent.permission_scope, permission)
  ) {
    throw new AccessDeniedError();
  }

  return principal;
}

export function accessDeniedResponse(error: unknown) {
  if (error instanceof AccessDeniedError) {
    return Response.json({ error: error.message }, { status: error.status });
  }

  return null;
}
