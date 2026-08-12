const showDebug = process.env.NEXT_PUBLIC_SHOW_DEBUG === "true";
const appMode = process.env.NEXT_PUBLIC_AYATI_MODE ?? process.env.NEXT_PUBLIC_APP_MODE ?? "";

export const isProductionLike = process.env.NODE_ENV === "production" || appMode === "production" || appMode === "pilot";
export const isDemoMode = appMode === "demo";
export const isDebugMode = process.env.NODE_ENV !== "production" && showDebug;

export function shouldHideSyntheticData() {
  return isProductionLike && !isDemoMode;
}

export function isSyntheticPatientName(value?: string | null) {
  const text = value?.toLowerCase() ?? "";
  return text.includes("e2e") || text.includes("test patient") || text.includes("demo patient");
}

export function isSyntheticReference(value?: string | null) {
  const text = value?.toUpperCase() ?? "";
  return text.includes("E2E") || text.startsWith("AYATI-DEMO-") || text.startsWith("AYATI-TEST-");
}

export function maskPhoneNumber(value?: string | null) {
  if (!value) return "Contact on file";

  const digits = value.replace(/\D/g, "");
  if (digits.length < 7) return "Contact on file";

  const prefix = value.trim().startsWith("+") ? `+${digits.slice(0, 5)}` : digits.slice(0, 5);
  return `${prefix}****${digits.slice(-3)}`;
}
