import { Alert } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SignInForm } from "@/features/auth/forms";
import { TextLink } from "@/features/text-link";
import { maySignUp } from "@/server/invitation";
import { getSession } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("signIn"))("title") });

export default async function Page({ searchParams }: PageProps<"/sign-in">) {
  if (await getSession()) redirect("/");
  const [t, { changed }] = await Promise.all([getTranslations("signIn"), searchParams]);
  return (
    <AuthFrame title={t("title")} footer={(await maySignUp()) ? <>{t("noAccount")} <TextLink href="/sign-up">{t("signUp")}</TextLink></> : undefined}>
      {changed ? <Alert tone="good">{t("passwordChanged")}</Alert> : null}
      <SignInForm />
    </AuthFrame>
  );
}
