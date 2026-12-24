import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { setLocale } from "./actions";

const link = "font-semibold text-accent-text underline-offset-4 hover:underline aria-pressed:text-ink aria-pressed:no-underline";

export async function AuthFrame({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  const [t, locale] = await Promise.all([getTranslations("common"), getLocale()]);
  return (
    <div className="grid min-h-dvh grid-rows-[auto_1fr_auto] px-4 py-6">
      <p className="text-center font-display text-section">{t("appName")}</p>
      <main className="mx-auto grid w-full max-w-md content-center gap-6 py-8">
        <div className="grid gap-6 rounded-dialog border border-line bg-surface p-6 md:p-8">
          <div className="grid gap-2">
            <h1 className="font-display text-title">{title}</h1>
            {description ? <p className="text-ink-2">{description}</p> : null}
          </div>
          {children}
        </div>
        {footer ? <p className="text-center text-ink-2">{footer}</p> : null}
      </main>
      <form action={setLocale} aria-label={t("language")} className="flex justify-center gap-2">
        <button name="locale" value="id" lang="id" aria-pressed={locale === "id"} className={`min-h-11 px-3 ${link}`}>
          {t("indonesian")}
        </button>
        <button name="locale" value="en" lang="en" aria-pressed={locale === "en"} className={`min-h-11 px-3 ${link}`}>
          {t("english")}
        </button>
      </form>
    </div>
  );
}
