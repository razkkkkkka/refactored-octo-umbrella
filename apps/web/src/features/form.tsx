"use client";

import { Alert, Button, type ButtonProps } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { useFormStatus } from "react-dom";
import type { FormState } from "./form-state";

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
