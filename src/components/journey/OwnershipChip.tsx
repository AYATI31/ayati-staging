import { CheckCircle2, Clock3, UserRoundCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/confidence";
import type { PatientJourneyOwnership } from "@/types";

type OwnershipChipProps = {
  ownership: PatientJourneyOwnership;
};

export function ownershipLabel(ownership: PatientJourneyOwnership) {
  if (ownership === "patient") return "Waiting on: You";
  if (ownership === "clinic") return "Waiting on: Clinic";
  return "Nothing needed right now";
}

export function OwnershipChip({ ownership }: OwnershipChipProps) {
  if (ownership === "patient") {
    return <StatusBadge icon={UserRoundCheck} label={ownershipLabel(ownership)} tone="amber" />;
  }

  if (ownership === "clinic") {
    return <StatusBadge icon={Clock3} label={ownershipLabel(ownership)} tone="blue" />;
  }

  return <StatusBadge icon={CheckCircle2} label={ownershipLabel(ownership)} tone="green" />;
}
