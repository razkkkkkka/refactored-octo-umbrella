import { listBranches, timezones } from "@clinic-os/domain";
import { Button, cn, EmptyState, Field, Input } from "@clinic-os/ui";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { getTranslations } from "next-intl/server";
import { Branches } from "@/features/branches/branches";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("branches"))("title") });

export default async function Page({ params, searchParams }: PageProps<"/[clinic]/branches">) {
  const { session, workspace } = await requireWorkspace((await params).clinic);
  if (!workspace.can("branches.manage")) {
    const b = await getTranslations("blocked");
    return <EmptyState title={b("permissionTitle")}>{b("permissionBody")}</EmptyState>;
  }
  const { status, q } = await searchParams;
  const archived = status === "archived";
  const search = typeof q === "string" ? q.trim() : "";
  const [branches, t] = await Promise.all([listBranches(database(), session.identity, workspace.id, { archived, search }), getTranslations("branches")]);

  const here = `/${workspace.slug}/branches`;
  const views = [[false, t("showActive")], [true, t("showArchived")]] as const;
  // A search stays when changing between active and archived.
  const query = (toArchived: boolean) => ({ ...(toArchived && { status: "archived" }), ...(search && { q: search }) });
  return (
    // A new view starts without the previous one's confirmation and search text.
    <Branches key={`${archived}:${search}`} slug={workspace.slug} branches={branches} timezones={timezones} archived={archived} search={search}>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <nav aria-label={t("show")} className="flex gap-6 border-b border-line">
          {views.map(([value, label]) => (
            <Link
              key={label}
              href={{ pathname: here, query: query(value) }}
              aria-current={value === archived ? "page" : undefined}
              className={cn("-mb-px flex min-h-11 items-center border-b-2 border-transparent text-ink-2 hover:text-ink", value === archived && "border-accent font-semibold text-ink")}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Form action={here} role="search" className="flex w-full items-end gap-2 md:w-auto">
          {archived ? <input type="hidden" name="status" value="archived" /> : null}
          <div className="min-w-0 flex-1 md:w-72">
            <Field label={t("search")}><Input type="search" name="q" autoComplete="off" maxLength={120} defaultValue={search} /></Field>
          </div>
          <Button type="submit" variant="secondary">{t("searchSubmit")}</Button>
        </Form>
      </div>
    </Branches>
  );
}
