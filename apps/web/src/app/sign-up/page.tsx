import { Alert } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SignUpForm } from "@/features/auth/forms";
import { TextLink } from "@/features/text-link";
import { maySignUp } from "@/server/invitation";
import { getSession } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("signUp"))("title") });

export default async function Page() {
  if (await getSession()) redirect("/");
  const t = await getTranslations("signUp");
  return (
    <AuthFrame title={t("title")} footer={<>{t("haveAccount")} <TextLink href="/sign-in">{t("signIn")}</TextLink></>}>
      {(await maySignUp()) ? <SignUpForm /> : <Alert tone="info">{t("invitedOnly")}</Alert>}
    </AuthFrame>
  );
}
