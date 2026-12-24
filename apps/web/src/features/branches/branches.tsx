"use client";

import type { Branch, Timezone } from "@clinic-os/domain";
import { Alert, Button, Card, Dialog, EmptyState, Field, Input, PageHeader, PanelClose, Select, Sheet, Textarea } from "@clinic-os/ui";
import { Plus } from "lucide-react";
import { unstable_rethrow } from "next/navigation";
import { useTranslations } from "next-intl";
import { startTransition, useActionState, useEffect, useRef, useState, type ReactNode } from "react";
import { failed, idle, type FormState } from "../form-state";
import { FormError, SubmitButton, useFieldError } from "../form";
import { TextLink } from "../text-link";
import { addBranch, archive, restore, saveBranch } from "./actions";
import { zoneName } from "./zone-name";

interface Props {
  slug: string;
  branches: Branch[];
  timezones: readonly Timezone[];
  archived: boolean;
  search: string;
  /** The filters, shown between the header and the list. */
  children: ReactNode;
}

export function Branches({ slug, branches, timezones, archived, search, children }: Props) {
  const t = useTranslations("branches");
  const [notice, setNotice] = useState({ count: 0, text: "" });
  const announce = (text: string) => setNotice((n) => ({ count: n.count + 1, text }));
  const here = `/${slug}/branches`;
  return (
    <>
      <PageHeader title={t("title")} actions={<BranchSheet slug={slug} timezones={timezones} onDone={(name) => announce(t("added", { name }))} />} />
      {notice.text ? <Notice key={notice.count}>{notice.text}</Notice> : null}
      {children}
      <Card className="py-2 md:py-2">
        {branches.length ? (
          <ul aria-label={archived ? t("showArchived") : t("showActive")} className="divide-y divide-line">
            {branches.map((branch) => (
              <li key={branch.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3 py-4">
                <BranchSummary branch={branch} />
                {archived ? (
                  <RestoreButton slug={slug} branch={branch} onDone={() => announce(t("restored", { name: branch.name }))} />
                ) : (
                  <div className="flex gap-2 max-md:-ml-4">
                    <BranchSheet slug={slug} timezones={timezones} branch={branch} onDone={(name) => announce(t("saved", { name }))} />
                    <ArchiveDialog slug={slug} branch={branch} onDone={() => announce(t("archived", { name: branch.name }))} />
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : search ? (
          <EmptyState title={t("noneTitle")} action={<TextLink href={archived ? `${here}?status=archived` : here}>{t("noneAction")}</TextLink>}>
            {t(archived ? "noneArchived" : "noneActive", { search })}
          </EmptyState>
        ) : (
          // Only the archive can be empty: a clinic always has an active branch.
          <EmptyState title={t("emptyTitle")} action={<TextLink href={here}>{t("emptyAction")}</TextLink>}>{t("emptyBody")}</EmptyState>
        )}
      </Card>
    </>
  );
}

/** Takes the focus, because the button that led here may have left the page with its branch. */
function Notice({ children }: { children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return (
    <div ref={ref} tabIndex={-1}>
      <Alert tone="good">{children}</Alert>
    </div>
  );
}

function BranchSummary({ branch }: { branch: Branch }) {
  const zone = useTranslations("timezones");
  return (
    <div className="grid min-w-0 flex-1 basis-60 gap-0.5 break-words">
      <h2 className="font-semibold">{branch.name}</h2>
      <p className="text-table text-ink-2">{[branch.code, zoneName(zone, branch.timezone), branch.phone].filter(Boolean).join(" · ")}</p>
      {branch.address ? <p className="text-table whitespace-pre-line text-ink-2">{branch.address}</p> : null}
    </div>
  );
}

/** Runs a form action. When the server cannot be reached, the form stays with everything typed in it. */
function useBranchAction(action: (state: FormState, form: FormData) => Promise<FormState>, onDone: (form: FormData) => void) {
  return useActionState(async (state: FormState, form: FormData): Promise<FormState> => {
    try {
      const next = await action(state, form);
      if (next.status === "done") startTransition(() => onDone(form));
      return next;
    } catch (error) {
      unstable_rethrow(error); // Redirects and "not found" travel as errors.
      return failed("unexpected", Object.fromEntries([...form].filter((entry): entry is [string, string] => typeof entry[1] === "string")));
    }
  }, idle);
}

interface ItemProps {
  slug: string;
  branch: Branch;
  onDone: () => void;
}

function BranchSheet({ slug, timezones, branch, onDone }: { slug: string; timezones: readonly Timezone[]; branch?: Branch; onDone: (name: string) => void }) {
  const t = useTranslations("branches");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  const trigger = branch ? (
    <Button variant="quiet" aria-label={`${t("edit")} ${branch.name}`}>{t("edit")}</Button>
  ) : (
    <Button><Plus aria-hidden />{t("add")}</Button>
  );
  return (
    <Sheet open={open} onOpenChange={setOpen} trigger={trigger} title={branch ? t("editTitle") : t("add")} closeLabel={c("close")}>
      <BranchForm
        slug={slug}
        timezones={timezones}
        branch={branch}
        onDone={(name) => {
          setOpen(false);
          onDone(name);
        }}
      />
    </Sheet>
  );
}

function BranchForm({ slug, timezones, branch, onDone }: { slug: string; timezones: readonly Timezone[]; branch: Branch | undefined; onDone: (name: string) => void }) {
  const t = useTranslations("branches");
  const zone = useTranslations("timezones");
  const [state, action] = useBranchAction(branch ? saveBranch.bind(null, slug, branch.id) : addBranch.bind(null, slug), (form) => onDone(String(form.get("name")).trim()));
  const error = useFieldError(state);
  const values = state.values ?? { name: branch?.name, code: branch?.code, timezone: branch?.timezone, phone: branch?.phone ?? "", address: branch?.address ?? "", version: branch?.version };
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      {/* After a refused save this stays the version the person started from; only a reload picks up the newer one. */}
      {branch ? <input type="hidden" name="version" value={values.version} /> : null}
      <Field label={t("name")} error={error("name")}>
        <Input name="name" autoComplete="off" required defaultValue={values.name} />
      </Field>
      <Field label={t("code")} hint={t("codeHint")} error={error("code")}>
        <Input name="code" autoComplete="off" autoCapitalize="characters" autoCorrect="off" spellCheck={false} required defaultValue={values.code} className="uppercase" />
      </Field>
      <Field label={t("timezone")} error={error("timezone")}>
        <Select key={values.timezone} name="timezone" defaultValue={values.timezone ?? timezones[0]}>
          {timezones.map((z) => (
            <option key={z} value={z}>{zone(z)}</option>
          ))}
        </Select>
      </Field>
      <Field label={t("phone")} hint={t("phoneHint")} error={error("phone")}>
        <Input name="phone" type="tel" autoComplete="off" defaultValue={values.phone} />
      </Field>
      <Field label={t("address")} error={error("address")}>
        <Textarea name="address" autoComplete="off" defaultValue={values.address} />
      </Field>
      <SubmitButton className="justify-self-start">{branch ? t("save") : t("add")}</SubmitButton>
    </form>
  );
}

function ArchiveDialog({ slug, branch, onDone }: ItemProps) {
  const t = useTranslations("branches");
  const c = useTranslations("common");
  const [open, setOpen] = useState(false);
  return (
    <Dialog
      open={open}
      onOpenChange={setOpen}
      trigger={<Button variant="quiet" aria-label={`${t("archive")} ${branch.name}`}>{t("archive")}</Button>}
      title={t("archiveTitle", { name: branch.name })}
      description={t("archiveBody")}
      closeLabel={c("close")}
    >
      <ArchiveForm
        slug={slug}
        branch={branch}
        onDone={() => {
          setOpen(false);
          onDone();
        }}
      />
    </Dialog>
  );
}

function ArchiveForm({ slug, branch, onDone }: ItemProps) {
  const t = useTranslations("branches");
  const c = useTranslations("common");
  const [state, action] = useBranchAction(archive.bind(null, slug, branch.id), onDone);
  return (
    <form action={action} className="grid gap-5">
      <FormError state={state} />
      <input type="hidden" name="version" value={branch.version} />
      <div className="flex flex-wrap justify-end gap-3">
        <PanelClose asChild><Button variant="secondary">{c("cancel")}</Button></PanelClose>
        <SubmitButton variant="destructive">{t("archiveSubmit")}</SubmitButton>
      </div>
    </form>
  );
}

function RestoreButton({ slug, branch, onDone }: ItemProps) {
  const t = useTranslations("branches");
  const [state, action] = useBranchAction(restore.bind(null, slug, branch.id), onDone);
  return (
    <form action={action} className="grid gap-3">
      <FormError state={state} />
      <input type="hidden" name="version" value={branch.version} />
      <SubmitButton variant="secondary" aria-label={`${t("restore")} ${branch.name}`} className="justify-self-start">{t("restore")}</SubmitButton>
    </form>
  );
}
