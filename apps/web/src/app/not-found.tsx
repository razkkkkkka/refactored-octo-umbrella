import { EmptyState } from "@clinic-os/ui";
import { getTranslations } from "next-intl/server";
import { TextLink } from "@/features/text-link";

export default async function NotFound() {
  const t = await getTranslations("errors");
  return (
    <main className="grid min-h-dvh place-content-center">
      <EmptyState title={t("notFoundTitle")} action={<TextLink href="/">{t("goHome")}</TextLink>}>{t("notFoundBody")}</EmptyState>
    </main>
  );
}
