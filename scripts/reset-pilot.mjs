import { createClient } from "@supabase/supabase-js";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
const expectedRef = process.env.SUPABASE_EXPECTED_PROJECT_REF;
if (process.env.AYATI_ALLOW_PILOT_BOOTSTRAP !== "true") throw new Error("Set AYATI_ALLOW_PILOT_BOOTSTRAP=true only for the isolated pilot project.");
if (!url || !serviceKey || new URL(url).hostname.split(".")[0] !== expectedRef) throw new Error("Pilot project configuration does not match SUPABASE_EXPECTED_PROJECT_REF.");

const supabase = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } });
const reset = await supabase.rpc("reset_ayati_demo_environment");
if (reset.error) throw reset.error;
const users = await supabase.auth.admin.listUsers({ page: 1, perPage: 1000 });
for (const user of users.data.users.filter((candidate) => candidate.user_metadata?.ayati_demo === true)) {
  const result = await supabase.auth.admin.deleteUser(user.id);
  if (result.error) throw result.error;
}
console.log(JSON.stringify(reset.data, null, 2));
