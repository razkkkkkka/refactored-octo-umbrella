"use client";

import { Button, EmptyState } from "@clinic-os/ui";
import { useTranslations } from "next-intl";

export default function ErrorPage({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useTranslations("errors");
  return (
    <div className="grid min-h-[60dvh] place-content-center">
      <EmptyState title={t("unexpectedTitle")} action={<Button onClick={reset}>{t("tryAgain")}</Button>}>
        {t("unexpected")} {error.digest ? t("reference", { id: error.digest }) : null}
      </EmptyState>
    </div>
  );
}
