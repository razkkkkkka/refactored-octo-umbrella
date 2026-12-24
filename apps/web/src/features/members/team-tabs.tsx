import type { Workspace } from "@clinic-os/domain";
import { cn } from "@clinic-os/ui";
import Link from "next/link";
import { useTranslations } from "next-intl";
import type { View } from "./members";

/** The parts of the team pages that this person can use. A search stays when changing between the lists of people. */
export function TeamTabs({ workspace, current, search }: { workspace: Workspace; current: View | "roles"; search?: string }) {
  const t = useTranslations("members");
  const here = `/${workspace.slug}/members`;
  const list = (status?: View) => ({ pathname: here, query: { ...(status && { status }), ...(search && { q: search }) } });
  const tabs = [
    { key: "active", label: t("showActive"), href: list() },
    { key: "suspended", label: t("showSuspended"), href: list("suspended") },
    ...(workspace.canSomewhere("members.manage") ? [{ key: "invitations", label: t("showInvitations"), href: list("invitations") }] : []),
    ...(workspace.can("roles.manage") ? [{ key: "roles", label: t("showRoles"), href: `${here}/roles` }] : []),
  ];
  return (
    <nav aria-label={t("show")} className="flex gap-4 overflow-x-auto border-b border-line md:gap-6">
      {tabs.map(({ key, label, href }) => (
        <Link
          key={key}
          href={href}
          aria-current={key === current ? "page" : undefined}
          className={cn("-mb-px flex min-h-11 items-center border-b-2 border-transparent text-ink-2 hover:text-ink", key === current && "border-accent font-semibold text-ink")}
        >
          {label}
        </Link>
      ))}
    </nav>
  );
}
