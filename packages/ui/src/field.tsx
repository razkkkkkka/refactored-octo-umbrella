"use client";

import { Check, ChevronDown, Eye, EyeOff } from "lucide-react";
import { Checkbox as CheckboxPrimitive, Switch as SwitchPrimitive } from "radix-ui";
import { createContext, use, useId, useState, type ComponentProps, type ReactNode } from "react";
import { cn } from "./cn";

const FieldContext = createContext<{ id: string; describedBy: string | undefined; invalid: boolean } | null>(null);

/** Links a label, hint and error to the control inside it. An error takes the hint's place, as it says what to do. */
export function Field({ label, hint, error, children }: { label: ReactNode; hint?: ReactNode; error?: ReactNode; children: ReactNode }) {
  const id = useId();
  const describedBy = error ? `${id}-error` : hint ? `${id}-hint` : undefined;
  return (
    <FieldContext value={{ id, describedBy, invalid: Boolean(error) }}>
      <div className="grid gap-1.5">
        <label htmlFor={id} className="text-table font-semibold">
          {label}
        </label>
        {children}
        {error ? (
          <p id={`${id}-error`} className="text-caption font-medium text-critical">
            {error}
          </p>
        ) : hint ? (
          <p id={`${id}-hint`} className="text-caption text-ink-3">
            {hint}
          </p>
        ) : null}
      </div>
    </FieldContext>
  );
}

function useControl() {
  const field = use(FieldContext);
  return field ? { id: field.id, "aria-describedby": field.describedBy, "aria-invalid": field.invalid || undefined } : {};
}

const control =
  "w-full min-h-11 md:min-h-10 rounded-control border border-control bg-surface px-3 text-input md:text-body text-ink placeholder:text-ink-3 aria-invalid:border-critical disabled:bg-sunken disabled:text-ink-3";

export function Input({ className, ...props }: ComponentProps<"input">) {
  return <input {...useControl()} className={cn(control, className)} {...props} />;
}

export function Textarea({ className, ...props }: ComponentProps<"textarea">) {
  return <textarea rows={3} {...useControl()} className={cn(control, "py-2", className)} {...props} />;
}

export function PasswordInput({ showLabel, hideLabel, className, ...props }: Omit<ComponentProps<"input">, "type"> & { showLabel: string; hideLabel: string }) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="relative">
      <Input type={visible ? "text" : "password"} className={cn("pr-12", className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        aria-label={visible ? hideLabel : showLabel}
        className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-control text-ink-2 hover:text-ink"
      >
        {visible ? <EyeOff aria-hidden className="size-4" /> : <Eye aria-hidden className="size-4" />}
      </button>
    </div>
  );
}

export function Select({ className, children, ...props }: ComponentProps<"select">) {
  return (
    <div className="relative">
      <select {...useControl()} className={cn(control, "appearance-none pr-10", className)} {...props}>
        {children}
      </select>
      <ChevronDown aria-hidden className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-2" />
    </div>
  );
}

export function Checkbox({ label, hint, className, ...props }: ComponentProps<typeof CheckboxPrimitive.Root> & { label: ReactNode; hint?: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center gap-3 md:min-h-8">
      <CheckboxPrimitive.Root
        id={id}
        aria-describedby={hint ? `${id}-hint` : undefined}
        className={cn("grid size-5 shrink-0 place-items-center rounded-[4px] border border-control bg-surface data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary disabled:opacity-55", className)}
        {...props}
      >
        <CheckboxPrimitive.Indicator>
          <Check aria-hidden className="size-4" strokeWidth={3} />
        </CheckboxPrimitive.Indicator>
      </CheckboxPrimitive.Root>
      <div className="grid min-w-0">
        <label htmlFor={id}>{label}</label>
        {hint ? <p id={`${id}-hint`} className="text-caption text-ink-3">{hint}</p> : null}
      </div>
    </div>
  );
}

export function Switch({ label, className, ...props }: ComponentProps<typeof SwitchPrimitive.Root> & { label: ReactNode }) {
  const id = useId();
  return (
    <div className="flex min-h-11 items-center justify-between gap-4 md:min-h-8">
      <label htmlFor={id}>{label}</label>
      <SwitchPrimitive.Root
        id={id}
        className={cn("h-6 w-11 shrink-0 rounded-full border border-control bg-sunken p-0.5 transition-colors data-[state=checked]:border-primary data-[state=checked]:bg-primary disabled:opacity-55", className)}
        {...props}
      >
        <SwitchPrimitive.Thumb className="block size-[18px] rounded-full bg-control transition-transform data-[state=checked]:translate-x-5 data-[state=checked]:bg-on-primary" />
      </SwitchPrimitive.Root>
    </div>
  );
}
