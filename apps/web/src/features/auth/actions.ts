"use server";

import { getLocale } from "next-intl/server";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { isInvited, locales, parse } from "@clinic-os/domain";
import type { z } from "zod";
import { localeCookie } from "@/i18n/request";
import { database } from "@/server/database";
import { env } from "@/server/env";
import { keptInvitation } from "@/server/invitation";
import { getSession, mayResetPassword, needsSecondFactor, requireSession } from "@/server/session";
import { auth } from "@/server/supabase";
import { failed, type ErrorKey, type FormState } from "../form-state";
import { authErrorKey, codeInput, emailInput, linkInput, passwordInput, revealsAccount, signInInput, signUpInput } from "./rules";

function read<S extends z.ZodType>(schema: S, form: FormData): { data: z.output<S>; values: Record<string, string> } | { state: FormState } {
  const raw = Object.fromEntries([...form].filter((e): e is [string, string] => typeof e[1] === "string"));
  const { password: _password, ...values } = raw;
  const parsed = parse(schema, raw);
  if (parsed.ok) return { data: parsed.data, values };
  return { state: { status: "error", error: "check_fields", fields: (parsed.error.fields ?? {}) as Record<string, ErrorKey>, values } };
}

export async function signIn(_: FormState, form: FormData): Promise<FormState> {
  const input = read(signInInput, form);
  if ("state" in input) return input.state;
  const { error } = await (await auth()).signInWithPassword(input.data);
  if (error) return failed(authErrorKey(error), input.values);
  redirect("/");
}

export async function signUp(_: FormState, form: FormData): Promise<FormState> {
  const input = read(signUpInput, form);
  if ("state" in input) return input.state;
  const { fullName, email, password } = input.data;
  if (env().SIGN_UP === "invitation" && !(await isInvited(database(), (await keptInvitation()) ?? "", email))) return failed("invited_only", input.values);
  const { error } = await (await auth()).signUp({ email, password, options: { data: { full_name: fullName, locale: await getLocale() } } });
  if (error && !revealsAccount(error)) return failed(authErrorKey(error), input.values);
  return { status: "done", values: { email } };
}

export async function resendConfirmation(_: FormState, form: FormData): Promise<FormState> {
  const input = read(emailInput, form);
  if ("state" in input) return input.state;
  const { error } = await (await auth()).resend({ type: "signup", email: input.data.email });
  if (error && !revealsAccount(error)) return failed(authErrorKey(error), input.values);
  return { status: "done", values: input.values };
}

export async function requestPasswordReset(_: FormState, form: FormData): Promise<FormState> {
  const input = read(emailInput, form);
  if ("state" in input) return input.state;
  const { error } = await (await auth()).resetPasswordForEmail(input.data.email);
  if (error && !revealsAccount(error)) return failed(authErrorKey(error), input.values);
  return { status: "done", values: { email: input.data.email } };
}

/** Runs on a button press, not when the link opens: mail scanners open links and would use them up. */
export async function openEmailLink(_: FormState, form: FormData): Promise<FormState> {
  const input = read(linkInput, form);
  if ("state" in input) return failed("link_not_valid");
  const { error } = await (await auth()).verifyOtp(input.data);
  if (error) return failed(authErrorKey(error));
  redirect(input.data.type === "recovery" ? "/reset-password" : "/");
}

export async function setNewPassword(_: FormState, form: FormData): Promise<FormState> {
  const session = await requireSession();
  if (!mayResetPassword(session)) return failed("link_not_valid");
  const input = read(passwordInput, form);
  if ("state" in input) return input.state;
  const client = await auth();
  const { error } = await client.updateUser({ password: input.data.password });
  if (error) return failed(authErrorKey(error));
  // Whoever else was signed in with the old password is signed out too.
  await client.signOut({ scope: "global" });
  redirect("/sign-in?changed=1");
}

export async function verifySecondFactor(_: FormState, form: FormData): Promise<FormState> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!needsSecondFactor(session)) redirect("/");
  const input = read(codeInput, form);
  if ("state" in input) return input.state;
  const client = await auth();
  const factors = await client.mfa.listFactors();
  const factorId = factors.data?.totp[0]?.id;
  if (!factorId) return failed("unexpected");
  const { error } = await client.mfa.challengeAndVerify({ factorId, code: input.data.code });
  if (error) return failed(authErrorKey(error));
  redirect(form.get("next") === "reset" && mayResetPassword(session) ? "/reset-password" : "/");
}

export async function signOut() {
  await (await auth()).signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function setLocale(form: FormData) {
  const locale = locales.find((l) => l === form.get("locale"));
  if (locale) (await cookies()).set(localeCookie, locale, { path: "/", maxAge: 31_536_000, sameSite: "lax" });
}
