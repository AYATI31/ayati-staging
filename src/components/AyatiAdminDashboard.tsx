"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Activity, Building2, Database, RotateCcw, ShieldCheck, Users } from "lucide-react";
import type { AdminPilotSnapshot } from "@/lib/supabase/admin-pilot";

function formatTime(value: string) {
  return new Intl.DateTimeFormat("en-AE", { day: "2-digit", hour: "2-digit", minute: "2-digit", month: "short" }).format(new Date(value));
}

export function AyatiAdminDashboard({ snapshot }: { snapshot: AdminPilotSnapshot }) {
  const router = useRouter();
  const [selectedReference, setSelectedReference] = useState(snapshot.journeys[0]?.reference ?? "");
  const [action, setAction] = useState("start_review");
  const [startsAt, setStartsAt] = useState("");
  const [requirementLabel, setRequirementLabel] = useState("Insurance details");
  const [isSaving, setIsSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function run(body: Record<string, unknown>) {
    setIsSaving(true);
    setMessage("");
    try {
      const response = await fetch("/api/admin/pilot", {
        body: JSON.stringify(body),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = await response.json() as { error?: string };
      if (!response.ok) throw new Error(result.error);
      setMessage("Pilot environment updated.");
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "Something did not update. Try again.");
    } finally {
      setIsSaving(false);
    }
  }

  function runJourneyAction() {
    if (!selectedReference) return;
    if (action === "offer_appointment") {
      if (!startsAt) return setMessage("Choose an appointment time.");
      return void run({ action, reference: selectedReference, startsAt: new Date(startsAt).toISOString() });
    }
    if (action === "request_information") {
      return void run({ action, reference: selectedReference, requirementLabel, requirementType: requirementLabel.toLowerCase().includes("insurance") ? "insurance" : "other" });
    }
    void run({ action, reference: selectedReference });
  }

  return (
    <main className="grid gap-5">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-sm font-medium text-ayati-teal">AYATI Super Admin</p>
          <h1 className="text-3xl font-medium text-ayati-ink">Pilot controls</h1>
        </div>
        <button type="button" disabled={isSaving} onClick={() => void run({ action: "create_demo_journey", personaIndex: snapshot.journeys.length % 3 })} className="focus-ring min-h-11 rounded-md bg-ayati-teal px-5 text-sm font-medium text-white">
          Create dummy journey
        </button>
      </header>

      {message ? <p role="status" className="rounded-md bg-ayati-paper p-3 text-sm font-medium text-ayati-ink">{message}</p> : null}

      <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Facilities", snapshot.counts.facilities, Building2],
          ["Patients", snapshot.counts.patients, Users],
          ["Journeys", snapshot.counts.journeys, Activity],
          ["Clinic users", snapshot.counts.clinicUsers, ShieldCheck],
          ["Caregiver links", snapshot.counts.caregivers, Users]
        ].map(([label, value, Icon]) => {
          const MetricIcon = Icon as typeof Building2;
          return <div key={label as string} className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line"><MetricIcon className="h-4 w-4 text-ayati-teal" /><p className="mt-3 text-sm text-ayati-muted">{label as string}</p><p className="text-2xl font-medium text-ayati-ink">{value as number}</p></div>;
        })}
      </section>

      <section className="grid gap-5 lg:grid-cols-[0.9fr_1.1fr]">
        <div className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
          <h2 className="text-xl font-medium text-ayati-ink">Journey control</h2>
          <div className="mt-4 grid gap-3">
            <label className="grid gap-2 text-sm font-medium text-ayati-ink">Journey
              <select value={selectedReference} onChange={(event) => setSelectedReference(event.target.value)} className="focus-ring rounded-md border border-ayati-line bg-white px-3">
                <option value="">Select journey</option>
                {snapshot.journeys.map((journey) => <option key={journey.id} value={journey.reference}>{journey.reference} · {journey.stage}</option>)}
              </select>
            </label>
            <label className="grid gap-2 text-sm font-medium text-ayati-ink">Test event
              <select value={action} onChange={(event) => setAction(event.target.value)} className="focus-ring rounded-md border border-ayati-line bg-white px-3">
                <option value="start_review">Start clinic review</option>
                <option value="offer_appointment">Offer appointment</option>
                <option value="request_information">Request information</option>
                <option value="complete_care">Complete care step</option>
              </select>
            </label>
            {action === "offer_appointment" ? <label className="grid gap-2 text-sm font-medium text-ayati-ink">Appointment time<input type="datetime-local" value={startsAt} onChange={(event) => setStartsAt(event.target.value)} className="focus-ring rounded-md border border-ayati-line px-3" /></label> : null}
            {action === "request_information" ? <label className="grid gap-2 text-sm font-medium text-ayati-ink">Information required<input value={requirementLabel} onChange={(event) => setRequirementLabel(event.target.value)} className="focus-ring rounded-md border border-ayati-line px-3" /></label> : null}
            <button type="button" disabled={!selectedReference || isSaving} onClick={runJourneyAction} className="focus-ring min-h-11 rounded-md bg-ayati-teal px-5 text-sm font-medium text-white disabled:opacity-50">Run test event</button>
          </div>
        </div>

        <div className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
          <h2 className="text-xl font-medium text-ayati-ink">Journeys</h2>
          <div className="mt-4 max-h-80 overflow-y-auto">
            {snapshot.journeys.length ? snapshot.journeys.map((journey) => (
              <button key={journey.id} type="button" onClick={() => setSelectedReference(journey.reference ?? "")} className="focus-ring grid min-h-14 w-full grid-cols-[1fr_auto] items-center gap-3 border-b border-ayati-line px-2 text-left text-sm">
                <span><bdi className="font-medium text-ayati-ink">{journey.reference}</bdi><span className="block text-ayati-muted">{journey.responsibleParty}</span></span>
                <span className="text-ayati-muted">{journey.stage}</span>
              </button>
            )) : <p className="text-sm text-ayati-muted">No journeys yet.</p>}
          </div>
        </div>
      </section>

      <section className="grid gap-5 lg:grid-cols-3">
        <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
          <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Facilities</summary>
          <ul className="mt-3 grid gap-2 text-sm">{snapshot.facilities.map((facility) => <li key={facility.id}>{facility.name} · {facility.status}{facility.isDemo ? " · Demo" : ""}</li>)}</ul>
        </details>
        <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
          <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Journey events</summary>
          <ul className="mt-3 grid gap-2 text-sm">{snapshot.journeyEvents.slice(0, 10).map((event) => <li key={event.id}>{event.eventType} · {formatTime(event.createdAt)}</li>)}</ul>
        </details>
        <details className="rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line">
          <summary className="focus-ring cursor-pointer text-sm font-medium text-ayati-ink">Audit events</summary>
          <ul className="mt-3 grid gap-2 text-sm">{snapshot.auditEvents.slice(0, 10).map((event) => <li key={event.id}>{event.action} · {formatTime(event.createdAt)}</li>)}</ul>
        </details>
      </section>

      <section className="flex flex-col gap-4 rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3"><Database className="mt-0.5 h-5 w-5 text-ayati-teal" /><div><h2 className="font-medium text-ayati-ink">System diagnostics</h2><p className="text-sm text-ayati-muted">Database {snapshot.connected ? "connected" : "unavailable"} · {snapshot.recentErrors} recorded usability errors</p></div></div>
        <button type="button" disabled={isSaving} onClick={() => window.confirm("Delete all records explicitly marked as demo data?") && void run({ action: "reset_demo" })} className="focus-ring inline-flex min-h-11 items-center gap-2 rounded-md border border-rose-200 px-4 text-sm font-medium text-rose-700"><RotateCcw className="h-4 w-4" /> Reset demo data</button>
      </section>
    </main>
  );
}
