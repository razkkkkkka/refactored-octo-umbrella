import { Button } from "@clinic-os/ui";
import { getTranslations } from "next-intl/server";
import { signOut } from "../auth/actions";

/** For signed-in pages that belong to no clinic. */
export async function PlainHeader() {
  const t = await getTranslations("common");
  return (
    <header className="border-b border-line bg-sunken">
      <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-4 py-3">
        <span className="font-display text-section">{t("appName")}</span>
        <form action={signOut}>
          <Button type="submit" variant="quiet">{t("signOut")}</Button>
        </form>
      </div>
    </header>
  );
}
