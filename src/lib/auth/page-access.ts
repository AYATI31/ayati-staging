import "server-only";

import { redirect } from "next/navigation";
import { getPrincipal, type AyatiPrincipal } from "@/lib/auth/principal";

export async function requirePageRole(roles: AyatiPrincipal["role"][], nextPath: string) {
  const principal = await getPrincipal();

  if (!principal) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}`);
  }

  if (!roles.includes(principal.role)) {
    redirect(`/login?next=${encodeURIComponent(nextPath)}&reason=role`);
  }

  return principal;
}
