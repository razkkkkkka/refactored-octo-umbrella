"use server";

import { createRole, deleteRole, updateRole, type Result } from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";
import { refused, text, type FormState } from "../form-state";

function finish(slug: string, result: Result<null>, values: Record<string, string> = {}): FormState {
  if (!result.ok) return refused(result.error, values);
  revalidatePath(`/${slug}`, "layout");
  return { status: "done" };
}

const details = (form: FormData) => ({ name: text(form, "name"), permissions: form.getAll("permission") });

export async function create(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await createRole(database(), session.identity, workspace.id, details(form)), { name: text(form, "name") });
}

export async function save(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await updateRole(database(), session.identity, workspace.id, id, { ...details(form), version: text(form, "version") }), { name: text(form, "name") });
}

export async function remove(slug: string, id: string, version: string): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await deleteRole(database(), session.identity, workspace.id, id, { version }));
}
