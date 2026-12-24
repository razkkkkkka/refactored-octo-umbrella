import { Alert } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthFrame } from "@/features/auth/auth-frame";
import { EmailLinkForm } from "@/features/auth/forms";
import { linkInput } from "@/features/auth/rules";
import { TextLink } from "@/features/text-link";

// The link carries a secret, so no other site may learn this address.
export const metadata: Metadata = { referrer: "no-referrer" };

export default async function Page({ searchParams }: PageProps<"/auth/confirm">) {
  const [t, e, c, query] = await Promise.all([getTranslations("confirm"), getTranslations("errors"), getTranslations("common"), searchParams]);
  const link = linkInput.safeParse(query);
  const signup = !link.success || link.data.type === "signup";
  return (
    <AuthFrame
      title={t(signup ? "signupTitle" : "recoveryTitle")}
      {...(link.success ? { description: t(signup ? "signupBody" : "recoveryBody") } : {})}
      footer={<TextLink href="/sign-in">{c("backToSignIn")}</TextLink>}
    >
      {link.success ? <EmailLinkForm tokenHash={link.data.token_hash} type={link.data.type} /> : <Alert tone="critical">{e("link_not_valid")}</Alert>}
    </AuthFrame>
  );
}
