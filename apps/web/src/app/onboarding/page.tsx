import { timezones } from "@clinic-os/domain";
import { Card } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { CreateClinicForm } from "@/features/clinic/forms";
import { PlainHeader } from "@/features/shell/plain-header";
import { TextLink } from "@/features/text-link";
import { requireSession } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("onboarding"))("title") });

export default async function Page() {
  const { email } = await requireSession();
  const [t, s] = await Promise.all([getTranslations("onboarding"), getTranslations("shell")]);
  return (
    <>
      <PlainHeader />
      <main className="mx-auto grid max-w-xl gap-6 px-4 py-8">
        <div className="grid gap-1">
          <h1 className="font-display text-title">{t("title")}</h1>
          <p className="text-ink-2">{t("body")}</p>
        </div>
        <Card>
          <CreateClinicForm timezones={timezones} />
        </Card>
        <p className="break-words text-ink-2">{t("invited", { email })}</p>
        <TextLink href="/account" className="justify-self-start">{s("account")}</TextLink>
      </main>
    </>
  );
}
