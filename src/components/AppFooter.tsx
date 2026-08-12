import Link from "next/link";
import type { ProductSurface } from "@/components/AppHeader";

const footerLinks = {
  patient: [
    { href: "/about", label: "About" },
    { href: "/privacy", label: "Privacy & disclaimer" },
    { href: "/login", label: "Clinic / admin access" }
  ],
  "clinic-admin": [
    { href: "/clinic-admin", label: "Clinic workspace" },
    { href: "/privacy", label: "Privacy & disclaimer" }
  ],
  "ayati-super-admin": [
    { href: "/ayati-admin", label: "Super admin" },
    { href: "/privacy", label: "Compliance boundaries" }
  ]
} satisfies Record<ProductSurface, Array<{ href: string; label: string }>>;

export function AppFooter({ surface = "patient" }: { surface?: ProductSurface }) {
  return (
    <footer className="border-t border-ayati-line bg-white">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-sm text-ayati-muted sm:px-6 md:flex-row md:items-center md:justify-between lg:px-8">
        <p>AYATI helps patients, caregivers, and clinics coordinate healthcare next steps. It is not an EMR.</p>
        <div className="flex flex-wrap gap-4">
          {footerLinks[surface].map((link) => (
            <Link key={link.href} href={link.href} className="focus-ring rounded-sm hover:text-ayati-ink">
              {link.label}
            </Link>
          ))}
        </div>
      </div>
    </footer>
  );
}
