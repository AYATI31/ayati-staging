"use client";

import { useEffect, useRef } from "react";
import { trackPilotEvent, type PilotEventName, type PilotSurface } from "@/lib/pilot/analytics-client";

export function PilotPageEvent({
  eventName,
  reference,
  surface
}: {
  eventName: PilotEventName;
  reference?: string;
  surface: PilotSurface;
}) {
  const recorded = useRef(false);

  useEffect(() => {
    if (recorded.current) return;
    recorded.current = true;
    trackPilotEvent({ eventName, reference, surface });
  }, [eventName, reference, surface]);
  return null;
}
