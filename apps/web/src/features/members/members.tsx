"use client";

import type { GrantableRole, Invitation, Member } from "@clinic-os/domain";
import { Avatar, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, PanelClose, Sheet, StatusPill } from "@clinic-os/ui";
import { Plus, UserPlus, X } from "lucide-react";
import { useFormatter, useTranslations } from "next-intl";
import { useState, type ReactNode } from "react";
import type { FormState } from "../form-state";
import { FormError, SubmitButton, useFieldError, useFormAction, useNotice } from "../form";
import { TextLink } from "../text-link";
import { invite, reactivate, resend, revoke, saveRoles, suspend } from "./actions";
import { RoleFields, type RoleChoice } from "./role-fields";

export type View = "active" | "suspended" | "invitations";
type Announce = ReturnType<typeof useNotice>[1];

interface Props {
  slug: string;
  view: View;
  members: Member[];
  invitations: Invitation[];
  /** What this person may hand out. Empty for people who do not manage members. */
  options: GrantableRole[];
  search: string;
  /** The filters, shown between the header and the list. */
  children: ReactNode;
  pages: ReactNode;
}

export function Members({ slug, view, members, invitations, options, search, children, pages }: Props) {
  const t = useTranslations("members");
  const e = useTranslations("errors");
  const [notice, announce] = useNotice();
  const here = `/${slug}/members`;
  const sent = (text: string) => (_: unknown, result: FormState) => (result.warning ? announce(e(result.warning), "warning") : announce(text));
  const empty = view === "invitations" ? invitations.length === 0 : members.length === 0;
  return (
    <>
      <PageHeader
        title={t("title")}
        actions={options.length ? <InviteSheet slug={slug} options={options} onDone={(email, result) => sent(t("invited", { email }))(null, result)} /> : null}
      />
      {notice}
      {children}
      <Card className="py-2 md:py-2">
        {!empty ? (
          <ul aria-label={t(view === "active" ? "showActive" : view === "suspended" ? "showSuspended" : "showInvitations")} className="divide-y divide-line">
            {view === "invitations"
              ? invitations.map((i) => <InvitationRow key={i.id} slug={slug} invitation={i} announce={announce} onSent={sent(t("resent", { email: i.email }))} />)
              : members.map((m) => <MemberRow key={m.id} slug={slug} member={m} suspended={view === "suspended"} options={options} announce={announce} />)}
          </ul>
        ) : search ? (
          <EmptyState title={t("noneTitle")} action={<TextLink href={view === "active" ? here : `${here}?status=${view}`}>{t("noneAction")}</TextLink>}>
            {t(view === "active" ? "noneActive" : view === "suspended" ? "noneSuspended" : "noneInvitations", { search })}
          </EmptyState>
        ) : view === "invitations" ? (
          <EmptyState title={t("invitationsEmptyTitle")}>{t("invitationsEmptyBody")}</EmptyState>
        ) : (
          // The list of active members always has the person reading it.
          <EmptyState title={t("suspendedEmptyTitle")} action={<TextLink href={here}>{t("suspendedEmptyAction")}</TextLink>}>{t("suspendedEmptyBody")}</EmptyState>
        )}
      </Card>
      {pages}
    </>
  );
}

const rowStyle = "flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4";

function MemberRow({ slug, member, suspended, options, announce }: { slug: string; member: Member; suspended: boolean; options: GrantableRole[]; announce: Announce }) {
  const t = useTranslations("members");
  const everywhere = useTranslations("overview")("allBranches");
  const name = member.name || member.email || t("noName");
  return (
    <li className={rowStyle}>
      <div className="flex min-w-0 flex-1 basis-60 gap-3">
        <Avatar name={name} />
        <div className="grid min-w-0 gap-0.5 break-words">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="min-w-0 font-semibold">{name}</h2>
            {member.isCaller ? <StatusPill tone="info">{t("you")}</StatusPill> : null}
          </div>
          {member.email && member.name ? <p className="text-table text-ink-2">{member.email}</p> : null}
          <p className="text-table text-ink-2">
            {member.roles.map((r) => `${r.role}, ${r.branch ?? everywhere}${r.resting ? ` (${t("resting")})` : ""}`).join(" · ") || t("noRoles")}
          </p>
        </div>
      </div>
      {suspended ? (
        member.maySetStatus ? <ReactivateButton slug={slug} member={member} name={name} onDone={() => announce(t("reactivated", { name }))} /> : null
      ) : (
        <div className="flex gap-2 max-md:-ml-4">
          {options.length && !member.isCaller ? <RolesSheet slug={slug} member={member} name={name} options={options} onDone={() => announce(t("saved", { name }))} /> : null}
          {member.maySetStatus ? (
            <ConfirmDialog
              label={t("suspend")}
              subject={name}
              title={t("suspendTitle", { name })}
              body={t("suspendBody")}
              submit={t("suspendSubmit")}
              action={suspend.bind(null, slug, member.id)}
              onDone={() => announce(t("suspended", { name }))}
            />
          ) : null}
        </div>
      )}
    </li>
  );
}

function InvitationRow({ slug, invitation: i, announce, onSent }: { slug: string; invitation: Invitation; announce: Announce; onSent: (form: FormData, result: FormState) => void }) {
  const t = useTranslations("members");
  const everywhere = useTranslations("overview")("allBranches");
  const format = useFormatter();
  return (
    <li className={rowStyle}>
      <div className="grid min-w-0 flex-1 basis-60 gap-0.5 break-words">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 font-semibold">{i.email}</h2>
          {i.expired ? <StatusPill tone="warning">{t("expired")}</StatusPill> : null}
        </div>
        <p className="text-table text-ink-2">{i.role}, {i.branch ?? everywhere}</p>
        <p className="text-table text-ink-2">
          {[t("invitedBy", { name: i.invitedBy || t("noName") }), i.expired ? null : t("validUntil", { date: format.dateTime(i.expiresAt, { dateStyle: "medium" }) })].filter(Boolean).join(" · ")}
        </p>
      </div>
      {i.manageable ? (
        <div className="flex flex-wrap gap-2 max-md:-ml-4">
          <ResendButton slug={slug} invitation={i} onDone={onSent} />
          <ConfirmDialog
            label={t("revoke")}
            subject={i.email}
            title={t("revokeTitle", { email: i.email })}
            body={t("revokeBody")}
            submit={t("revokeSubmit")}
            action={revoke.bind(null, slug, i.id)}
            onDone={() => announce(t("revoked", { email: i.email }))}
          />
        </div>
      ) : null}
    </li>
  );
}

function ResendButton({ slug, invitation, onDone }: { slug: string; invitation: Invitation; onDone: (form: FormData, result: FormState) => void }) {
  const t = useTranslations("members");
  const [state, action] = useFormAction(resend.bind(null, slug, invitation.id), onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormError state={state} />
      <SubmitButton variant="quiet" aria-label={`${t("resend")} ${invitation.email}`} className="justify-self-start">{t("resend")}</SubmitButton>
    </form>
  );
}

function ReactivateButton({ slug, member, name, onDone }: { slug: string; member: Member; name: string; onDone: () => void }) {
  const t = useTranslations("members");
  const [state, action] = useFormAction(reactivate.bind(null, slug, member.id), onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormError state={state} />
      <SubmitButton variant="secondary" aria-label={`${t("reactivate")} ${name}`} className="justify-self-start">{t("reactivate")}</SubmitButton>
    </form>
  );
}

interface ConfirmProps {
  label: string;
  /** Whom it concerns, for people who hear the button without seeing its row. */
  subject: string;
  title: string;
  body: string;
  submit: string;
  action: () => Promise<FormState>;
  onDone: () => void;
}

function ConfirmDialog({ label, subject, title, body, submit, action, onDone }: ConfirmProps) {
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen} trigger={<Button variant="quiet" aria-label={`${label} ${subject}`}>{label}</Button>} title={title} description={body} closeLabel={c("close")}>
      <ConfirmForm
        submit={submit}
        action={action}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </Dialog>
  );
}

function ConfirmForm({ submit, action, onDone }: Pick<ConfirmProps, "submit" | "action" | "onDone">) {
  const c = useTranslations("common");
  const [state, run] = useFormAction(action, onDone);
  return (
    <form action={run} className="grid gap-5">
      <FormError state={state} />
      <div className="flex flex-wrap justify-end gap-3">
        <PanelClose asChild><Button variant="secondary">{c("back")}</Button></PanelClose>
        <SubmitButton variant="destructive">{submit}</SubmitButton>
      </div>
    </form>
  );
}

function InviteSheet({ slug, options, onDone }: { slug: string; options: GrantableRole[]; onDone: (email: string, result: FormState) => void }) {
  const t = useTranslations("members");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Sheet open={open} onOpenChange={setOpen} trigger={<Button><UserPlus aria-hidden />{t("invite")}</Button>} title={t("invite")} closeLabel={c("close")}>
      <InviteForm
        slug={slug}
        options={options}
        onDone={(email, result) => {
          setOpen(false);
          onDone(email, result);
        }}
      />
    </Sheet>
  );
}

function InviteForm({ slug, options, onDone }: { slug: string; options: GrantableRole[]; onDone: (email: string, result: FormState) => void }) {
  const t = useTranslations("members");
  const c = useTranslations("common");
  // No role is chosen beforehand: the first one in the list may allow far more than intended.
  const [choice, setChoice] = useState<RoleChoice>({ roleId: "", branchId: "" });
  const [state, action] = useFormAction(invite.bind(null, slug), (form, result) => onDone(String(form.get("email")).trim().toLowerCase(), result));
  const error = useFieldError(state);
  return (
    // React resets a form after its action, which would show other choices than the ones it holds.
    <form action={action} onReset={(e) => e.preventDefault()} noValidate className="grid gap-5">
      <FormError state={state} />
      <Field label={c("email")} hint={t("emailHint")} error={error("email")}>
        <Input name="email" type="email" autoComplete="off" autoCapitalize="none" spellCheck={false} required />
      </Field>
      <RoleFields options={options} value={choice} onChange={setChoice} error={error("roleId")} scopeError={error("branchId")} />
      <SubmitButton className="justify-self-start">{t("invite")}</SubmitButton>
    </form>
  );
}

function RolesSheet({ slug, member, name, options, onDone }: { slug: string; member: Member; name: string; options: GrantableRole[]; onDone: () => void }) {
  const t = useTranslations("members");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      trigger={<Button variant="quiet" aria-label={`${t("edit")} ${name}`}>{t("edit")}</Button>}
      title={t("editTitle", { name })}
      closeLabel={c("close")}
    >
      <RolesForm
        slug={slug}
        member={member}
        options={options}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </Sheet>
  );
}

function RolesForm({ slug, member, options, onDone }: { slug: string; member: Member; options: GrantableRole[]; onDone: () => void }) {
  const t = useTranslations("members");
  const everywhere = useTranslations("overview")("allBranches");
  // Everything as it was when the panel opened. After a refused save only a reload picks up a newer state.
  const [version] = useState(member.version);
  const [rows, setRows] = useState(() =>
    member.roles.map((r, key) => ({ key, roleId: r.roleId, branchId: r.branchId ?? "", editable: r.removable && !r.resting, removable: r.removable, label: `${r.role}, ${r.branch ?? everywhere}`, resting: r.resting })),
  );
  const [state, action] = useFormAction(saveRoles.bind(null, slug, member.id), onDone);
  const error = useFieldError(state);
  const add = () =>
    setRows((all) => [...all, { key: Math.max(-1, ...all.map((r) => r.key)) + 1, roleId: "", branchId: "", editable: true, removable: true, label: "", resting: false }]);
  return (
    <form action={action} onReset={(e) => e.preventDefault()} noValidate className="grid gap-5">
      <FormError state={state} />
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="roles" value={JSON.stringify(rows.map((r) => ({ roleId: r.roleId, branchId: r.branchId || null })))} />
      {rows.map((row, i) => (
        <div key={row.key} role="group" aria-label={t("roleNumber", { number: i + 1 })} className="flex items-start gap-2 border-b border-line pb-5">
          <div className="min-w-0 flex-1">
            {row.editable ? (
              <RoleFields options={options} value={row} onChange={(value) => setRows((all) => all.map((r) => (r.key === row.key ? { ...r, ...value } : r)))} error={error(`roles.${i}.roleId`)} />
            ) : (
              <>
                <p className="break-words font-semibold">{row.label}</p>
                <p className="text-caption text-ink-3">{row.resting ? t("resting") : t("locked")}</p>
              </>
            )}
          </div>
          {row.removable ? (
            <Button variant="quiet" size="icon" aria-label={`${t("removeRole")} ${t("roleNumber", { number: i + 1 })}`} className={row.editable ? "mt-[26px]" : undefined} onClick={() => setRows((all) => all.filter((r) => r.key !== row.key))}>
              <X aria-hidden />
            </Button>
          ) : null}
        </div>
      ))}
      {error("roles") ? <p className="text-caption font-medium text-critical">{error("roles")}</p> : null}
      <div className="flex flex-wrap gap-3">
        <SubmitButton>{t("save")}</SubmitButton>
        <Button variant="secondary" onClick={add}><Plus aria-hidden />{t("addRole")}</Button>
      </div>
    </form>
  );
}
