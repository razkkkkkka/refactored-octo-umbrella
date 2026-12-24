import { cva, type VariantProps } from "class-variance-authority";
import { LoaderCircle } from "lucide-react";
import type { ComponentProps } from "react";
import { cn } from "./cn";

export const buttonStyles = cva(
  "inline-flex items-center justify-center gap-2 rounded-control border px-4 text-body font-semibold whitespace-nowrap transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-55 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary: "border-transparent bg-primary text-on-primary hover:bg-primary/88",
        secondary: "border-control bg-surface text-ink hover:bg-sunken",
        quiet: "border-transparent text-ink hover:bg-sunken",
        destructive: "border-transparent bg-critical-soft text-critical hover:bg-critical-soft/70",
      },
      size: { regular: "min-h-11 md:min-h-10", icon: "size-11 px-0 md:size-10" },
      full: { true: "w-full" },
    },
    defaultVariants: { variant: "primary", size: "regular" },
  },
);

export interface ButtonProps extends ComponentProps<"button">, VariantProps<typeof buttonStyles> {
  /** Keeps the label, shows progress and blocks a second press. */
  pending?: boolean;
}

export function Button({ variant, size, full, pending, disabled, className, children, type = "button", ...props }: ButtonProps) {
  return (
    <button type={type} disabled={disabled || pending} aria-busy={pending || undefined} className={cn(buttonStyles({ variant, size, full }), className)} {...props}>
      {pending ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
      {children}
    </button>
  );
}
