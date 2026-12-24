import "server-only";
import { createTransport } from "nodemailer";
import { env } from "./env";

export interface Email {
  to: string;
  subject: string;
  text: string;
  html: string;
}

/** Sends one of our own emails. False if the mail server did not take it; the person can then try again. */
export async function sendEmail(email: Email): Promise<boolean> {
  try {
    await createTransport(env().SMTP_URL).sendMail({ from: env().EMAIL_FROM, ...email, signal: AbortSignal.timeout(10_000) });
    return true;
  } catch (error) {
    // The server's answer can repeat the address, so only the kind of failure is logged.
    console.error("email: not sent", error instanceof Error && "code" in error ? error.code : "unknown");
    return false;
  }
}
