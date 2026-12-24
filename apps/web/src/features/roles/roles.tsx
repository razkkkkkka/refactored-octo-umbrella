"use client";

import type { PermissionKey, Role } from "@clinic-os/domain";
import { Button, Card, Checkbox, Dialog, Field, Input, PageHeader, PanelClose, Sheet, StatusPill } from "@clinic-os/ui";
import { Plus } from "lucide-react";
import { useTranslations } from "next-intl";
import { useId, useState, type FormEvent, type ReactNode } from "react";
import { ConfirmDialog } from "../confirm-dialog";
import { FormError, SubmitButton, useFieldError, useFormAction, useNotice } from "../form";
import { create, remove, save } from "./actions";

/** A permission as this person can use it in a role. */
export interface PermissionChoice {
  key: PermissionKey;
  /** They hold it for the whole clinic, so they may put it into a role or take it out. */
  held: boolean;
  needsMembersRead: boolean;
}

interface Props {
  slug: string;
  roles: Role[];
  permissions: PermissionChoice[];
  /** The tabs, shown between the header and the list. */
  children: ReactNode;
}

export function Roles({ slug, roles, permissions, children }: Props) {
  const t = useTranslations("roles");
  const [notice, announce] = useNotice();
  return (
    <>
      <PageHeader title={t("title")} actions={<RoleSheet slug={slug} permissions={permissions} onDone={(name) => announce(t("created", { name }))} />} />
      {notice}
      {children}
      {/* Never empty: a clinic always has its starting roles. */}
      <Card className="py-2 md:py-2">
        <ul aria-label={t("title")} className="divide-y divide-line">
          {roles.map((role) => <RoleRow key={role.id} slug={slug} role={role} permissions={permissions} announce={announce} />)}
        </ul>
      </Card>
    </>
  );
}

function RoleRow({ slug, role, permissions, announce }: { slug: string; role: Role; permissions: PermissionChoice[]; announce: (text: string) => void }) {
  const t = useTranslations("roles");
  const p = useTranslations("permissions");
  const c = useTranslations("common");
  const { name, members, invitations } = role;
  const allowed = permissions.filter(({ key }) => role.permissions.includes(key)).map(({ key }) => p(key));
  return (
    <li className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
      <div className="grid min-w-0 flex-1 basis-60 gap-0.5 break-words">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="min-w-0 font-semibold">{name}</h2>
          {role.isCallers ? <StatusPill tone="info">{t("yours")}</StatusPill> : null}
        </div>
        <p className="text-table text-ink-2">{role.isOwner ? t("everything") : allowed.join(" · ") || t("nothing")}</p>
        <p className="text-table text-ink-2">
          {[t("members", { count: members }), ...(invitations ? [t("invitations", { count: invitations })] : [])].join(" · ")}
        </p>
        {role.isCallers && !role.isOwner && !role.editable ? <p className="text-caption text-ink-3">{t("yoursBody")}</p> : null}
      </div>
      <div className="flex gap-2 max-md:-ml-4 empty:hidden">
        {role.editable ? <RoleSheet slug={slug} role={role} permissions={permissions} onDone={(saved) => announce(t("saved", { name: saved }))} /> : null}
        {role.isStarting ? null : members || invitations ? (
          <Dialog
            trigger={<Button variant="quiet" aria-label={`${t("delete")} ${name}`}>{t("delete")}</Button>}
            title={t("inUseTitle", { name })}
            description={t("inUseBody", { members, invitations })}
            closeLabel={c("close")}
          >
            <PanelClose asChild><Button variant="secondary" className="justify-self-end">{c("back")}</Button></PanelClose>
          </Dialog>
        ) : (
          <ConfirmDialog
            label={t("delete")}
            subject={name}
            title={t("deleteTitle", { name })}
            body={t("deleteBody")}
            submit={t("deleteSubmit")}
            action={remove.bind(null, slug, role.id, role.version)}
            onDone={() => announce(t("deleted", { name }))}
          />
        )}
      </div>
    </li>
  );
}

interface FormProps {
  slug: string;
  /** Without one, the form creates a role. */
  role?: Role;
  permissions: PermissionChoice[];
  onDone: (name: string) => void;
}

function RoleSheet({ onDone, ...props }: FormProps) {
  const t = useTranslations("roles");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  const { role } = props;
  return (
    <Sheet
      open={open}
      onOpenChange={setOpen}
      trigger={role ? <Button variant="quiet" aria-label={`${t("edit")} ${role.name}`}>{t("edit")}</Button> : <Button><Plus aria-hidden />{t("create")}</Button>}
      title={role ? t("editTitle", { name: role.name }) : t("create")}
      closeLabel={c("close")}
    >
      <RoleForm
        {...props}
        onDone={(name) => {
          setOpen(false);
          onDone(name);
        }}
      />
    </Sheet>
  );
}

/** React resets a form after its action. The checkboxes listen for that themselves, so it must not even reach them. */
const keepChoices = (e: FormEvent) => {
  e.preventDefault();
  e.stopPropagation();
};

function RoleForm({ slug, role, permissions, onDone }: FormProps) {
  const t = useTranslations("roles");
  // Everything as it was when the panel opened. After a refused save only a reload picks up a newer state.
  const [version] = useState(role?.version);
  const [chosen, setChosen] = useState<PermissionKey[]>(role?.permissions ?? []);
  const [state, action] = useFormAction(role ? save.bind(null, slug, role.id) : create.bind(null, slug), (form) => onDone(String(form.get("name")).trim()));
  const error = useFieldError(state);
  const problem = error("permissions");
  const problemId = useId();
  const fixesRead = permissions.some((p) => p.needsMembersRead && chosen.includes(p.key));
  const set = ({ key, needsMembersRead }: PermissionChoice, on: boolean) =>
    setChosen((all) => (on ? [...new Set<PermissionKey>([...all, key, ...(needsMembersRead ? ["members.read" as const] : [])])] : all.filter((k) => k !== key)));
  const isTeam = ({ key }: PermissionChoice) => key.startsWith("members.");
  const groups = [
    { title: t("team"), items: permissions.filter(isTeam) },
    { title: t("clinic"), hint: t("clinicHint"), items: permissions.filter((p) => !isTeam(p)) },
  ];
  return (
    <form action={action} onResetCapture={keepChoices} noValidate className="grid gap-5">
      <FormError state={state} />
      {version ? <input type="hidden" name="version" value={version} /> : null}
      {chosen.map((key) => <input key={key} type="hidden" name="permission" value={key} />)}
      {role && role.members + role.invitations > 0 ? <p className="text-ink-2">{t("affects")}</p> : null}
      <Field label={t("name")} error={error("name")}>
        <Input name="name" autoComplete="off" required defaultValue={role?.name} />
      </Field>
      {groups.map(({ title, hint, items }) => (
        <PermissionGroup key={title} title={title} hint={hint} problemId={problem ? problemId : undefined}>
          {items.map((item) => {
            const included = item.key === "members.read" && fixesRead;
            return (
              <PermissionBox
                key={item.key}
                item={item}
                checked={chosen.includes(item.key)}
                hint={!item.held ? t("locked") : included ? t("included") : undefined}
                onChange={(on) => set(item, on)}
              />
            );
          })}
        </PermissionGroup>
      ))}
      {problem ? <p id={problemId} className="text-caption font-medium text-critical">{problem}</p> : null}
      <SubmitButton className="justify-self-start">{role ? t("save") : t("create")}</SubmitButton>
    </form>
  );
}

function PermissionGroup({ title, hint, problemId, children }: { title: string; hint: string | undefined; problemId: string | undefined; children: ReactNode }) {
  const id = useId();
  return (
    <fieldset aria-describedby={[hint ? id : "", problemId ?? ""].join(" ").trim() || undefined} className="grid gap-1">
      <legend className="text-table font-semibold">{title}</legend>
      {hint ? <p id={id} className="text-caption text-ink-3">{hint}</p> : null}
      {children}
    </fieldset>
  );
}

/** A box with a hint is fixed; the hint says why. */
function PermissionBox({ item, checked, hint, onChange }: { item: PermissionChoice; checked: boolean; hint: string | undefined; onChange: (on: boolean) => void }) {
  const label = useTranslations("permissions")(item.key);
  return <Checkbox label={label} hint={hint} checked={checked} disabled={hint !== undefined} onCheckedChange={(on) => onChange(on === true)} />;
}
