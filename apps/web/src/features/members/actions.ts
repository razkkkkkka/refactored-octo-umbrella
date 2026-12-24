"use server";

import {
  inviteMember, reactivateMember, resendInvitation, revokeInvitation, setMemberRoles, suspendMember, type AppError, type Result, type SentInvitation,
} from "@clinic-os/domain";
import { revalidatePath } from "next/cache";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";
import { refused, text, type FormState } from "../form-state";
import { sendInvitation } from "./invitation-email";

function finish(slug: string, result: { ok: true } | { ok: false; error: AppError }, values: Record<string, string> = {}): FormState {
  if (!result.ok) return refused(result.error, values);
  revalidatePath(`/${slug}`, "layout");
  return { status: "done" };
}

/** The invitation is saved by now. If its email fails, the person is told and can resend it. */
async function deliver(slug: string, result: Result<SentInvitation>, values: Record<string, string> = {}): Promise<FormState> {
  const state = finish(slug, result, values);
  if (!result.ok) return state;
  const { session, workspace } = await requireWorkspace(slug);
  const sent = await sendInvitation(result.data, workspace.name, session.account.fullName || session.email);
  return sent ? state : { ...state, warning: "email_not_sent" };
}

export async function invite(slug: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  const values = { email: text(form, "email"), roleId: text(form, "roleId"), branchId: text(form, "branchId") };
  return deliver(slug, await inviteMember(database(), session.identity, workspace.id, { ...values, branchId: values.branchId || null }), values);
}

export async function resend(slug: string, id: string): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return deliver(slug, await resendInvitation(database(), session.identity, workspace.id, id));
}

export async function revoke(slug: string, id: string): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await revokeInvitation(database(), session.identity, workspace.id, id));
}

export async function saveRoles(slug: string, id: string, _: FormState, form: FormData): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await setMemberRoles(database(), session.identity, workspace.id, id, { version: text(form, "version"), roles: parseRoles(text(form, "roles")) }));
}

/** The list travels as one field. Anything that is not a list is refused by the service, like any other wrong input. */
function parseRoles(json: string): unknown {
  try {
    return JSON.parse(json);
  } catch {
    return undefined;
  }
}

export async function suspend(slug: string, id: string): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await suspendMember(database(), session.identity, workspace.id, id));
}

export async function reactivate(slug: string, id: string): Promise<FormState> {
  const { session, workspace } = await requireWorkspace(slug);
  return finish(slug, await reactivateMember(database(), session.identity, workspace.id, id));
}
