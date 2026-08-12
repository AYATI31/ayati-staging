import { CheckCircle2, Circle, MapPin } from "lucide-react";
import { clsx } from "clsx";
import type { JourneyMilestoneState } from "@/types";

type JourneyStatusBadgeProps = {
  label: string;
  state: JourneyMilestoneState;
};

export function JourneyStatusBadge({ label, state }: JourneyStatusBadgeProps) {
  const Icon = state === "complete" ? CheckCircle2 : state === "current" ? MapPin : Circle;

  return (
    <span
      className={clsx(
        "inline-flex w-fit items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-semibold",
        state === "complete" && "border-ayati-line bg-ayati-mint text-ayati-teal",
        state === "current" && "border-[#FFD4C6] bg-[#FFF0E8] text-ayati-coral",
        state === "upcoming" && "border-ayati-line bg-ayati-paper text-ayati-muted"
      )}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}
