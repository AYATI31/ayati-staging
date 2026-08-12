import "server-only";

import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/database.types";

function isValidSupabaseUrl(value: string | undefined) {
  if (!value) {
    return false;
  }

  try {
    const url = new URL(value);
    return url.protocol === "https:" && url.hostname.length > 0;
  } catch {
    return false;
  }
}

function getProjectRef(value: string | undefined) {
  if (!value) return undefined;

  try {
    const [projectRef] = new URL(value).hostname.split(".");
    return projectRef || undefined;
  } catch {
    return undefined;
  }
}

function matchesExpectedProject(value: string | undefined) {
  const expectedProjectRef = process.env.SUPABASE_EXPECTED_PROJECT_REF?.trim();
  return !expectedProjectRef || getProjectRef(value) === expectedProjectRef;
}

export function getSupabaseServerConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;

  return {
    isConfigured: Boolean(url && secretKey && isValidSupabaseUrl(url) && matchesExpectedProject(url)),
    projectRef: getProjectRef(url),
    secretKey,
    url
  };
}

export function getSupabaseEnvironmentStatus() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const serviceRoleKey = process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY;
  const missing: string[] = [];
  const warnings: string[] = [];

  if (!url) {
    missing.push("NEXT_PUBLIC_SUPABASE_URL");
  } else if (!isValidSupabaseUrl(url)) {
    warnings.push("NEXT_PUBLIC_SUPABASE_URL should be a valid https URL.");
  } else if (!matchesExpectedProject(url)) {
    warnings.push("NEXT_PUBLIC_SUPABASE_URL does not match SUPABASE_EXPECTED_PROJECT_REF.");
  }

  if (!publishableKey) {
    missing.push("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY");
  }

  if (!serviceRoleKey) {
    missing.push("SUPABASE_SECRET_KEY");
  }

  return {
    isConfigured: missing.length === 0 && isValidSupabaseUrl(url) && matchesExpectedProject(url),
    missing,
    publicConfigured: Boolean(url && publishableKey && isValidSupabaseUrl(url) && matchesExpectedProject(url)),
    serverConfigured: Boolean(url && serviceRoleKey && isValidSupabaseUrl(url) && matchesExpectedProject(url)),
    warnings
  };
}

export async function getSupabaseConnectionStatus() {
  const environment = getSupabaseEnvironmentStatus();

  if (!environment.isConfigured) {
    return {
      connected: false,
      environment,
      reason: environment.missing.length > 0 ? `Missing: ${environment.missing.join(", ")}.` : "Invalid Supabase URL."
    };
  }

  const { secretKey, url } = requireSupabaseServerConfig();
  const supabase = createClient<Database>(url, secretKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false
    }
  });
  const { error } = await supabase.from("inquiries").select("id", { count: "exact", head: true }).limit(1);

  if (error) {
    return {
      connected: false,
      environment,
      reason: error.message
    };
  }

  return {
    connected: true,
    environment,
    reason: undefined
  };
}

export function requireSupabaseServerConfig() {
  const config = getSupabaseServerConfig();

  if (!config.url || !config.secretKey || !config.isConfigured) {
    throw new Error("Supabase server environment variables are not configured.");
  }

  return {
    secretKey: config.secretKey,
    url: config.url
  };
}
