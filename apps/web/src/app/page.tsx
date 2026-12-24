import { listMyOrganizations } from "@clinic-os/domain";
import { Card } from "@clinic-os/ui";
import { ChevronRight } from "lucide-react";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { redirect } from "next/navigation";
import { PlainHeader } from "@/features/shell/plain-header";
import { TextLink } from "@/features/text-link";
import { database } from "@/server/database";
import { keptInvitation } from "@/server/invitation";
import { requireSession } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("clinics"))("title") });

/** Leads to an invitation opened before signing in, or to the person's clinic. Asks only when there is more than one. */
export default async function Page() {
  const { identity } = await requireSession();
  if (await keptInvitation()) redirect("/invite");
  const [clinics, t] = await Promise.all([listMyOrganizations(database(), identity), getTranslations("clinics")]);
  if (clinics.length === 0) redirect("/onboarding");
  if (clinics.length === 1) redirect(`/${clinics[0]!.slug}`);
  return (
    <>
      <PlainHeader />
      <main className="mx-auto grid max-w-md gap-6 px-4 py-8">
        <h1 className="font-display text-title">{t("title")}</h1>
        <Card className="p-0 md:p-0">
          <ul className="divide-y divide-line">
            {clinics.map((c) => (
              <li key={c.slug}>
                <Link href={`/${c.slug}`} className="flex min-h-14 items-center justify-between gap-3 px-5 py-3 font-semibold hover:bg-sunken">
                  <span className="min-w-0 break-words">{c.name}</span>
                  <ChevronRight aria-hidden className="size-4 shrink-0 text-ink-2" />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
        <TextLink href="/onboarding" className="justify-self-start">{t("create")}</TextLink>
      </main>
    </>
  );
}
