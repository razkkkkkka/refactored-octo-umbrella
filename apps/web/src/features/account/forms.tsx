"use client";

import { Alert, Button, Dialog, Field, Input, PanelClose, Select, StatusPill } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { idle } from "../form-state";
import { FormError, SubmitButton, useFieldError } from "../form";
import { enrolSecondFactor, removeSecondFactor, saveProfile, sendPasswordLink, type EnrolState } from "./actions";

export function ProfileForm({ fullName, locale }: { fullName: string; locale: string }) {
  const t = useTranslations("account");
  const c = useTranslations("common");
  const name = useTranslations("signUp")("fullName");
  const [state, action] = useActionState(saveProfile, idle);
  const error = useFieldError(state);
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      {state.status === "done" ? <Alert tone="good">{t("saved")}</Alert> : null}
      <Field label={name} error={error("fullName")}>
        <Input name="fullName" autoComplete="name" required defaultValue={state.values?.fullName ?? fullName} />
      </Field>
      <Field label={t("language")} error={error("locale")}>
        {/* The key applies the saved value: React resets a select to its first render after an action. */}
        <Select key={locale} name="locale" defaultValue={state.values?.locale ?? locale}>
          <option value="id">{c("indonesian")}</option>
          <option value="en">{c("english")}</option>
        </Select>
      </Field>
      <SubmitButton className="justify-self-start">{t("save")}</SubmitButton>
    </form>
  );
}

export function PasswordSection({ email }: { email: string }) {
  const t = useTranslations("account");
  const [state, action] = useActionState(sendPasswordLink, idle);
  return (
    <form action={action} className="grid gap-3">
      <h3 className="font-semibold">{t("password")}</h3>
      <p className="text-ink-2">{t("passwordBody")}</p>
      <FormError state={state} />
      {state.status === "done" ? <Alert tone="good" className="break-words">{t("passwordSent", { email })}</Alert> : null}
      <SubmitButton variant="secondary" className="justify-self-start">
        {t("passwordSend")}
      </SubmitButton>
    </form>
  );
}

export function SecondFactorSection({ enabled }: { enabled: boolean }) {
  const t = useTranslations("account");
  return (
    <div className="grid gap-3">
      <div className="flex items-center justify-between gap-3">
        <h3 className="font-semibold">{t("mfa")}</h3>
        <StatusPill tone={enabled ? "good" : "warning"}>{t(enabled ? "mfaOn" : "mfaOff")}</StatusPill>
      </div>
      <p className="text-ink-2">{t("mfaBody")}</p>
      {enabled ? <RemoveSecondFactor /> : <EnrolSecondFactor />}
    </div>
  );
}

function EnrolSecondFactor() {
  const t = useTranslations("account");
  const code = useTranslations("twoFactor")("code");
  const [state, action] = useActionState<EnrolState, FormData>(enrolSecondFactor, idle);
  const error = useFieldError(state);
  if (!state.factor) {
    return (
      <form action={action} className="grid gap-3">
        <FormError state={state} />
        <SubmitButton variant="secondary" className="justify-self-start">
          {t("mfaStart")}
        </SubmitButton>
      </form>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-5 rounded-card border border-line p-4">
      <p>{t("mfaScan")}</p>
      {/* A data: URI made for this one page. Scanners need a white background in either theme. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={state.factor.qr} alt={t("mfaQr")} width={184} height={184} className="justify-self-center rounded-control bg-[white] p-2" />
      <p className="text-ink-2">
        {t("mfaManual")} <code className="font-semibold break-all text-ink select-all">{state.factor.secret}</code>
      </p>
      <FormError state={state} />
      <input type="hidden" name="factorId" value={state.factor.id} />
      <Field label={code} error={error("code")}>
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required />
      </Field>
      <SubmitButton className="justify-self-start">{t("mfaConfirm")}</SubmitButton>
    </form>
  );
}

function RemoveSecondFactor() {
  const t = useTranslations("account");
  const c = useTranslations("common");
  const [state, action] = useActionState(removeSecondFactor, idle);
  return (
    <Dialog
      trigger={<Button variant="secondary" className="justify-self-start">{t("mfaRemove")}</Button>}
      title={t("mfaRemoveTitle")}
      description={t("mfaRemoveBody")}
      closeLabel={c("close")}
    >
      <FormError state={state} />
      <div className="flex flex-wrap justify-end gap-3">
        <PanelClose asChild>
          <Button variant="secondary">{c("cancel")}</Button>
        </PanelClose>
        <form action={action}>
          <SubmitButton variant="destructive">{t("mfaRemove")}</SubmitButton>
        </form>
      </div>
    </Dialog>
  );
}
