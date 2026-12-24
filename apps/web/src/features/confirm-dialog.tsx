"use client";

import { Button, Dialog, PanelClose } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { useState } from "react";
import type { FormState } from "./form-state";
import { FormError, SubmitButton, useFormAction } from "./form";

interface ConfirmProps {
  label: string;
  /** Whom or what it concerns, for people who hear the button without seeing its row. */
  subject: string;
  title: string;
  body: string;
  submit: string;
  action: () => Promise<FormState>;
  onDone: () => void;
}

/** Asks before something that takes away access or cannot be undone. */
export function ConfirmDialog({ label, subject, title, body, submit, action, onDone }: ConfirmProps) {
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen} trigger={<Button variant="quiet" aria-label={`${label} ${subject}`}>{label}</Button>} title={title} description={body} closeLabel={c("close")}>
      <ConfirmForm
        submit={submit}
        action={action}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </Dialog>
  );
}

function ConfirmForm({ submit, action, onDone }: Pick<ConfirmProps, "submit" | "action" | "onDone">) {
  const c = useTranslations("common");
  const [state, run] = useFormAction(action, onDone);
  return (
    <form action={run} className="grid gap-5">
      <FormError state={state} />
      <div className="flex flex-wrap justify-end gap-3">
        <PanelClose asChild><Button variant="secondary">{c("back")}</Button></PanelClose>
        <SubmitButton variant="destructive">{submit}</SubmitButton>
      </div>
    </form>
  );
}
