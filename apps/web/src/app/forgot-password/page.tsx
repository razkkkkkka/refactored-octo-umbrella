import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthFrame } from "@/features/auth/auth-frame";
import { ForgotPasswordForm } from "@/features/auth/forms";
import { TextLink } from "@/features/text-link";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("forgot"))("title") });

export default async function Page() {
  const [t, c] = await Promise.all([getTranslations("forgot"), getTranslations("common")]);
  return (
    <AuthFrame title={t("title")} description={t("body")} footer={<TextLink href="/sign-in">{c("backToSignIn")}</TextLink>}>
      <ForgotPasswordForm />
    </AuthFrame>
  );
}
