import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const expectedRef = process.env.SUPABASE_EXPECTED_PROJECT_REF;
const password = process.env.AYATI_DEMO_DEFAULT_PASSWORD;

if (process.env.AYATI_ALLOW_PILOT_BOOTSTRAP !== "true") throw new Error("Set AYATI_ALLOW_PILOT_BOOTSTRAP=true only for the isolated pilot project.");
if (!url || !serviceKey || !password || password.length < 12) throw new Error("Pilot Supabase URL, service key, and a 12+ character demo password are required.");
const projectRef = new URL(url).hostname.split(".")[0];
if (!expectedRef || projectRef !== expectedRef) throw new Error("SUPABASE_EXPECTED_PROJECT_REF must match the configured pilot project.");

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const facility = {
  accessibility_notes: [], area: "Al Barsha", claims_to_verify: [], description: "Fictional dental facility used only for AYATI usability testing.",
  emirate: "Dubai", helps_with: ["Pilot appointment coordination"], is_demo: true, missing_information: [],
  name: "Bayt Dental Care", preparation_notes: [], profile_controlled: true, slug: "bayt-dental-care",
  status: "approved", suitable_for: ["AYATI usability testing"]
};
const { data: clinic, error: clinicError } = await supabase.from("clinics").upsert(facility, { onConflict: "slug" }).select("id").single();
if (clinicError) throw clinicError;

async function ensureUser(email, role) {
  const list = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
  if (list.error) throw list.error;

  let user = list.data.users.find((candidate) => candidate.email === email);
  const userMetadata = { ayati_demo: true, ayati_role: role };

  if (!user) {
    const created = await supabase.auth.admin.createUser({
      email,
      email_confirm: true,
      password,
      user_metadata: userMetadata
    });
    if (created.error) throw created.error;
    user = created.data.user;
  } else {
    const updated = await supabase.auth.admin.updateUserById(user.id, {
      email_confirm: true,
      password,
      user_metadata: userMetadata
    });
    if (updated.error) throw updated.error;
    user = updated.data.user;
  }

  return user;
}

const admin = await ensureUser("admin.demo@ayati.invalid", "ayati_admin");
const coordinator = await ensureUser("clinic.demo@ayati.invalid", "clinic_staff");
const caregiver = await ensureUser("caregiver.demo@ayati.invalid", "caregiver");
const adminRows = [
  { auth_user_id: admin.id, clinic_id: null, email: admin.email, name: "AYATI Demo Admin", role: "ayati_admin" },
  { auth_user_id: coordinator.id, clinic_id: clinic.id, email: coordinator.email, name: "AYATI Demo Coordinator", role: "clinic_admin" }
];
for (const row of adminRows) {
  const result = await supabase.from("admin_users").upsert(row, { onConflict: "auth_user_id" });
  if (result.error) throw result.error;
}
const membership = await supabase.from("clinic_memberships").upsert({ clinic_id: clinic.id, role: "clinic_admin", user_id: coordinator.id }, { onConflict: "clinic_id,user_id" });
if (membership.error) throw membership.error;

const personas = [
  { contact: "+971500009101", concern: "Dental appointment enquiry", insurance: "Basic network plan", language: "Arabic", name: "Mariam Noor (Demo)", reference: "AYATI-DEMO-9101", relationship: "Mother" },
  { contact: "+971500009102", concern: "Eye check appointment enquiry", insurance: "Employer insurance", language: "English", name: "Omar Rahman (Demo)", reference: "AYATI-DEMO-9102", relationship: "Father" },
  { contact: "+971500009103", concern: "General clinic appointment enquiry", insurance: "Self-pay", language: "Hindi", name: "Sana Mehta (Demo)", reference: "AYATI-DEMO-9103" }
];

for (const persona of personas) {
  const created = await supabase.rpc("create_ayati_pilot_inquiry", {
    p_idempotency_key: `bootstrap:${persona.reference}`,
    p_payload: {
      clinic_slug: facility.slug, contact_value: persona.contact, insurance_provider: persona.insurance, is_demo: true,
      patient_name: persona.name, preferred_language: persona.language, reference: persona.reference,
      service_interest: persona.concern, summary: "Fictional non-clinical enquiry for AYATI usability testing."
    }
  });
  if (created.error) throw created.error;
}

for (const persona of personas.slice(0, 2)) {
  const { data: linkedPatient, error: patientError } = await supabase.from("patients").select("id").eq("phone_e164", persona.contact).single();
  if (patientError) throw patientError;
  const permissionScope = { confirm: true, coordinate: true, full_coordination: false, upload: false, view: true };
  const consentPayload = {
    caregiver_user_id: caregiver.id, decided_at: new Date().toISOString(), granted_by_user_id: admin.id,
    patient_id: linkedPatient.id, permission_scope: permissionScope,
    relationship: persona.relationship, status: "active"
  };
  const existingConsent = await supabase.from("caregiver_consents").select("id").eq("caregiver_user_id", caregiver.id).eq("patient_id", linkedPatient.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (existingConsent.error) throw existingConsent.error;
  const consentResult = existingConsent.data
    ? await supabase.from("caregiver_consents").update(consentPayload).eq("id", existingConsent.data.id).select("id").single()
    : await supabase.from("caregiver_consents").insert(consentPayload).select("id").single();
  const { data: consent, error: consentError } = consentResult;
  if (consentError) throw consentError;
  const link = await supabase.from("caregiver_links").upsert({
    caregiver_user_id: caregiver.id, consent_id: consent.id, dependent_patient_id: linkedPatient.id,
    permission_scope: permissionScope, relationship: persona.relationship
  }, { onConflict: "caregiver_user_id,dependent_patient_id" });
  if (link.error) throw link.error;
}

console.log(JSON.stringify({
  projectRef, clinic: facility.slug, references: personas.map((persona) => persona.reference),
  users: ["admin.demo@ayati.invalid", "clinic.demo@ayati.invalid", "caregiver.demo@ayati.invalid"],
  passwordSource: "AYATI_DEMO_DEFAULT_PASSWORD",
  credentialsSynchronized: true
}, null, 2));
