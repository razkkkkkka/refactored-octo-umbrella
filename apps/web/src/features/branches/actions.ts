"use server";

import { archiveBranch, createBranch, restoreBranch, updateBranch, type AppError } from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";
import { refused, text, type FormState } from "../form-state";

const details = (form: FormData) => ({
  name: text(form, "name"), code: text(form, "code"), timezone: text(form, "timezone"), phone: text(form, "phone"), address: text(form, "address"),
});

function finish(slug: string, result: { ok: true } | { ok: false; error: AppError }, values: Record<string, string>): FormState {
  if (!result.ok) return refused(result.error, values);
  // The clinic's home lists its branches too.
  revalidatePath(`/${slug}`, "layout");
  return { status: "done" };
}

export async function addBranch(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = details(form);
  return finish(slug, await createBranch(database(), session.identity, workspace.id, values), values);
}

export async function saveBranch(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { ...details(form), version: text(form, "version") };
  return finish(slug, await updateBranch(database(), session.identity, workspace.id, id, values), values);
}

export async function archive(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { version: text(form, "version") };
  return finish(slug, await archiveBranch(database(), session.identity, workspace.id, id, values), values);
}

export async function restore(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { version: text(form, "version") };
  return finish(slug, await restoreBranch(database(), session.identity, workspace.id, id, values), values);
}
