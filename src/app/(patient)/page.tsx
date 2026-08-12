import { HeartPulse, Search, UserRoundCheck, UsersRound } from "lucide-react";
import { CompactTrustStrip } from "@/components/CompactTrustStrip";
import { PrimaryCard } from "@/components/ui/confidence";
import { PilotPageEvent } from "@/components/PilotPageEvent";

const entryCards = [
  {
    action: "Start",
    body: "Tell us what happened.",
    href: "/help-me-choose?entry=start",
    icon: HeartPulse,
    title: "Start Here"
  },
  {
    action: "Open",
    body: "Track an existing request.",
    href: "/patient/track",
    icon: UserRoundCheck,
    title: "My Care"
  },
  {
    action: "Manage",
    body: "Manage care for someone else.",
    href: "/caregiver",
    icon: UsersRound,
    title: "Caregiver"
  },
  {
    action: "Find care",
    body: "Search if you already know what you need.",
    href: "/discover",
    icon: Search,
    title: "Find Care"
  }
];

export default function HomePage() {
  return (
    <div className="bg-ayati-warm">
      <PilotPageEvent eventName="home_viewed" surface="patient" />
      <section className="mx-auto grid min-h-[calc(100dvh-154px)] max-w-6xl content-center gap-5 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-medium uppercase tracking-normal text-ayati-teal">Healthcare confidence layer</p>
          <h1 className="mt-2 text-4xl font-medium tracking-normal text-ayati-ink">Choose one path.</h1>
          <p className="mt-2 text-base font-medium leading-7 text-ayati-muted">Clear next steps, not diagnosis.</p>
        </div>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          {entryCards.map((card) => {
            const Icon = card.icon;

            return (
              <PrimaryCard
                action={card.action}
                body={card.body}
                href={card.href}
                icon={Icon}
                key={card.title}
                title={card.title}
              />
            );
          })}
        </div>

        <div className="mt-4">
          <CompactTrustStrip />
        </div>
      </section>
    </div>
  );
}
