import "server-only";

import { requireAyatiAdminPrincipal } from "@/lib/auth/principal";
import { getSupabaseConnectionStatus } from "@/lib/supabase/server-config";
import { createSupabaseAdminClient } from "@/lib/supabase/server";

export type AdminPilotSnapshot = {
  auditEvents: Array<{ action: string; createdAt: string; id: string }>;
  connected: boolean;
  counts: { caregivers: number; clinicUsers: number; facilities: number; journeys: number; patients: number };
  facilities: Array<{ id: string; isDemo: boolean; name: string; slug: string; status: string }>;
  journeyEvents: Array<{ createdAt: string; eventType: string; id: string; reference?: string }>;
  journeys: Array<{
    id: string;
    isDemo: boolean;
    reference?: string;
    responsibleParty: string;
    stage: string;
    updatedAt: string;
  }>;
  projectRef?: string;
  recentErrors: number;
};

export async function getAdminPilotSnapshot(): Promise<AdminPilotSnapshot> {
  await requireAyatiAdminPrincipal();
  const supabase = createSupabaseAdminClient();
  const [connection, facilitiesResult, journeysResult, eventsResult, auditResult, patientsResult, caregiversResult, clinicUsersResult, errorsResult] = await Promise.all([
    getSupabaseConnectionStatus(),
    supabase.from("clinics").select("id, name, slug, status, is_demo").order("name"),
    supabase.from("journeys").select("id, public_reference, current_stage, responsible_party, is_demo, updated_at").order("updated_at", { ascending: false }).limit(30),
    supabase.from("journey_events").select("id, journey_id, event_type, created_at").order("created_at", { ascending: false }).limit(30),
    supabase.from("audit_log_events").select("id, action, created_at").order("created_at", { ascending: false }).limit(20),
    supabase.from("patients").select("id", { count: "exact", head: true }),
    supabase.from("caregiver_links").select("id", { count: "exact", head: true }),
    supabase.from("clinic_memberships").select("id", { count: "exact", head: true }),
    supabase.from("pilot_product_events").select("id", { count: "exact", head: true }).eq("event_name", "error_encountered")
  ]);

  const firstError = [facilitiesResult.error, journeysResult.error, eventsResult.error, auditResult.error, patientsResult.error, caregiversResult.error, clinicUsersResult.error, errorsResult.error].find(Boolean);
  if (firstError) throw firstError;
  const referenceByJourney = new Map((journeysResult.data ?? []).map((journey) => [journey.id, journey.public_reference ?? undefined]));

  return {
    auditEvents: (auditResult.data ?? []).map((event) => ({ action: event.action, createdAt: event.created_at, id: event.id })),
    connected: connection.connected,
    counts: {
      caregivers: caregiversResult.count ?? 0,
      clinicUsers: clinicUsersResult.count ?? 0,
      facilities: facilitiesResult.data?.length ?? 0,
      journeys: journeysResult.data?.length ?? 0,
      patients: patientsResult.count ?? 0
    },
    facilities: (facilitiesResult.data ?? []).map((facility) => ({ id: facility.id, isDemo: facility.is_demo, name: facility.name, slug: facility.slug, status: facility.status })),
    journeyEvents: (eventsResult.data ?? []).map((event) => ({ createdAt: event.created_at, eventType: event.event_type, id: event.id, reference: referenceByJourney.get(event.journey_id) })),
    journeys: (journeysResult.data ?? []).map((journey) => ({
      id: journey.id,
      isDemo: journey.is_demo,
      reference: journey.public_reference ?? undefined,
      responsibleParty: journey.responsible_party,
      stage: journey.current_stage,
      updatedAt: journey.updated_at
    })),
    projectRef: connection.environment.serverConfigured ? connection.environment.warnings.length ? undefined : process.env.SUPABASE_EXPECTED_PROJECT_REF : undefined,
    recentErrors: errorsResult.count ?? 0
  };
}
