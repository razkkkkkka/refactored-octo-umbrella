import { CircleAlert, CircleCheck, Info, TriangleAlert } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "good" | "warning" | "critical" | "info";
const tones: Record<Tone, string> = {
  good: "bg-good-soft text-good",
  warning: "bg-warning-soft text-warning",
  critical: "bg-critical-soft text-critical",
  info: "bg-info-soft text-info",
};
const icons = { good: CircleCheck, warning: TriangleAlert, critical: CircleAlert, info: Info };

export function PageHeader({ title, description, actions }: { title: ReactNode; description?: ReactNode; actions?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="grid gap-1">
        <h1 className="font-display text-title">{title}</h1>
        {description ? <p className="max-w-prose text-ink-2">{description}</p> : null}
      </div>
      {actions}
    </header>
  );
}

export const Card = ({ className, ...props }: ComponentProps<"section">) => (
  <section className={cn("rounded-card border border-line bg-surface p-5 md:p-6", className)} {...props} />
);
export const CardTitle = ({ className, ...props }: ComponentProps<"h2">) => <h2 className={cn("font-display text-section", className)} {...props} />;

/** The word carries the meaning; colour only supports it. */
export const StatusPill = ({ tone, children }: { tone: Tone; children: ReactNode }) => (
  <span className={cn("inline-flex rounded-full px-2.5 py-0.5 text-caption font-semibold whitespace-nowrap", tones[tone])}>{children}</span>
);

export function Alert({ tone, children, className }: { tone: Tone; children: ReactNode; className?: string }) {
  const Icon = icons[tone];
  return (
    <div role={tone === "critical" ? "alert" : "status"} className={cn("flex gap-3 rounded-control px-4 py-3", tones[tone], className)}>
      <Icon aria-hidden className="mt-0.5 size-[18px] shrink-0" />
      <div className="min-w-0">{children}</div>
    </div>
  );
}

/** Decorative: the name is always beside it or in the control's label. The initials are drawn by CSS, so they are never read out. */
export function Avatar({ name }: { name: string }) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const initials = [words[0], words.length > 1 ? words.at(-1) : undefined].map((w) => (w ? Array.from(w)[0] : "")).join("");
  return (
    <span
      aria-hidden
      data-initials={initials}
      className="grid size-9 shrink-0 place-items-center rounded-full bg-accent-soft text-caption font-semibold text-accent-text uppercase before:content-[attr(data-initials)]"
    />
  );
}

export const Table = ({ className, label, ...props }: ComponentProps<"table"> & { label: string }) => (
  <div role="region" aria-label={label} tabIndex={0} className="overflow-x-auto">
    <table className={cn("w-full border-collapse text-table", className)} {...props} />
  </div>
);
export const Th = ({ className, numeric, ...props }: ComponentProps<"th"> & { numeric?: boolean }) => (
  <th scope="col" className={cn("px-3 py-2.5 text-caption font-medium whitespace-nowrap text-ink-3", numeric ? "text-right" : "text-left", className)} {...props} />
);
export const Td = ({ className, numeric, ...props }: ComponentProps<"td"> & { numeric?: boolean }) => (
  <td className={cn("border-t border-line px-3 py-3.5", numeric && "text-right tabular-nums", className)} {...props} />
);

export function EmptyState({ title, children, action }: { title: ReactNode; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="grid justify-items-center gap-3 px-6 py-12 text-center">
      <h2 className="font-display text-section">{title}</h2>
      <p className="max-w-[46ch] text-ink-2">{children}</p>
      {action}
    </div>
  );
}

export const Skeleton = ({ className }: { className?: string }) => (
  <div aria-hidden className={cn("h-4 animate-pulse rounded-control bg-line", className)} />
);
