"use client";

import { Alert, Button, type ButtonProps, type Tone } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { unstable_rethrow } from "next/navigation";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { useFormStatus } from "react-dom";
import { failed, idle, type FormState } from "./form-state";

/** Must be inside the form it submits. */
export function SubmitButton(props: ButtonProps) {
  return <Button type="submit" pending={useFormStatus().pending} {...props} />;
}

export function FormError({ state }: { state: FormState }) {
  const t = useTranslations("errors");
  return state.error ? <Alert tone="critical">{t(state.error)}</Alert> : null;
}

/** The message for one field, or undefined. */
export function useFieldError(state: FormState) {
  const t = useTranslations("errors");
  return (name: string) => {
    const key = state.fields?.[name];
    return key ? t(key) : undefined;
  };
}

/** Runs a form action. When the server cannot be reached, the form stays with everything typed in it. */
export function useFormAction(action: (state: FormState, form: FormData) => Promise<FormState>, onDone: (form: FormData, result: FormState) => void) {
  return useActionState(async (state: FormState, form: FormData): Promise<FormState> => {
    try {
      const next = await action(state, form);
      if (next.status === "done") startTransition(() => onDone(form, next));
      return next;
    } catch (error) {
      unstable_rethrow(error); // Redirects and "not found" travel as errors.
      return failed("unexpected", Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string")));
    }
  }, idle);
}

/** What the last action on this page did, and a way to say it. */
export function useNotice() {
  const [notice, setNotice] = useState({ count: 0, text: "", tone: "good" as Tone });
  const announce = (text: string, tone: Tone = "good") => setNotice((n) => ({ count: n.count + 1, text, tone }));
  return [notice.text ? <Notice key={notice.count} tone={notice.tone}>{notice.text}</Notice> : null, announce] as const;
}

/** Takes the focus, because the button that led here may have left the page with its row. */
function Notice({ tone, children }: { tone: Tone; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1}>
      <Alert tone={tone}>{children}</Alert>
    </div>
  );
}
