"use client";

import { X } from "lucide-react";
import { Dialog as DialogPrimitive, DropdownMenu, Tabs as TabsPrimitive } from "radix-ui";
import type { ComponentProps, ReactNode } from "react";
import { buttonStyles } from "./button";
import { cn } from "./cn";

interface PanelProps {
  trigger: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  closeLabel: string;
  children: ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function Panel({ trigger, title, description, closeLabel, children, className, ...state }: PanelProps & { className: string }) {
  return (
    <DialogPrimitive.Root {...state}>
      <DialogPrimitive.Trigger asChild>{trigger}</DialogPrimitive.Trigger>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-[rgb(43_36_32/0.4)]" />
        <DialogPrimitive.Content
          className={cn("fixed z-50 grid content-start gap-5 overflow-y-auto bg-surface p-6 shadow-float", className)}
          {...(description ? {} : { "aria-describedby": undefined })}
        >
          <div className="flex items-start justify-between gap-4">
            <div className="grid gap-1">
              <DialogPrimitive.Title className="font-display text-section">{title}</DialogPrimitive.Title>
              {description ? <DialogPrimitive.Description className="text-ink-2">{description}</DialogPrimitive.Description> : null}
            </div>
            <DialogPrimitive.Close aria-label={closeLabel} className={cn(buttonStyles({ variant: "quiet", size: "icon" }), "-mt-2 -mr-2")}>
              <X aria-hidden />
            </DialogPrimitive.Close>
          </div>
          {children}
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

/** For one short decision. */
export const Dialog = (props: PanelProps) => (
  <Panel {...props} className="inset-x-4 top-1/2 mx-auto max-h-[calc(100dvh-2rem)] max-w-lg -translate-y-1/2 rounded-dialog" />
);
/** For a record's details, keeping the list behind it in place. */
export const Sheet = (props: PanelProps) => <Panel {...props} className="inset-y-0 right-0 w-full max-w-md border-l border-line" />;
export const PanelClose = DialogPrimitive.Close;

export function Menu({ trigger, children, align = "end" }: { trigger: ReactNode; children: ReactNode; align?: "start" | "end" }) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger asChild>{trigger}</DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align={align} sideOffset={6} className="z-50 min-w-52 rounded-card border border-line bg-surface p-1.5 shadow-float">
          {children}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

export function MenuItem({ className, destructive, ...props }: ComponentProps<typeof DropdownMenu.Item> & { destructive?: boolean }) {
  return (
    <DropdownMenu.Item
      className={cn("flex min-h-10 items-center gap-2 rounded-control px-3 outline-none data-[disabled]:opacity-55 data-[highlighted]:bg-sunken [&_svg]:size-4", destructive && "text-critical", className)}
      {...props}
    />
  );
}

export const Tabs = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.Root>) => <TabsPrimitive.Root className={cn("grid gap-5", className)} {...props} />;
export const TabsList = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.List>) => (
  <TabsPrimitive.List className={cn("flex gap-6 overflow-x-auto border-b border-line", className)} {...props} />
);
export const TabsTrigger = ({ className, ...props }: ComponentProps<typeof TabsPrimitive.Trigger>) => (
  <TabsPrimitive.Trigger
    className={cn("-mb-px min-h-11 border-b-2 border-transparent px-0.5 whitespace-nowrap text-ink-2 hover:text-ink data-[state=active]:border-accent data-[state=active]:font-semibold data-[state=active]:text-ink focus-visible:-outline-offset-2", className)}
    {...props}
  />
);
export const TabsContent = TabsPrimitive.Content;
