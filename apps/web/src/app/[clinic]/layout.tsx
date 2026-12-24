import { listMyOrganizations } from "@clinic-os/domain";
import { EmptyState } from "@clinic-os/ui";
import type { Metadata } from "next";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { AccountMenu, ClinicMenu } from "@/features/shell/menus";
import { Navigation, type NavigationItem } from "@/features/shell/navigation";
import { TextLink } from "@/features/text-link";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";

export async function generateMetadata({ params }: LayoutProps<"/[clinic]">): Promise<Metadata> {
  const { workspace } = await requireWorkspace((await params).clinic);
  // The clinic's name in every tab, for people who have two clinics open.
  return { title: { default: workspace.name, template: `%s · ${workspace.name}` } };
}

export default async function ClinicLayout({ params, children }: LayoutProps<"/[clinic]">) {
  const { session, workspace } = await requireWorkspace((await params).clinic);
  const [clinics, c, b] = await Promise.all([listMyOrganizations(database(), session.identity), getTranslations("common"), getTranslations("blocked")]);
  // An item appears when its module works and this person can use it.
  const items: NavigationItem[] = [
    { key: "overview", segment: null },
    ...(workspace.can("branches.manage") ? [{ key: "branches", segment: "branches" } as const] : []),
    ...(workspace.canSomewhere("members.read") ? [{ key: "members", segment: "members" } as const] : []),
    ...(workspace.can("organization.manage") ? [{ key: "settings", segment: "settings" } as const] : []),
  ];
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[76px_minmax(0,1fr)] wide:grid-cols-[248px_minmax(0,1fr)]">
      <div className="border-line bg-sunken md:border-r">
        <div className="md:sticky md:top-0 md:grid md:gap-6 md:p-4">
          <Link href={`/${workspace.slug}`} aria-label={c("appName")} className="hidden min-h-9 items-center font-display text-section md:flex md:max-wide:justify-center">
            <span aria-hidden className="wide:hidden">BC</span>
            <span aria-hidden className="hidden wide:inline">{c("appName")}</span>
          </Link>
          {workspace.secondFactorRequired ? null : <Navigation slug={workspace.slug} items={items} />}
        </div>
      </div>
      <div className="min-w-0 max-md:pb-20">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-surface px-2 py-2 md:px-6">
          <ClinicMenu current={{ slug: workspace.slug, name: workspace.name }} clinics={clinics} />
          <AccountMenu name={session.account.fullName || session.email} />
        </header>
        <main className="grid gap-6 px-4 py-6 md:p-8">
          {workspace.secondFactorRequired ? (
            <EmptyState title={b("mfaTitle")} action={<TextLink href="/account">{b("mfaAction")}</TextLink>}>{b("mfaBody")}</EmptyState>
          ) : workspace.withoutAccess ? (
            <EmptyState title={b("restingTitle")}>{b("restingBody")}</EmptyState>
          ) : (
            children
          )}
        </main>
      </div>
    </div>
  );
}
