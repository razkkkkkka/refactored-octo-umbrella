import type { Messages } from "next-intl";

export type ErrorKey = keyof Messages["errors"];

/** What a form action returns. `values` refills the form, so a mistake never costs what was typed. Passwords are not sent back. */
export interface FormState {
  status: "idle" | "error" | "done";
  error?: ErrorKey;
  fields?: Partial<Record<string, ErrorKey>>;
  values?: Record<string, string>;
}

export const idle: FormState = { status: "idle" };
export const failed = (error: ErrorKey, values?: Record<string, string>): FormState => ({ status: "error", error, ...(values && { values }) });
