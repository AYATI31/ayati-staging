"use client";

import { type FormEvent, useState } from "react";
import { Send } from "lucide-react";
import { CapsuleInput } from "@/components/CapsuleInput";
import { UpdateCard } from "@/components/ui/confidence";

export type FamilyUpdateItem = {
  body: string;
  id: string;
  sender: string;
  time?: string;
};

export function FamilyUpdates({
  emptyText = "Journey updates appear here.",
  items,
  title = "Family updates",
  onSubmit,
  updateValue,
  onUpdateChange
}: {
  emptyText?: string;
  items: FamilyUpdateItem[];
  title?: string;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onUpdateChange: (value: string) => void;
  updateValue: string;
}) {
  const [showAll, setShowAll] = useState(false);
  const visibleItems = showAll ? items : items.slice(0, 2);

  return (
    <section aria-labelledby="family-updates-heading" className="rounded-md bg-ayati-paper p-4">
      <div className="flex items-center gap-2">
        <Send className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
        <h3 id="family-updates-heading" className="text-lg font-medium text-ayati-ink">
          {title}
        </h3>
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_auto]">
        <CapsuleInput
          label="Update"
          onChange={(event) => onUpdateChange(event.target.value)}
          placeholder="Insurance uploaded"
          value={updateValue}
        />
        <button
          type="submit"
          className="focus-ring self-end rounded-full bg-white px-4 py-3 text-sm font-medium text-ayati-ink shadow-sm ring-1 ring-ayati-line"
        >
          Add update
        </button>
      </form>

      <div className="mt-4 grid gap-2">
        {visibleItems.length ? (
          visibleItems.map((item) => (
            <UpdateCard body={item.body} key={item.id} sender={item.sender} time={item.time} />
          ))
        ) : (
          <p className="rounded-md bg-white p-3 text-sm font-medium text-ayati-muted">{emptyText}</p>
        )}
      </div>

      {items.length > 2 ? (
        <button
          type="button"
          onClick={() => setShowAll((current) => !current)}
          className="focus-ring mt-3 min-h-11 rounded-full px-3 text-sm font-medium text-ayati-teal"
        >
          {showAll ? "Show less" : "View all"}
        </button>
      ) : null}
    </section>
  );
}
