"use server";

import { acceptInvitation } from "@clinic-os/domain";
import { redirect } from "next/navigation";
import { database } from "@/server/database";
import { forgetInvitation, keepInvitation, keptInvitation } from "@/server/invitation";
import { requireSession } from "@/server/session";
import { auth } from "@/server/supabase";
import { refused, text, type FormState } from "../form-state";

const doors = { signIn: "/sign-in", signUp: "/sign-up", secondFactor: "/two-factor" } as const;

/** Runs on a button press, so an opened link alone changes nothing. The invitation comes back after signing in. */
export async function continueTo(door: keyof typeof doors, form: FormData) {
  await keep(form);
  redirect(Object.hasOwn(doors, door) ? doors[door] : "/");
}

export async function switchAccount(form: FormData) {
  await keep(form);
  await (await auth()).signOut({ scope: "local" });
  redirect("/sign-in");
}

export async function join(_: FormState, form: FormData): Promise<FormState> {
  const token = await keep(form);
  const { identity } = await requireSession();
  const result = await acceptInvitation(database(), identity, token);
  await forgetInvitation();
  if (!result.ok) return refused(result.error, {});
  redirect(`/${result.data.slug}`);
}

export async function dismiss() {
  await forgetInvitation();
  redirect("/");
}

/** The form carries the link's secret when the page was opened from the email. Otherwise it was kept earlier. */
async function keep(form: FormData): Promise<string> {
  const token = text(form, "token") || ((await keptInvitation()) ?? "");
  if (/^[\w-]{1,128}$/.test(token)) await keepInvitation(token);
  return token;
}
