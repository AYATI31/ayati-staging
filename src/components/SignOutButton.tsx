"use client";

import { useRouter } from "next/navigation";

export function SignOutButton() {
  const router = useRouter();

  return (
    <button
      type="button"
      onClick={async () => {
        await fetch("/api/auth/logout", { method: "POST" });
        router.push("/");
        router.refresh();
      }}
      className="focus-ring min-h-11 shrink-0 rounded-md px-3 text-sm font-medium text-ayati-muted hover:bg-ayati-paper hover:text-ayati-ink"
    >
      Sign out
    </button>
  );
}
