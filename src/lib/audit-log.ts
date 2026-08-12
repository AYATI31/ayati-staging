"use client";

import type { AuditLogEvent } from "@/types";

const auditKey = "ayati_audit_log_events";
const auditStorageEvent = "ayati-audit-log-change";

type AuditLogInput = Omit<AuditLogEvent, "createdAt" | "id"> & {
  createdAt?: string;
  id?: string;
};

function canUseStorage() {
  return typeof window !== "undefined" && Boolean(window.localStorage);
}

function readAuditEvents(): AuditLogEvent[] {
  if (!canUseStorage()) {
    return [];
  }

  try {
    const value = window.localStorage.getItem(auditKey);
    const parsed = value ? JSON.parse(value) : [];
    return Array.isArray(parsed) ? parsed.filter(isAuditLogEvent) : [];
  } catch {
    return [];
  }
}

function isAuditLogEvent(value: unknown): value is AuditLogEvent {
  if (!value || typeof value !== "object") {
    return false;
  }

  const item = value as Record<string, unknown>;
  return (
    typeof item.id === "string" &&
    typeof item.actorRole === "string" &&
    typeof item.action === "string" &&
    typeof item.entityType === "string" &&
    typeof item.entityId === "string" &&
    typeof item.surface === "string" &&
    typeof item.createdAt === "string"
  );
}

export function getAuditLogEvents() {
  return readAuditEvents().sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
}

export function recordAuditEvent(event: AuditLogInput) {
  if (!canUseStorage()) {
    return;
  }

  const now = new Date().toISOString();
  const nextEvent: AuditLogEvent = {
    ...event,
    createdAt: event.createdAt ?? now,
    id: event.id ?? `audit-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
  };

  window.localStorage.setItem(auditKey, JSON.stringify([nextEvent, ...readAuditEvents()].slice(0, 250)));
  window.dispatchEvent(new Event(auditStorageEvent));
}

export function subscribeAuditLog(listener: () => void) {
  if (typeof window === "undefined") {
    return () => {};
  }

  window.addEventListener("storage", listener);
  window.addEventListener(auditStorageEvent, listener);

  return () => {
    window.removeEventListener("storage", listener);
    window.removeEventListener(auditStorageEvent, listener);
  };
}
