import { BarChart3, CheckCircle2, Clock3, UsersRound } from "lucide-react";
import type { CareActionQueueSnapshot } from "@/types";

function formatPercent(value?: number) {
  if (typeof value !== "number") return "0%";
  return `${Math.round(value * 100)}%`;
}

function formatDuration(seconds?: number) {
  if (typeof seconds !== "number") return "Not available";
  const hours = Math.round(seconds / 3600);
  if (hours < 24) return `${hours || 1}h`;
  return `${Math.round(hours / 24)}d`;
}

export function CareActionPilotAnalytics({ snapshot }: { snapshot: CareActionQueueSnapshot }) {
  const metrics = snapshot.metrics;
  const cards = [
    { icon: BarChart3, label: "Total Care Actions", value: metrics?.total ?? 0 },
    { icon: Clock3, label: "Active", value: metrics?.active ?? 0 },
    { icon: CheckCircle2, label: "Completed", value: metrics?.completed ?? 0 },
    { icon: UsersRound, label: "Overdue", value: metrics?.overdue ?? 0 }
  ];

  return (
    <div className="grid gap-5">
      <section className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <p className="text-sm font-medium text-ayati-muted">Pilot metrics</p>
        <h1 className="mt-1 text-3xl font-medium text-ayati-ink">Care Action execution</h1>
        <p className="mt-2 text-sm leading-6 text-ayati-muted">
          Operational completion metrics from Care Action events. No clinical outcome, prediction, or revenue claim is inferred.
        </p>
      </section>

      {!snapshot.enabled ? (
        <section className="rounded-md border border-ayati-line bg-white p-5 text-sm text-ayati-muted">
          {snapshot.reason ?? "Care Actions pilot is not enabled for this organization."}
        </section>
      ) : null}

      <section className="grid gap-3 md:grid-cols-4">
        {cards.map((card) => {
          const Icon = card.icon;

          return (
            <div key={card.label} className="rounded-md border border-ayati-line bg-white p-4 shadow-sm">
              <Icon className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
              <p className="mt-3 text-sm font-medium text-ayati-muted">{card.label}</p>
              <p className="mt-1 text-3xl font-medium text-ayati-ink">{card.value}</p>
            </div>
          );
        })}
      </section>

      <section className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
          <h2 className="text-lg font-medium text-ayati-ink">Queue state</h2>
          <dl className="mt-4 grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Waiting on Patient</dt>
              <dd className="text-sm font-medium text-ayati-ink">{metrics?.waitingOnPatient ?? 0}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Waiting on Clinic</dt>
              <dd className="text-sm font-medium text-ayati-ink">{metrics?.waitingOnClinic ?? 0}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Waiting on Payer</dt>
              <dd className="text-sm font-medium text-ayati-ink">{metrics?.waitingOnPayer ?? 0}</dd>
            </div>
          </dl>
        </div>

        <div className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
          <h2 className="text-lg font-medium text-ayati-ink">Execution quality</h2>
          <dl className="mt-4 grid gap-3">
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Completion rate</dt>
              <dd className="text-sm font-medium text-ayati-ink">{formatPercent(metrics?.completionRate)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Median time to completion</dt>
              <dd className="text-sm font-medium text-ayati-ink">{formatDuration(metrics?.medianTimeToCompletionSeconds)}</dd>
            </div>
            <div className="flex items-center justify-between gap-3">
              <dt className="text-sm text-ayati-muted">Average staff interventions</dt>
              <dd className="text-sm font-medium text-ayati-ink">{metrics?.averageStaffInterventionsPerAction ?? 0}</dd>
            </div>
          </dl>
        </div>
      </section>

      <section className="rounded-md border border-ayati-line bg-white p-5 shadow-sm">
        <h2 className="text-lg font-medium text-ayati-ink">Top blocker categories</h2>
        <div className="mt-4 grid gap-2">
          {metrics?.topBlockers.length ? (
            metrics.topBlockers.map((blocker) => (
              <div key={blocker.blockerType} className="flex items-center justify-between gap-3 rounded-md bg-ayati-paper px-3 py-2 text-sm">
                <span className="font-medium capitalize text-ayati-ink">{blocker.blockerType.replaceAll("_", " ")}</span>
                <span className="text-ayati-muted">{blocker.count}</span>
              </div>
            ))
          ) : (
            <p className="text-sm text-ayati-muted">No blocker categories recorded yet.</p>
          )}
        </div>
      </section>
    </div>
  );
}
