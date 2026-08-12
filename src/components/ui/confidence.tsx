import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from "react";
import { ArrowRight, CheckCircle2, Circle, Clock3, type LucideIcon } from "lucide-react";
import { clsx } from "clsx";

type Tone = "blue" | "green" | "amber" | "red" | "gray" | "teal";

function toneClass(tone: Tone) {
  if (tone === "green") return "border-emerald-100 bg-emerald-50 text-emerald-800";
  if (tone === "amber") return "border-amber-100 bg-amber-50 text-amber-800";
  if (tone === "red") return "border-red-100 bg-red-50 text-red-800";
  if (tone === "teal") return "border-ayati-line bg-ayati-mint text-ayati-teal";
  if (tone === "blue") return "border-blue-100 bg-blue-50 text-blue-800";
  return "border-ayati-line bg-ayati-paper text-ayati-muted";
}

export function StatusBadge({ icon: Icon, label, tone = "gray" }: { icon?: LucideIcon; label: string; tone?: Tone }) {
  return (
    <span className={clsx("inline-flex w-fit items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium", toneClass(tone))}>
      {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
      {label}
    </span>
  );
}

export function ConfidenceBadge({ label, value }: { label: string; value: string }) {
  return (
    <span className="inline-flex w-fit items-center gap-2 rounded-full bg-ayati-paper px-3 py-1.5 text-xs font-medium text-ayati-ink">
      <span className="text-ayati-muted">{label}</span>
      <span>{value}</span>
    </span>
  );
}

export function PrimaryAction({ children, className, ...props }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      {...props}
      className={clsx(
        "focus-ring inline-flex min-h-11 items-center justify-center gap-2 rounded-full bg-ayati-teal px-6 py-3 text-sm font-medium text-white transition hover:bg-[#0B5552] disabled:cursor-not-allowed disabled:opacity-70",
        className
      )}
    >
      {children}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </button>
  );
}

export function PrimaryCard({
  action,
  body,
  className,
  href,
  icon: Icon,
  title
}: {
  action: string;
  body: string;
  className?: string;
  href: string;
  icon?: LucideIcon;
  title: string;
}) {
  return (
    <a
      href={href}
      className={clsx(
        "focus-ring group flex min-h-[10rem] flex-col justify-between rounded-md bg-white p-4 shadow-sm ring-1 ring-ayati-line transition hover:ring-ayati-teal sm:min-h-[11rem] sm:p-5",
        className
      )}
    >
      <div>
        {Icon ? (
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-ayati-mint text-ayati-teal">
            <Icon className="h-5 w-5" aria-hidden="true" />
          </span>
        ) : null}
        <h2 className="mt-3 text-xl font-medium leading-tight text-ayati-ink sm:mt-4 sm:text-2xl">{title}</h2>
        <p className="mt-2 text-sm font-medium leading-6 text-ayati-muted">{body}</p>
      </div>
      <span className="mt-5 inline-flex min-h-11 items-center gap-2 text-sm font-medium text-ayati-teal">
        {action}
        <ArrowRight className="h-4 w-4 transition group-hover:translate-x-0.5" aria-hidden="true" />
      </span>
    </a>
  );
}

export function JourneyCard({
  action,
  children,
  eyebrow,
  title
}: {
  action?: ReactNode;
  children?: ReactNode;
  eyebrow?: string;
  title: string;
}) {
  return (
    <section className="rounded-md bg-white p-5 shadow-sm ring-1 ring-ayati-line">
      {eyebrow ? <p className="text-sm font-medium uppercase tracking-normal text-ayati-teal">{eyebrow}</p> : null}
      <div className="mt-2 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="text-3xl font-medium leading-tight text-ayati-ink sm:text-4xl">{title}</h1>
          {children ? <div className="mt-3 text-sm font-medium leading-6 text-ayati-muted">{children}</div> : null}
        </div>
        {action ? <div className="shrink-0">{action}</div> : null}
      </div>
    </section>
  );
}

export function CapsuleInput({
  label,
  textarea,
  ...props
}: ({ label: string; textarea?: false } & InputHTMLAttributes<HTMLInputElement>) | ({ label: string; textarea: true } & TextareaHTMLAttributes<HTMLTextAreaElement>)) {
  if (textarea) {
    const { className, ...textareaProps } = props as TextareaHTMLAttributes<HTMLTextAreaElement>;

    return (
      <label className="grid gap-2 text-sm font-medium text-ayati-ink">
        {label}
        <textarea
          {...textareaProps}
          className={clsx(
            "focus-ring min-h-11 resize-y rounded-md border-0 bg-white px-4 py-3 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line placeholder:text-ayati-muted",
            className
          )}
        />
      </label>
    );
  }

  const { className, ...inputProps } = props as InputHTMLAttributes<HTMLInputElement>;

  return (
    <label className="grid gap-2 text-sm font-medium text-ayati-ink">
      {label}
      <input
        {...inputProps}
        className={clsx(
          "focus-ring min-h-11 rounded-full border-0 bg-white px-4 py-3 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line placeholder:text-ayati-muted",
          className
        )}
      />
    </label>
  );
}

export function RoundedDropdown({
  label,
  options,
  ...props
}: { label: string; options: Array<{ label: string; value: string } | string> } & SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <label className="grid gap-2 text-sm font-medium text-ayati-ink">
      {label}
      <select
        {...props}
        className={clsx(
          "focus-ring min-h-11 rounded-full border-0 bg-white px-4 py-3 text-sm text-ayati-ink shadow-sm ring-1 ring-ayati-line",
          props.className
        )}
      >
        {options.map((option) => {
          const value = typeof option === "string" ? option : option.value;
          const optionLabel = typeof option === "string" ? option : option.label;

          return (
            <option key={value} value={value}>
              {optionLabel}
            </option>
          );
        })}
      </select>
    </label>
  );
}

export function TimelineCard({
  current,
  currentLabel = "Current",
  detail,
  done,
  markCurrentStep = true,
  time,
  title
}: {
  current?: boolean;
  currentLabel?: string;
  detail?: string;
  done?: boolean;
  markCurrentStep?: boolean;
  time?: string;
  title: string;
}) {
  const Icon = done ? CheckCircle2 : current ? Clock3 : Circle;

  return (
    <li>
      <details
        aria-current={current && markCurrentStep ? "step" : undefined}
        className={clsx("rounded-md bg-white px-4 py-3 shadow-sm ring-1", current ? "ring-blue-200" : "ring-ayati-line")}
      >
        <summary className="focus-ring flex min-h-11 cursor-pointer list-none items-center gap-3 rounded-md">
          <span
            className={clsx(
              "flex h-7 w-7 shrink-0 items-center justify-center rounded-full",
              done && "bg-ayati-mint text-ayati-teal",
              current && "bg-blue-50 text-blue-700",
              !done && !current && "bg-ayati-paper text-ayati-muted"
            )}
          >
            <Icon className="h-4 w-4" aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium text-ayati-ink">{title}</span>
            {time ? (
              <span className="mt-0.5 block text-xs font-medium text-ayati-muted">
                <bdi dir="ltr">{time}</bdi>
              </span>
            ) : null}
          </span>
          {current ? <StatusBadge label={currentLabel} tone="blue" /> : null}
        </summary>
        {detail ? <p className="ms-10 mt-2 text-sm font-medium leading-6 text-ayati-muted">{detail}</p> : null}
      </details>
    </li>
  );
}

export function ProgressTimeline({
  ariaLabel,
  items,
  title
}: {
  ariaLabel?: string;
  items: Array<{ current?: boolean; detail?: string; done?: boolean; id: string; time?: string; title: string }>;
  title: string;
}) {
  return (
    <section aria-labelledby="progress-timeline-heading" className="rounded-md bg-ayati-warm p-1">
      <h2 id="progress-timeline-heading" className="sr-only">
        {title}
      </h2>
      <ol aria-label={ariaLabel ?? title} className="grid gap-2" role="list">
        {items.map((item) => (
          <TimelineCard key={item.id} {...item} />
        ))}
      </ol>
    </section>
  );
}

export function DependentCard({
  active,
  label,
  meta,
  onClick,
  title
}: {
  active?: boolean;
  label?: string;
  meta?: string;
  onClick: () => void;
  title: string;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={clsx(
        "focus-ring min-h-[8rem] rounded-md bg-white p-4 text-left shadow-sm ring-1 transition",
        active ? "ring-ayati-teal" : "ring-ayati-line hover:ring-ayati-teal"
      )}
    >
      {label ? <StatusBadge label={label} tone={active ? "teal" : "gray"} /> : null}
      <span className="mt-4 block text-2xl font-medium text-ayati-ink">{title}</span>
      {meta ? <span className="mt-2 block text-sm font-medium text-ayati-muted">{meta}</span> : null}
    </button>
  );
}

export function TaskCard({
  checked,
  dueDate,
  label,
  onChange
}: {
  checked: boolean;
  dueDate?: string;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="focus-within:ring-ayati-teal flex min-h-11 items-start gap-3 rounded-md bg-white px-4 py-3 text-sm shadow-sm ring-1 ring-ayati-line">
      <input
        type="checkbox"
        checked={checked}
        onChange={(event) => onChange(event.target.checked)}
        className="mt-1 h-4 w-4 rounded border-ayati-line text-ayati-teal"
      />
      <span>
        <span className={clsx("block font-medium", checked ? "text-ayati-muted line-through" : "text-ayati-ink")}>{label}</span>
        {dueDate ? <span className="mt-1 block text-xs font-medium text-ayati-muted">{dueDate}</span> : null}
      </span>
    </label>
  );
}

export function UpdateCard({ body, sender, time }: { body: string; sender: string; time?: string }) {
  return (
    <article className="rounded-md bg-white px-4 py-3 shadow-sm ring-1 ring-ayati-line">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm font-medium text-ayati-ink">{sender}</p>
        {time ? <p className="text-xs font-medium text-ayati-muted">{time}</p> : null}
      </div>
      <p className="mt-2 text-sm font-medium leading-6 text-ayati-muted">{body}</p>
    </article>
  );
}
