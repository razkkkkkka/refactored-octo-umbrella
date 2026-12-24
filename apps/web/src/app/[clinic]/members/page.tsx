import { listGrantableRoles, listInvitations, listMembers } from "@clinic-os/domain";
import { Button, cn, EmptyState, Field, Input } from "@clinic-os/ui";
import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getTranslations } from "next-intl/server";
import { Members, type View } from "@/features/members/members";
import { TextLink } from "@/features/text-link";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("members"))("title") });

export default async function Page({ params, searchParams }: PageProps<"/[clinic]/members">) {
  const { session, workspace } = await requireWorkspace((await params).clinic);
  const { status, q, after: position } = await searchParams;
  const view: View = status === "suspended" || status === "invitations" ? status : "active";
  const manages = workspace.canSomewhere("members.manage");
  if (!workspace.canSomewhere("members.read") || (view === "invitations" && !manages)) {
    const b = await getTranslations("blocked");
    return <EmptyState title={b("permissionTitle")}>{b("permissionBody")}</EmptyState>;
  }
  const search = typeof q === "string" ? q.trim() : "";
  const after = typeof position === "string" ? position : undefined;
  const [db, who, id] = [database(), session.identity, workspace.id];
  const nothing = { items: [], next: null };
  const [members, invitations, options, t] = await Promise.all([
    view === "invitations" ? nothing : listMembers(db, who, id, { status: view, search, after }),
    view === "invitations" ? listInvitations(db, who, id, { search, after }) : nothing,
    manages ? listGrantableRoles(db, who, id) : [],
    getTranslations("members"),
  ]);

  const here = `/${workspace.slug}/members`;
  // A search stays when changing between the lists.
  const query = (to: View, from?: string) => ({ ...(to !== "active" && { status: to }), ...(search && { q: search }), ...(from && { after: from }) });
  // The rows of a later page can move elsewhere, for example by suspending the last one.
  if (after && !members.items.length && !invitations.items.length) redirect(`${here}?${new URLSearchParams(query(view))}`);
  const views: [View, string][] = [["active", t("showActive")], ["suspended", t("showSuspended")]];
  if (manages) views.push(["invitations", t("showInvitations")]);
  const next = members.next ?? invitations.next;
  return (
    // A new view starts without the previous one's confirmation and search text.
    <Members
      key={`${view}:${search}:${after}`}
      slug={workspace.slug}
      view={view}
      members={members.items}
      invitations={invitations.items}
      options={options}
      search={search}
      pages={
        after || next ? (
          <div className="flex flex-wrap justify-between gap-4">
            {after ? <TextLink href={{ pathname: here, query: query(view) }}>{t("firstPage")}</TextLink> : <span />}
            {next ? <TextLink href={{ pathname: here, query: query(view, next) }}>{t("nextPage")}</TextLink> : null}
          </div>
        ) : null
      }
    >
      <div className="flex flex-wrap items-end justify-between gap-4">
        <nav aria-label={t("show")} className="flex gap-6 overflow-x-auto border-b border-line">
          {views.map(([value, label]) => (
            <Link
              key={value}
              href={{ pathname: here, query: query(value) }}
              aria-current={value === view ? "page" : undefined}
              className={cn("-mb-px flex min-h-11 items-center border-b-2 border-transparent text-ink-2 hover:text-ink", value === view && "border-accent font-semibold text-ink")}
            >
              {label}
            </Link>
          ))}
        </nav>
        <Form action={here} role="search" className="flex w-full items-end gap-2 md:w-auto">
          {view === "active" ? null : <input type="hidden" name="status" value={view} />}
          <div className="min-w-0 flex-1 md:w-72">
            <Field label={t(view === "invitations" ? "searchEmail" : manages ? "searchWithEmail" : "search")}>
              <Input type="search" name="q" autoComplete="off" maxLength={254} defaultValue={search} />
            </Field>
          </div>
          <Button type="submit" variant="secondary">{t("searchSubmit")}</Button>
        </Form>
      </div>
    </Members>
  );
}
