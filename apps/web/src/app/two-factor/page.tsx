import { Button } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { signOut } from "@/features/auth/actions";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SecondFactorForm } from "@/features/auth/forms";
import { getSession, needsSecondFactor } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("twoFactor"))("title") });

export default async function Page({ searchParams }: PageProps<"/two-factor">) {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (!needsSecondFactor(session)) redirect("/");
  const [t, c, { next }] = await Promise.all([getTranslations("twoFactor"), getTranslations("common"), searchParams]);
  return (
    <AuthFrame title={t("title")} description={t("body")}>
      <SecondFactorForm next={next === "reset" ? "reset" : ""} />
      <form action={signOut}>
        <Button type="submit" variant="quiet" full>{c("signOut")}</Button>
      </form>
    </AuthFrame>
  );
}
