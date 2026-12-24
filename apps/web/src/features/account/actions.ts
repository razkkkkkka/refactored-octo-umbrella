"use server";

import { parse, updateProfile } from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { localeCookie } from "@/i18n/request";
import { database } from "@/server/database";
import { requireSession } from "@/server/session";
import { auth } from "@/server/supabase";
import { authErrorKey, codeInput } from "../auth/rules";
import { failed, type ErrorKey, type FormState } from "../form-state";

export async function saveProfile(_: FormState, form: FormData): Promise<FormState> {
  const { identity } = await requireSession();
  const values = { fullName: String(form.get("fullName") ?? ""), locale: String(form.get("locale") ?? "") };
  const result = await updateProfile(database(), identity, values);
  if (!result.ok) return { status: "error", error: "check_fields", fields: (result.error.fields ?? {}) as Record<string, ErrorKey>, values };
  const { locale } = result.data;
  // Emails from Auth are written in the language stored here.
  await (await auth()).updateUser({ data: { locale } });
  (await cookies()).set(localeCookie, locale, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
  revalidatePath("/", "layout");
  return { status: "done" };
}

export async function sendPasswordLink(): Promise<FormState> {
  const { email } = await requireSession();
  const { error } = await (await auth()).resetPasswordForEmail(email);
  return error ? failed(authErrorKey(error)) : { status: "done" };
}

export type EnrolState = FormState & { factor?: { id: string; qr: string; secret: string } };

/** One form with two steps: ask for a QR code, then prove the app works by entering a code from it. */
export async function enrolSecondFactor(previous: EnrolState, form: FormData): Promise<EnrolState> {
  const { account } = await requireSession();
  if (account.hasSecondFactor) return { status: "done" };
  const client = await auth();
  const factorId = form.get("factorId");

  if (typeof factorId !== "string") {
    const { data } = await client.mfa.listFactors();
    // Left over from an attempt that was not finished.
    for (const old of data?.all.filter((f) => f.status === "unverified") ?? []) await client.mfa.unenroll({ factorId: old.id });
    const enrolled = await client.mfa.enroll({ factorType: "totp", issuer: "Beauty Clinic OS" });
    if (enrolled.error) return failed(authErrorKey(enrolled.error));
    const { id, totp } = enrolled.data;
    return { status: "idle", factor: { id, qr: totp.qr_code, secret: totp.secret } };
  }

  const keep = previous.factor ? { factor: previous.factor } : {};
  const input = parse(codeInput, { code: form.get("code") });
  if (!input.ok) return { status: "error", error: "check_fields", fields: { code: "code_invalid" }, ...keep };
  const { error } = await client.mfa.challengeAndVerify({ factorId, code: input.data.code });
  if (error) return { ...failed(authErrorKey(error)), ...keep };
  revalidatePath("/account");
  return { status: "done" };
}

export async function removeSecondFactor(): Promise<FormState> {
  await requireSession();
  const client = await auth();
  const { data } = await client.mfa.listFactors();
  for (const factor of data?.totp ?? []) {
    const { error } = await client.mfa.unenroll({ factorId: factor.id });
    if (error) return failed(authErrorKey(error));
  }
  await client.refreshSession();
  revalidatePath("/account");
  return { status: "done" };
}
