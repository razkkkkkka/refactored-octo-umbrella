import { Alert } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/features/auth/auth-frame";
import { NewPasswordForm } from "@/features/auth/forms";
import { TextLink } from "@/features/text-link";
import { getSession, mayResetPassword, needsSecondFactor } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("reset"))("title") });

export default async function Page() {
  const session = await getSession();
  const allowed = session !== null && mayResetPassword(session);
  if (allowed && needsSecondFactor(session)) redirect("/two-factor?next=reset");
  const t = await getTranslations("reset");
  return (
    <AuthFrame title={t("title")} footer={allowed ? null : <TextLink href="/forgot-password">{t("request")}</TextLink>}>
      {allowed ? <NewPasswordForm /> : <Alert tone="warning">{t("expired")}</Alert>}
    </AuthFrame>
  );
}
