"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { HeartPulse, Home, Search, ShieldCheck, UserRoundCheck, UserRoundCog, UsersRound, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";
import { SignOutButton } from "@/components/SignOutButton";

export type ProductSurface = "patient" | "clinic-admin" | "ayati-super-admin";

const surfaceConfig = {
  patient: {
    badge: "Patient/Caregiver App",
    subtitle: "Healthcare confidence layer",
    nav: [
      { href: "/", label: "Home", icon: Home },
      { href: "/discover", label: "Find care", icon: Search },
      { href: "/patient/track", label: "My care", icon: UserRoundCheck },
      { href: "/caregiver", label: "Caregiver", icon: UsersRound }
    ]
  },
  "clinic-admin": {
    badge: "Clinic Admin",
    subtitle: "Continuity workspace",
    nav: [
      { href: "/clinic-admin", label: "Queue", icon: UserRoundCog },
      { href: "/privacy", label: "Boundaries", icon: ShieldCheck }
    ]
  },
  "ayati-super-admin": {
    badge: "AYATI Super Admin",
    subtitle: "Operator control",
    nav: [
      { href: "/ayati-admin", label: "Control", icon: ShieldCheck },
      { href: "/ayati-admin/care-actions", label: "Care actions", icon: UserRoundCheck },
      { href: "/ayati-admin/clinics/new", label: "Add clinic", icon: UserRoundCog },
      { href: "/privacy", label: "Boundaries", icon: ShieldCheck }
    ]
  }
} satisfies Record<ProductSurface, { badge: string; subtitle: string; nav: Array<{ href: string; label: string; icon: LucideIcon }> }>;

export function AppHeader({ surface }: { surface: ProductSurface }) {
  const pathname = usePathname();
  const config = surfaceConfig[surface];

  return (
    <header className="sticky top-0 z-40 border-b border-ayati-line bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-col gap-2 px-4 py-2 sm:flex-row sm:items-center sm:gap-4 sm:px-6 sm:py-3 lg:px-8">
        <div className="flex min-w-0 items-center gap-4 sm:flex-1">
          <Link href="/" className="flex w-fit items-center gap-3 focus-ring rounded-md">
            <span className="flex h-9 w-9 items-center justify-center rounded-md bg-ayati-teal text-white sm:h-10 sm:w-10">
              <HeartPulse className="h-5 w-5" aria-hidden="true" />
            </span>
            <span>
              <span className="block text-base font-semibold tracking-normal text-ayati-ink sm:text-lg">AYATI</span>
              <span className="hidden text-xs font-medium text-ayati-muted sm:block">{config.subtitle}</span>
            </span>
          </Link>

          <span className="hidden w-fit rounded-md bg-ayati-paper px-3 py-1.5 text-xs font-semibold text-ayati-muted lg:inline-flex">
            {config.badge}
          </span>
        </div>
        <nav
          aria-label="Primary navigation"
          className={clsx(
            "grid w-full min-w-0 gap-1 sm:flex sm:w-auto",
            surface === "patient" ? "grid-cols-4" : surface === "clinic-admin" ? "grid-cols-2" : "grid-cols-4"
          )}
        >
            {config.nav.map((item) => {
              const Icon = item.icon;
              const active = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={clsx(
                    "focus-ring inline-flex min-w-0 flex-col items-center justify-center gap-1 rounded-md border px-1 py-2 text-xs font-medium transition sm:shrink-0 sm:flex-row sm:gap-2 sm:px-3 sm:text-sm",
                    active
                      ? "border-ayati-teal bg-ayati-mint text-ayati-teal"
                      : "border-transparent text-ayati-muted hover:border-ayati-line hover:bg-ayati-paper hover:text-ayati-ink"
                  )}
                >
                  <Icon className="h-4 w-4" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        {surface !== "patient" ? <SignOutButton /> : null}
      </div>
    </header>
  );
}
