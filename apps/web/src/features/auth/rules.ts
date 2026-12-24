import { z } from "zod";
import type { ErrorKey } from "../form-state";

const required = (message: ErrorKey) => message;
export const email = z.string().trim().toLowerCase().min(1, required("required")).pipe(z.email(required("email_invalid")).max(254, required("too_long")));
/** The upper limit is bcrypt's: longer passwords would be cut off without warning. */
export const newPassword = z.string().min(10, required("password_short")).refine((p) => new TextEncoder().encode(p).length <= 72, required("too_long"));
export const code = z.string().transform((s) => s.replace(/\s/g, "")).pipe(z.string().regex(/^\d{6}$/, required("code_invalid")));

export const signInInput = z.object({ email, password: z.string().min(1, required("required")) });
export const signUpInput = z.object({ fullName: z.string().trim().min(1, required("required")).max(120, required("too_long")), email, password: newPassword });
export const emailInput = z.object({ email });
export const passwordInput = z.object({ password: newPassword });
export const codeInput = z.object({ code });
export const linkInput = z.object({ token_hash: z.string().regex(/^[\w-]{16,128}$/), type: z.enum(["signup", "recovery"]) });

const authErrors: Record<string, ErrorKey> = {
  invalid_credentials: "wrong_credentials",
  email_not_confirmed: "email_not_confirmed",
  over_request_rate_limit: "rate_limited",
  over_email_send_rate_limit: "rate_limited",
  weak_password: "password_weak",
  same_password: "password_same",
  otp_expired: "link_not_valid",
  mfa_verification_failed: "code_wrong",
  mfa_challenge_expired: "code_wrong",
};

/**
 * Failures that Auth gives only for a registered address. Showing them to a visitor would reveal who has an account,
 * so forms that send email answer as usual. The wording there allows for no new email having been sent.
 */
export function revealsAccount(error: { code?: string | undefined }): boolean {
  const hidden = ["user_already_exists", "email_exists", "over_email_send_rate_limit"].includes(error.code ?? "");
  // The project-wide email limit has the same code, and someone has to notice when that is reached.
  if (error.code === "over_email_send_rate_limit") console.warn("auth: an email was not sent because of a sending limit");
  return hidden;
}

/** Our wording for an Auth failure. Unknown failures say so without repeating internal detail. */
export const authErrorKey = (error: { code?: string | undefined }): ErrorKey => authErrors[error.code ?? ""] ?? "unexpected";
