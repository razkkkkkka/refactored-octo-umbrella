"use client";

import { Alert, Field, Input, PasswordInput } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { idle } from "../form-state";
import { FormError, SubmitButton, useFieldError } from "../form";
import { TextLink } from "../text-link";
import { openEmailLink, requestPasswordReset, resendConfirmation, setNewPassword, signIn, signUp, verifySecondFactor } from "./actions";

function PasswordField({ name = "password", label, hint, error, autoComplete }: { name?: string; label?: string; hint?: string; error?: string | undefined; autoComplete: "current-password" | "new-password" }) {
  const t = useTranslations("common");
  return (
    <Field label={label ?? t("password")} hint={hint} error={error}>
      <PasswordInput name={name} autoComplete={autoComplete} required showLabel={t("showPassword")} hideLabel={t("hidePassword")} />
    </Field>
  );
}

function ResendConfirmation({ email, label }: { email: string; label: string }) {
  const t = useTranslations("signUp");
  const [state, action] = useActionState(resendConfirmation, idle);
  if (state.status === "done") return <Alert tone="info">{t("resent")}</Alert>;
  return (
    <form action={action} className="grid gap-3">
      <FormError state={state} />
      <input type="hidden" name="email" value={email} />
      <SubmitButton variant="secondary" full>
        {label}
      </SubmitButton>
    </form>
  );
}

export function SignInForm() {
  const t = useTranslations("signIn");
  const c = useTranslations("common");
  const [state, action] = useActionState(signIn, idle);
  const error = useFieldError(state);
  return (
    <>
      <form action={action} noValidate className="grid gap-5">
        <FormError state={state} />
        <Field label={c("email")} error={error("email")}>
          <Input name="email" type="email" autoComplete="username" required defaultValue={state.values?.email} />
        </Field>
        <PasswordField autoComplete="current-password" error={error("password")} />
        <SubmitButton full>{t("submit")}</SubmitButton>
        <TextLink href="/forgot-password" className="justify-self-start">
          {t("forgot")}
        </TextLink>
      </form>
      {state.error === "email_not_confirmed" ? <ResendConfirmation email={state.values?.email ?? ""} label={t("resend")} /> : null}
    </>
  );
}

export function SignUpForm() {
  const t = useTranslations("signUp");
  const c = useTranslations("common");
  const [state, action] = useActionState(signUp, idle);
  const error = useFieldError(state);
  if (state.status === "done") {
    const email = state.values?.email ?? "";
    return (
      <div className="grid gap-5">
        <Alert tone="good">
          <p className="font-semibold">{t("sentTitle")}</p>
          <p className="break-words">{t("sentBody", { email })}</p>
        </Alert>
        <ResendConfirmation email={email} label={t("resend")} />
      </div>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      <Field label={t("fullName")} error={error("fullName")}>
        <Input name="fullName" autoComplete="name" required defaultValue={state.values?.fullName} />
      </Field>
      <Field label={c("email")} error={error("email")}>
        <Input name="email" type="email" autoComplete="username" required defaultValue={state.values?.email} />
      </Field>
      <PasswordField autoComplete="new-password" hint={t("passwordHint")} error={error("password")} />
      <SubmitButton full>{t("submit")}</SubmitButton>
    </form>
  );
}

export function ForgotPasswordForm() {
  const t = useTranslations("forgot");
  const c = useTranslations("common");
  const [state, action] = useActionState(requestPasswordReset, idle);
  const error = useFieldError(state);
  if (state.status === "done") {
    return (
      <Alert tone="good">
        <p className="font-semibold">{t("sentTitle")}</p>
        <p className="break-words">{t("sentBody", { email: state.values?.email ?? "" })}</p>
      </Alert>
    );
  }
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      <Field label={c("email")} error={error("email")}>
        <Input name="email" type="email" autoComplete="username" required defaultValue={state.values?.email} />
      </Field>
      <SubmitButton full>{t("submit")}</SubmitButton>
    </form>
  );
}

export function EmailLinkForm({ tokenHash, type }: { tokenHash: string; type: "signup" | "recovery" }) {
  const t = useTranslations("confirm");
  const [state, action] = useActionState(openEmailLink, idle);
  return (
    <form action={action} className="grid gap-5">
      <FormError state={state} />
      <input type="hidden" name="token_hash" value={tokenHash} />
      <input type="hidden" name="type" value={type} />
      <SubmitButton full>{t(type === "signup" ? "signupSubmit" : "recoverySubmit")}</SubmitButton>
    </form>
  );
}

export function NewPasswordForm() {
  const t = useTranslations("reset");
  const hint = useTranslations("signUp")("passwordHint");
  const [state, action] = useActionState(setNewPassword, idle);
  const error = useFieldError(state);
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      <PasswordField label={t("newPassword")} autoComplete="new-password" hint={hint} error={error("password")} />
      <SubmitButton full>{t("submit")}</SubmitButton>
    </form>
  );
}

export function SecondFactorForm({ next }: { next: string }) {
  const t = useTranslations("twoFactor");
  const [state, action] = useActionState(verifySecondFactor, idle);
  const error = useFieldError(state);
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      <input type="hidden" name="next" value={next} />
      <Field label={t("code")} error={error("code")}>
        <Input name="code" inputMode="numeric" autoComplete="one-time-code" maxLength={7} required autoFocus />
      </Field>
      <SubmitButton full>{t("submit")}</SubmitButton>
    </form>
  );
}
