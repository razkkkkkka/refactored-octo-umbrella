"use client";

import { Button, EmptyState } from "@clinic-os/ui";
import { useTranslations } from "next-intl";

/** `retry` asks the server again. `reset`, the older one, only redraws what already failed. */
export default function ErrorPage({ error, retry }: { error: Error & { digest?: string }; retry: () => void }) {
  const t = useTranslations("errors");
  return (
    <div className="grid min-h-[60dvh] place-content-center">
      {/* The page's own title is lost with it. */}
      <title>{t("unexpectedTitle")}</title>
      <EmptyState title={t("unexpectedTitle")} action={<Button onClick={retry}>{t("tryAgain")}</Button>}>
        {t("unexpected")} {error.digest ? t("reference", { id: error.digest }) : null}
      </EmptyState>
    </div>
  );
}
