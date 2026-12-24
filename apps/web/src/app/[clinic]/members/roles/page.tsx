import { listRoles, needsMembersRead, permissionKeys } from "@clinic-os/domain";
import { EmptyState } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { TeamTabs } from "@/features/members/team-tabs";
import { Roles } from "@/features/roles/roles";
import { database } from "@/server/database";
import { requireWorkspace } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("roles"))("title") });

export default async function Page({ params }: PageProps<"/[clinic]/members/roles">) {
  const { session, workspace } = await requireWorkspace((await params).clinic);
  if (!workspace.can("roles.manage")) {
    const b = await getTranslations("blocked");
    return <EmptyState title={b("permissionTitle")}>{b("permissionBody")}</EmptyState>;
  }
  const roles = await listRoles(database(), session.identity, workspace.id);
  const permissions = permissionKeys.map((key) => ({ key, held: workspace.can(key), needsMembersRead: needsMembersRead.includes(key) }));
  return (
    <Roles slug={workspace.slug} roles={roles} permissions={permissions}>
      <TeamTabs workspace={workspace} current="roles" />
    </Roles>
  );
}
