import { previewInvitation } from "@clinic-os/domain";
import { Alert, type ButtonProps } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { AuthFrame } from "@/features/auth/auth-frame";
import { SubmitButton } from "@/features/form";
import { continueTo, dismiss, switchAccount } from "@/features/invitation/actions";
import { JoinForm } from "@/features/invitation/forms";
import { database } from "@/server/database";
import { keptInvitation } from "@/server/invitation";
import { getSession, needsSecondFactor } from "@/server/session";

// The link carries a secret, so no other site may learn this address.
export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("invitation"))("title"), referrer: "no-referrer" });

/** Says what the invitation is for only to the person it was sent to. Everyone else learns nothing from a link. */
export default async function Page({ searchParams }: PageProps<"/invite">) {
  const [t, e, o, s, query, session] = await Promise.all([
    getTranslations("invitation"), getTranslations("errors"), getTranslations("overview"), getTranslations("signIn"), searchParams, getSession(),
  ]);
  const token = (typeof query.token === "string" ? query.token : undefined) ?? (await keptInvitation()) ?? "";
  const next = (label: string, action: (form: FormData) => Promise<void>, variant: ButtonProps["variant"] = "secondary") => (
    <form action={action}>
      <input type="hidden" name="token" value={token} />
      <SubmitButton full variant={variant}>{label}</SubmitButton>
    </form>
  );

  if (!session) {
    return (
      <AuthFrame title={t("title")} {...(token ? { description: t("visitorBody") } : {})}>
        {token ? (
          <div className="grid gap-3">
            {next(t("signUp"), continueTo.bind(null, "signUp"), "primary")}
            {next(t("signIn"), continueTo.bind(null, "signIn"))}
          </div>
        ) : (
          <>
            <Alert tone="critical">{e("invitation_not_valid")}</Alert>
            {next(s("submit"), dismiss)}
          </>
        )}
      </AuthFrame>
    );
  }
  if (needsSecondFactor(session)) {
    return <AuthFrame title={t("title")} description={t("joinBody", { email: session.email })}>{next(t("continue"), continueTo.bind(null, "secondFactor"), "primary")}</AuthFrame>;
  }

  const offer = await previewInvitation(database(), session.identity, token);
  if (!offer) {
    return (
      <AuthFrame title={t("title")} description={t("joinBody", { email: session.email })}>
        <Alert tone="critical">{e("invitation_not_valid")}</Alert>
        <div className="grid gap-3">
          {next(e("goHome"), dismiss, "primary")}
          {next(t("switchAccount"), switchAccount)}
        </div>
      </AuthFrame>
    );
  }
  return (
    <AuthFrame title={t("joinTitle", { clinic: offer.clinic })} description={t("joinBody", { email: session.email })}>
      <div>
        <p className="text-table font-semibold">{t("role")}</p>
        <p className="break-words text-ink-2">{offer.role}, {offer.branch ?? o("allBranches")}</p>
      </div>
      <div className="grid gap-3">
        <JoinForm token={token} />
        {next(t("later"), dismiss, "quiet")}
      </div>
    </AuthFrame>
  );
}
