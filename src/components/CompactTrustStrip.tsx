import { Languages, Route, ShieldCheck, Stethoscope } from "lucide-react";

const trustItems = [
  { icon: Languages, label: "Bilingual" },
  { icon: ShieldCheck, label: "Insurance-aware" },
  { icon: Stethoscope, label: "No diagnosis" },
  { icon: Route, label: "Clear next step" }
];

export function CompactTrustStrip() {
  return (
    <div className="grid gap-2 sm:grid-cols-4" aria-label="AYATI trust markers">
      {trustItems.map((item) => {
        const Icon = item.icon;

        return (
          <div key={item.label} className="flex min-h-11 items-center justify-center gap-2 rounded-md border border-ayati-line bg-white px-3 py-2 text-sm font-medium text-ayati-ink">
            <Icon className="h-4 w-4 text-ayati-teal" aria-hidden="true" />
            {item.label}
          </div>
        );
      })}
    </div>
  );
}
