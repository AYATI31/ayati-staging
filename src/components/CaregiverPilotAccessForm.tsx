"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CapsuleInput, PrimaryAction } from "@/components/ui/confidence";

export function CaregiverPilotAccessForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState(initialError ?? "");
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError("");
    setIsSubmitting(true);

    try {
      const response = await fetch("/api/auth/caregiver-pilot", {
        body: JSON.stringify({ code }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = await response.json() as { error?: string; redirectTo?: string };

      if (!response.ok || !result.redirectTo) {
        setError(result.error ?? "The access code was not recognised.");
        return;
      }

      router.replace(result.redirectTo);
      router.refresh();
    } catch {
      setError("Something did not update. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <form action="/api/auth/caregiver-pilot" className="grid gap-4" method="post" onSubmit={submit}>
      <CapsuleInput
        autoComplete="one-time-code"
        inputMode="numeric"
        label="Pilot access code"
        maxLength={4}
        name="code"
        onChange={(event) => setCode(event.target.value.replace(/\D/g, "").slice(0, 4))}
        pattern="[0-9]{4}"
        placeholder="4 digits"
        required
        type="password"
        value={code}
      />
      {error ? <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p> : null}
      <PrimaryAction className="w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Opening" : "Open caregiver mode"}
      </PrimaryAction>
    </form>
  );
}
