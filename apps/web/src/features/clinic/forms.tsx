"use client";

import type { Timezone } from "@clinic-os/domain";
import { Alert, Field, Input, Select } from "@clinic-os/ui";
import { useTranslations } from "next-intl";
import { useActionState, useState } from "react";
import { idle } from "../form-state";
import { FormError, SubmitButton, useFieldError } from "../form";
import { createClinic, saveClinic } from "./actions";
import { suggestAddress } from "./suggest-address";

export function CreateClinicForm({ timezones }: { timezones: readonly Timezone[] }) {
  const t = useTranslations("onboarding");
  const zone = useTranslations("timezones");
  const [state, action] = useActionState(createClinic, idle);
  const error = useFieldError(state);
  const [name, setName] = useState("");
  // Follows the name until the person writes an address of their own.
  const [address, setAddress] = useState<string | null>(null);
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      <Field label={t("name")} error={error("name")}>
        <Input name="name" autoComplete="organization" required value={name} onChange={(e) => setName(e.target.value)} />
      </Field>
      <Field label={t("address")} hint={t("addressHint")} error={error("address")}>
        <Input name="address" autoCapitalize="none" autoCorrect="off" spellCheck={false} required value={address ?? suggestAddress(name)} onChange={(e) => setAddress(e.target.value)} />
      </Field>
      <Field label={t("branch")} hint={t("branchHint")} error={error("branchName")}>
        <Input name="branchName" required defaultValue={state.values?.branchName} />
      </Field>
      <Field label={t("timezone")} error={error("timezone")}>
        <Select key={state.values?.timezone} name="timezone" defaultValue={state.values?.timezone ?? timezones[0]}>
          {timezones.map((z) => (
            <option key={z} value={z}>{zone(z)}</option>
          ))}
        </Select>
      </Field>
      <SubmitButton className="justify-self-start">{t("submit")}</SubmitButton>
    </form>
  );
}

export function ClinicDetailsForm({ slug, name, version }: { slug: string; name: string; version: string }) {
  const t = useTranslations("settings");
  const label = useTranslations("onboarding")("name");
  const [state, action] = useActionState(saveClinic.bind(null, slug), idle);
  const error = useFieldError(state);
  return (
    <form action={action} noValidate className="grid gap-5">
      <FormError state={state} />
      {state.status === "done" ? <Alert tone="good">{t("saved")}</Alert> : null}
      {/* After a refused save this stays the version the person started from; only a reload picks up the newer one. */}
      <input type="hidden" name="version" value={state.values?.version ?? version} />
      <Field label={label} error={error("name")}>
        <Input name="name" autoComplete="organization" required defaultValue={state.values?.name ?? name} />
      </Field>
      <SubmitButton className="justify-self-start">{t("save")}</SubmitButton>
    </form>
  );
}
