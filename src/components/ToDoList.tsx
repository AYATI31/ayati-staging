"use client";

import { type FormEvent } from "react";
import { CheckCircle2 } from "lucide-react";
import { CapsuleInput } from "@/components/CapsuleInput";
import { TaskCard } from "@/components/ui/confidence";

export type ToDoItem = {
  done: boolean;
  dueDate?: string;
  id: string;
  label: string;
};

export function ToDoList({
  dueDate,
  items,
  label,
  onDueDateChange,
  onLabelChange,
  onSubmit,
  onToggle
}: {
  dueDate: string;
  items: ToDoItem[];
  label: string;
  onDueDateChange: (value: string) => void;
  onLabelChange: (value: string) => void;
  onSubmit: (event: FormEvent<HTMLFormElement>) => void;
  onToggle: (id: string, done: boolean) => void;
}) {
  const openItems = items.filter((item) => !item.done);
  const completedItems = items.filter((item) => item.done);
  const visibleOpenItems = openItems.slice(0, 3);
  const hiddenOpenItems = openItems.slice(3);

  return (
    <section className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="h-5 w-5 text-ayati-teal" aria-hidden="true" />
        <h2 className="text-xl font-medium text-ayati-ink">To Do</h2>
      </div>

      <form onSubmit={onSubmit} className="mt-4 grid gap-3 sm:grid-cols-[1fr_160px_auto]">
        <CapsuleInput
          label="Task"
          onChange={(event) => onLabelChange(event.target.value)}
          placeholder="Bring insurance card"
          value={label}
        />
        <CapsuleInput
          label="Due"
          onChange={(event) => onDueDateChange(event.target.value)}
          type="date"
          value={dueDate}
        />
        <button
          type="submit"
          className="focus-ring self-end rounded-full bg-white px-4 py-3 text-sm font-medium text-ayati-ink shadow-sm ring-1 ring-ayati-line"
        >
          Add
        </button>
      </form>

      <div className="mt-4 grid gap-2">
        {visibleOpenItems.length ? (
          visibleOpenItems.map((item) => (
            <TaskCard
              checked={item.done}
              dueDate={item.dueDate}
              key={item.id}
              label={item.label}
              onChange={(checked) => onToggle(item.id, checked)}
            />
          ))
        ) : (
          <p className="rounded-md bg-ayati-warm p-3 text-sm font-medium text-ayati-muted">No tasks yet.</p>
        )}
      </div>

      {hiddenOpenItems.length ? (
        <details className="mt-3 rounded-md bg-ayati-paper p-3 text-sm">
          <summary className="focus-ring cursor-pointer font-medium text-ayati-ink">More open tasks</summary>
          <div className="mt-3 grid gap-2">
            {hiddenOpenItems.map((item) => (
              <TaskCard
                checked={item.done}
                dueDate={item.dueDate}
                key={item.id}
                label={item.label}
                onChange={(checked) => onToggle(item.id, checked)}
              />
            ))}
          </div>
        </details>
      ) : null}

      {completedItems.length ? (
        <details className="mt-3 rounded-md bg-ayati-paper p-3 text-sm">
          <summary className="focus-ring cursor-pointer font-medium text-ayati-ink">Show completed</summary>
          <div className="mt-3 grid gap-2">
            {completedItems.map((item) => (
              <TaskCard
                checked={item.done}
                dueDate={item.dueDate}
                key={item.id}
                label={item.label}
                onChange={(checked) => onToggle(item.id, checked)}
              />
            ))}
          </div>
        </details>
      ) : null}
    </section>
  );
}
