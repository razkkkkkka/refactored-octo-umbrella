"use server";

import { createOrganization, updateOrganization } from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { database } from "@/server/database";
import { requireSession, requireWorkspace } from "@/server/session";
import { failed, type ErrorKey, type FormState } from "../form-state";

const text = (form: FormData, name: string) => {
  const value = form.get(name);
  return typeof value === "string" ? value : "";
};

export async function createClinic(_: FormState, form: FormData): Promise<FormState> {
  const { identity, account } = await requireSession();
  const values = { name: text(form, "name"), address: text(form, "address"), branchName: text(form, "branchName"), timezone: text(form, "timezone") };
  const result = await createOrganization(database(), identity, account.locale, values);
  if (!result.ok) return { status: "error", error: result.error.reason as ErrorKey, fields: (result.error.fields ?? {}) as Record<string, ErrorKey>, values };
  redirect(`/${result.data.slug}`);
}

export async function saveClinic(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { name: text(form, "name"), version: text(form, "version") };
  const result = await updateOrganization(database(), session.identity, workspace.id, values);
  if (!result.ok) return { ...failed(result.error.reason as ErrorKey, values), fields: (result.error.fields ?? {}) as Record<string, ErrorKey> };
  revalidatePath(`/${slug}`, "layout");
  return { status: "done" };
}
