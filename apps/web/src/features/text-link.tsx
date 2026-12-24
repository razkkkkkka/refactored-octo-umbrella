import { cn } from "@clinic-os/ui";
import Link from "next/link";
import type { ComponentProps } from "react";

export const TextLink = ({ className, ...props }: ComponentProps<typeof Link>) => (
  <Link className={cn("font-semibold text-accent-text underline underline-offset-4 hover:text-ink", className)} {...props} />
);
