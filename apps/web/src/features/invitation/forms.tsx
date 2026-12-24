"use client";

import { useTranslations } from "next-intl";
import { useActionState } from "react";
import { idle } from "../form-state";
import { FormError, SubmitButton } from "../form";
import { join } from "./actions";

export function JoinForm({ token }: { token: string }) {
  const t = useTranslations("invitation");
  const [state, action] = useActionState(join, idle);
  return (
    <form action={action} className="grid gap-5">
      <FormError state={state} />
      <input type="hidden" name="token" value={token} />
      <SubmitButton full>{t("join")}</SubmitButton>
    </form>
  );
}
