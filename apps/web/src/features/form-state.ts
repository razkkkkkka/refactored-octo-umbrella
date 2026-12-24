import type { AppError } from "@clinic-os/domain";
import type { Messages } from "next-intl";

export type ErrorKey = keyof Messages["errors"];

/** What a form action returns. `values` refills the form, so a mistake never costs what was typed. Passwords are not sent back. */
export interface FormState {
  status: "idle" | "error" | "done";
  error?: ErrorKey;
  /** Saved, but something about it needs attention. */
  warning?: ErrorKey;
  fields?: Partial<Record<string, ErrorKey>>;
  values?: Record<string, string>;
}

export const idle: FormState = { status: "idle" };
export const failed = (error: ErrorKey, values?: Record<string, string>): FormState => ({ status: "error", error, ...(values && { values }) });
/** A refusal by a domain service. Its reasons are message keys. */
export const refused = (error: AppError, values: Record<string, string>): FormState => ({
  status: "error",
  error: error.reason as ErrorKey,
  fields: (error.fields ?? {}) as Record<string, ErrorKey>,
  values,
});

export const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};
