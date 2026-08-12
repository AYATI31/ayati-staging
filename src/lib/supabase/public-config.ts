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

function matchesExpectedProject(value: string | undefined) {
  const expectedProjectRef = process.env.NEXT_PUBLIC_SUPABASE_EXPECTED_PROJECT_REF?.trim();

  if (!expectedProjectRef || !value) return true;

  try {
    return new URL(value).hostname.split(".")[0] === expectedProjectRef;
  } catch {
    return false;
  }
}

export function getSupabasePublicConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  return {
    isConfigured: Boolean(url && publishableKey && isValidSupabaseUrl(url) && matchesExpectedProject(url)),
    publishableKey,
    url
  };
}

export function requireSupabasePublicConfig() {
  const config = getSupabasePublicConfig();

  if (!config.url || !config.publishableKey || !config.isConfigured) {
    throw new Error("Supabase public environment variables are not configured.");
  }

  return {
    publishableKey: config.publishableKey,
    url: config.url
  };
}
