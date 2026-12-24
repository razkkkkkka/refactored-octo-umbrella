import { Card, CardTitle, EmptyState, PageHeader } from "@clinic-os/ui";
import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ClinicDetailsForm } from "@/features/clinic/forms";
import { requireWorkspace } from "@/server/session";

export const generateMetadata = async (): Promise<Metadata> => ({ title: (await getTranslations("settings"))("title") });

export default async function Page({ params }: PageProps<"/[clinic]/settings">) {
  const { workspace } = await requireWorkspace((await params).clinic);
  if (!workspace.can("organization.manage")) {
    const b = await getTranslations("blocked");
    return <EmptyState title={b("permissionTitle")}>{b("permissionBody")}</EmptyState>;
  }
  const t = await getTranslations("settings");
  return (
    <div className="grid w-full max-w-[720px] gap-6">
      <PageHeader title={t("title")} />
      <Card className="grid gap-5">
        <CardTitle>{t("details")}</CardTitle>
        <div>
          <p className="text-table font-semibold">{t("address")}</p>
          <p className="break-words text-ink-2">/{workspace.slug}</p>
        </div>
        <ClinicDetailsForm slug={workspace.slug} name={workspace.name} version={workspace.version} />
      </Card>
    </div>
  );
}
