"use client";

import { type FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { CapsuleInput, PrimaryAction } from "@/components/ui/confidence";

type JourneyLookupProps = {
  initialReference?: string;
};

export function JourneyLookup({ initialReference = "" }: JourneyLookupProps) {
  const router = useRouter();
  const [reference, setReference] = useState(initialReference);
  const [phone, setPhone] = useState("");
  const [error, setError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSubmitting(true);
    setError("");

    try {
      const response = await fetch("/api/patient/track", {
        body: JSON.stringify({
          phone,
          reference
        }),
        headers: {
          "Content-Type": "application/json"
        },
        method: "POST"
      });
      const result = (await response.json()) as { error?: string; redirectTo?: string; verified?: boolean };

      if (!response.ok || !result.verified || !result.redirectTo) {
        setError(result.error ?? "Unable to find this inquiry. Check the reference and phone number.");
        return;
      }

      router.push(result.redirectTo);
      router.refresh();
    } catch {
      setError("Unable to resume this journey right now.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={submit} className="grid gap-4 rounded-md bg-ayati-paper p-4">
      <CapsuleInput
        autoComplete="tel"
        label="Phone number"
        onChange={(event) => setPhone(event.target.value)}
        placeholder="+971..."
        required
        value={phone}
      />

      <CapsuleInput
        autoComplete="off"
        label="Reference number"
        onChange={(event) => setReference(event.target.value)}
        placeholder="AYATI-123456"
        required
        value={reference}
      />

      {error ? (
        <p role="alert" className="rounded-md border border-rose-200 bg-rose-50 px-3 py-2 text-sm leading-6 text-rose-700">
          {error}
        </p>
      ) : null}

      <PrimaryAction
        type="submit"
        disabled={isSubmitting}
        className="w-full text-base"
      >
        {isSubmitting ? "Checking" : "Track"}
      </PrimaryAction>
    </form>
  );
}
