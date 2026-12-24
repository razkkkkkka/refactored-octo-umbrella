import { Avatar, Card, CardTitle, PageHeader } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { PasswordSection, ProfileForm, SecondFactorSection } from "@/features/account/forms";
import { PlainHeader } from "@/features/shell/plain-header";
import { TextLink } from "@/features/text-link";
import { requireSession } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("account"))("title") });

export default async function Page() {
  const { account, email } = await requireSession();
  const [t, t2] = await Promise.all([getTranslations("account"), getTranslations("clinics")]);
  return (
    <>
      <PlainHeader />
      <main className="mx-auto grid max-w-3xl gap-6 px-4 py-8">
        <PageHeader
          title={t("title")}
          description={
            <span className="mt-1 flex items-center gap-3">
              <Avatar name={account.fullName || email} />
              <span className="min-w-0 break-words">{email}</span>
            </span>
          }
          actions={<TextLink href="/">{t2("go")}</TextLink>}
        />
        <Card className="grid gap-5">
          <CardTitle>{t("profile")}</CardTitle>
          <ProfileForm fullName={account.fullName} locale={account.locale} />
        </Card>
        <Card className="grid gap-6">
          <CardTitle>{t("security")}</CardTitle>
          <SecondFactorSection enabled={account.hasSecondFactor} />
          <hr className="border-line" />
          <PasswordSection email={email} />
        </Card>
      </main>
    </>
  );
}
