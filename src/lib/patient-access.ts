import "server-only";

import { createHmac, timingSafeEqual } from "crypto";
import { getSupabaseServerConfig } from "@/lib/supabase/server-config";

export const PATIENT_ACCESS_COOKIE = "ayati_patient_access";
const accessMaxAgeSeconds = 60 * 60 * 24 * 14;

type PatientAccessPayload = {
  exp: number;
  references: string[];
};

function getSigningSecret() {
  const dedicatedSecret = process.env.PATIENT_ACCESS_SIGNING_SECRET?.trim();

  if (dedicatedSecret) {
    return dedicatedSecret;
  }

  if (process.env.NODE_ENV !== "production") {
    return getSupabaseServerConfig().secretKey;
  }

  return undefined;
}

function encode(value: PatientAccessPayload) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}

function decode(value: string): PatientAccessPayload | null {
  try {
    const parsed = JSON.parse(Buffer.from(value, "base64url").toString("utf8")) as PatientAccessPayload;

    if (!Array.isArray(parsed.references) || typeof parsed.exp !== "number") {
      return null;
    }

    return parsed;
  } catch {
    return null;
  }
}

function sign(payload: string) {
  const secret = getSigningSecret();

  if (!secret) {
    return null;
  }

  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function isValidSignature(payload: string, signature: string) {
  const expectedSignature = sign(payload);

  if (!expectedSignature) {
    return false;
  }

  const expected = Buffer.from(expectedSignature);
  const actual = Buffer.from(signature);

  return expected.length === actual.length && timingSafeEqual(expected, actual);
}

function readToken(value?: string) {
  if (!value) {
    return null;
  }

  const [payload, signature] = value.split(".");

  if (!payload || !signature || !isValidSignature(payload, signature)) {
    return null;
  }

  const decoded = decode(payload);

  if (!decoded || decoded.exp < Date.now()) {
    return null;
  }

  return decoded;
}

export function hasPatientInquiryAccess(cookieValue: string | undefined, reference: string) {
  const token = readToken(cookieValue);
  return Boolean(token?.references.includes(reference));
}

export function createPatientAccessCookieValue(cookieValue: string | undefined, reference: string) {
  const existingToken = readToken(cookieValue);
  const references = Array.from(new Set([...(existingToken?.references ?? []), reference])).slice(-20);
  const payload = encode({
    exp: Date.now() + accessMaxAgeSeconds * 1000,
    references
  });
  const signature = sign(payload);

  return signature ? `${payload}.${signature}` : null;
}

export function getPatientAccessCookieOptions() {
  return {
    httpOnly: true,
    maxAge: accessMaxAgeSeconds,
    path: "/",
    sameSite: "lax" as const,
    secure: process.env.NODE_ENV === "production"
  };
}
