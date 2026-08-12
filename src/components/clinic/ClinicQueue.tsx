import type { ReactNode } from "react";
import { AlertTriangle, Clock3 } from "lucide-react";
import { clsx } from "clsx";
import { StatusBadge } from "@/components/ui/confidence";
import type { Inquiry } from "@/types";

export type ClinicQueueTab = "New" | "Booked" | "Pending";

export function ClinicQueueTabs({
  activeTab,
  counts,
  onChange
}: {
  activeTab: ClinicQueueTab;
  counts: Record<ClinicQueueTab, number>;
  onChange: (tab: ClinicQueueTab) => void;
}) {
  const tabs: ClinicQueueTab[] = ["New", "Booked", "Pending"];

  return (
    <div className="grid grid-cols-3 gap-2" role="tablist" aria-label="Clinic queue status">
      {tabs.map((tab) => (
        <button
          aria-selected={activeTab === tab}
          className={clsx(
            "focus-ring rounded-full px-3 py-2 text-sm font-medium transition",
            activeTab === tab ? "bg-ayati-ink text-white" : "bg-ayati-paper text-ayati-muted hover:text-ayati-ink"
          )}
          key={tab}
          onClick={() => onChange(tab)}
          role="tab"
          type="button"
        >
          {tab} <span className="ms-1 opacity-80">{counts[tab]}</span>
        </button>
      ))}
    </div>
  );
}

export function ClinicQueueCard({
  actionLabel,
  blockerReason,
  category,
  elapsed,
  inquiry,
  isSelected,
  onSelect,
  waitingOwner
}: {
  actionLabel: string;
  blockerReason?: string;
  category: ClinicQueueTab;
  elapsed: string;
  inquiry: Inquiry;
  isSelected: boolean;
  onSelect: () => void;
  waitingOwner: string;
}) {
  const urgencyTone = inquiry.urgency === "Urgent" ? "red" : inquiry.urgency === "Soon" ? "amber" : "gray";

  return (
    <button
      className={clsx(
        "focus-ring w-full min-h-[9.25rem] overflow-hidden rounded-md bg-white p-4 text-left shadow-sm ring-1 ring-inset transition",
        isSelected ? "ring-blue-500" : "ring-ayati-line hover:ring-ayati-teal"
      )}
      onClick={onSelect}
      type="button"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-base font-medium text-ayati-ink">{inquiry.patientName}</p>
          <p className="mt-1 truncate text-xs font-medium text-ayati-muted">{inquiry.serviceInterest || "Service not stated"}</p>
        </div>
        <StatusBadge
          icon={inquiry.urgency === "Urgent" ? AlertTriangle : Clock3}
          label={inquiry.urgency}
          tone={urgencyTone}
        />
      </div>
      <div className="mt-3 grid gap-2 text-xs font-medium text-ayati-muted sm:grid-cols-2">
        <span>{blockerReason && blockerReason !== "No blocker" ? blockerReason : category}</span>
        <span>{waitingOwner}</span>
        <span>{elapsed}</span>
        <span className="text-ayati-ink">{actionLabel}</span>
      </div>
    </button>
  );
}

export function ClinicWorkspacePanel({
  actionControls,
  actionLabel,
  blockerReason,
  category,
  children,
  confidence,
  evidence,
  inquiry,
  onPrimaryAction,
  onSecondaryAction,
  primaryDisabled,
  secondaryActions = [],
  waitingOwner
}: {
  actionControls?: ReactNode;
  actionLabel: string;
  blockerReason?: string;
  category: ClinicQueueTab;
  children: ReactNode;
  confidence: string;
  evidence: string[];
  inquiry: Inquiry;
  onPrimaryAction: () => void;
  onSecondaryAction?: (action: string) => void;
  primaryDisabled?: boolean;
  secondaryActions?: string[];
  waitingOwner: string;
}) {
  return (
    <section className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
      <div className="grid gap-4">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <p className="text-sm font-medium text-ayati-muted">{category}</p>
            <h2 className="mt-1 text-4xl font-medium leading-tight text-ayati-ink">{inquiry.patientName}</h2>
          </div>
          <StatusBadge label={waitingOwner} tone={waitingOwner.includes("Patient") ? "amber" : waitingOwner.includes("Nothing") ? "green" : "blue"} />
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md bg-ayati-warm p-3">
            <p className="text-xs font-medium uppercase text-ayati-muted">Action</p>
            <p className="mt-1 text-lg font-medium text-ayati-ink">{actionLabel}</p>
          </div>
          <div className="rounded-md bg-ayati-warm p-3">
            <p className="text-xs font-medium uppercase text-ayati-muted">Confidence</p>
            <p className="mt-1 text-lg font-medium text-ayati-ink">{confidence}</p>
          </div>
          <div className="rounded-md bg-ayati-warm p-3">
            <p className="text-xs font-medium uppercase text-ayati-muted">Status</p>
            <p className="mt-1 text-lg font-medium text-ayati-ink">{inquiry.status}</p>
          </div>
        </div>

        {blockerReason && blockerReason !== "No blocker" ? (
          <div className="rounded-md bg-amber-50 px-3 py-2 text-sm font-medium text-amber-900">
            {blockerReason}
          </div>
        ) : null}

        {actionControls}

        <button
          className="focus-ring inline-flex min-h-11 w-fit items-center justify-center rounded-full bg-ayati-teal px-5 py-3 text-sm font-medium text-white hover:bg-[#0B5552] disabled:cursor-not-allowed disabled:bg-emerald-100 disabled:text-emerald-800"
          disabled={primaryDisabled}
          onClick={onPrimaryAction}
          type="button"
        >
          {actionLabel}
        </button>

        {secondaryActions.length ? (
          <details className="rounded-md bg-ayati-paper p-3 text-sm">
            <summary className="focus-ring cursor-pointer font-medium text-ayati-ink">Other actions</summary>
            <div className="mt-3 flex flex-wrap gap-2">
              {secondaryActions.map((action) => (
                <button
                  className="focus-ring min-h-11 rounded-full bg-white px-4 py-2 text-sm font-medium text-ayati-ink shadow-sm ring-1 ring-ayati-line"
                  key={action}
                  onClick={() => onSecondaryAction?.(action)}
                  type="button"
                >
                  {action}
                </button>
              ))}
            </div>
          </details>
        ) : null}

        <div className="rounded-md bg-ayati-warm p-3">
          <p className="text-xs font-medium uppercase text-ayati-muted">Key evidence</p>
          <p className="mt-1 text-sm font-medium text-ayati-ink">{evidence[0] ?? "Evidence pending."}</p>
        </div>

        <details className="rounded-md bg-ayati-paper p-3 text-sm">
          <summary className="focus-ring cursor-pointer font-medium text-ayati-ink">More evidence</summary>
          <div className="mt-3 grid gap-2">
            {evidence.length ? (
              evidence.map((item) => (
                <p className="rounded-md bg-white px-3 py-2 font-medium text-ayati-muted" key={item}>
                  {item}
                </p>
              ))
            ) : (
              <p className="font-medium text-ayati-muted">Evidence pending.</p>
            )}
          </div>
        </details>

        {children}
      </div>
    </section>
  );
}
