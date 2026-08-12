"use client";

export type PilotEventName =
  | "home_viewed"
  | "start_here_opened"
  | "journey_opened"
  | "journey_expanded"
  | "appointment_offer_viewed"
  | "appointment_confirm_clicked"
  | "appointment_confirm_success"
  | "request_info_viewed"
  | "document_action_started"
  | "caregiver_switched"
  | "navigation_back"
  | "error_encountered";

export type PilotSurface = "patient" | "caregiver" | "clinic" | "admin";

function getSessionId() {
  const key = "ayati_pilot_session";
  const existing = sessionStorage.getItem(key);
  if (existing) return existing;
  const created = crypto.randomUUID();
  sessionStorage.setItem(key, created);
  return created;
}

export function trackPilotEvent({
  eventName,
  metadata,
  reference,
  surface
}: {
  eventName: PilotEventName;
  metadata?: Record<string, boolean | number | string>;
  reference?: string;
  surface: PilotSurface;
}) {
  if (typeof window === "undefined") return;

  void fetch("/api/pilot-events", {
    body: JSON.stringify({ eventName, metadata, reference, sessionId: getSessionId(), surface }),
    headers: { "Content-Type": "application/json" },
    keepalive: true,
    method: "POST"
  }).catch(() => undefined);
}
