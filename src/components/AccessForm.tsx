"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CapsuleInput, PrimaryAction } from "@/components/ui/confidence";

export function AccessForm({ buttonLabel = "Continue", nextPath = "/" }: { buttonLabel?: string; nextPath?: string }) {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/auth/login", {
        body: JSON.stringify({ email, nextPath, password }),
        headers: { "Content-Type": "application/json" },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; redirectTo?: string };

      if (!response.ok || !result.redirectTo) {
        setError(result.error ?? "Unable to sign in.");
        return;
      }

      router.replace(result.redirectTo);
      router.refresh();
    } catch {
      setError("Something did not update. Try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form className="grid gap-4" onSubmit={submit}>
      <CapsuleInput
        autoComplete="email"
        label="Email"
        onChange={(event) => setEmail(event.target.value)}
        required
        type="email"
        value={email}
      />
      <CapsuleInput
        autoComplete="current-password"
        label="Password"
        onChange={(event) => setPassword(event.target.value)}
        required
        type="password"
        value={password}
      />
      {error ? <p className="rounded-md bg-rose-50 px-3 py-2 text-sm text-rose-700" role="alert">{error}</p> : null}
      <PrimaryAction className="w-full" disabled={isSubmitting} type="submit">
        {isSubmitting ? "Signing in" : buttonLabel}
      </PrimaryAction>
    </form>
  );
}
