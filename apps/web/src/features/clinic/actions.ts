"use server";

import { createOrganization, updateOrganization } from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { database } from "@/server/database";
import { requireSession, requireWorkspace } from "@/server/session";
import { refused, text, type FormState } from "../form-state";

export async function createClinic(_: FormState, form: FormData): Promise<FormState> {
  const { identity, account } = await requireSession();
  const values = { name: text(form, "name"), address: text(form, "address"), branchName: text(form, "branchName"), timezone: text(form, "timezone") };
  const result = await createOrganization(database(), identity, account.locale, values);
  if (!result.ok) return refused(result.error, values);
  redirect(`/${result.data.slug}`);
}

export async function saveClinic(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { name: text(form, "name"), version: text(form, "version") };
  const result = await updateOrganization(database(), session.identity, workspace.id, values);
  if (!result.ok) return refused(result.error, values);
  revalidatePath(`/${slug}`, "layout");
  return { status: "done" };
}
