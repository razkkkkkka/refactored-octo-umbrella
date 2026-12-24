import { timezones } from "@clinic-os/domain";
import { Card, CardTitle, PageHeader, Table, Td, Th } from "@clinic-os/ui";
import { getTranslations } from "next-intl/server";
import { requireWorkspace } from "@/server/session";

/** What is true about the clinic today. Grows into the dashboard as modules start to produce figures (Phase 2). */
export default async function Page({ params }: PageProps<"/[clinic]">) {
  const { workspace } = await requireWorkspace((await params).clinic);
  const [t, zone] = await Promise.all([getTranslations("overview"), getTranslations("timezones")]);
  const zoneName = (id: string) => {
    const known = timezones.find((z) => z === id);
    return known ? zone(known) : id;
  };
  return (
    <>
      <PageHeader title={t("title")} />
      <Card className="grid gap-4">
        <CardTitle>{t("branches")}</CardTitle>
        <Table label={t("branches")}>
          <thead>
            <tr><Th>{t("branch")}</Th><Th>{t("code")}</Th><Th>{t("timezone")}</Th></tr>
          </thead>
          <tbody>
            {workspace.branches.map((b) => (
              <tr key={b.id}><Td className="font-semibold">{b.name}</Td><Td>{b.code}</Td><Td>{zoneName(b.timezone)}</Td></tr>
            ))}
          </tbody>
        </Table>
      </Card>
      <Card className="grid gap-4">
        <CardTitle>{t("access")}</CardTitle>
        <ul className="grid gap-2">
          {workspace.access.map((a) => (
            <li key={`${a.role}:${a.branch}`}><span className="font-semibold">{a.role}</span>, {a.branch ?? t("allBranches")}</li>
          ))}
        </ul>
      </Card>
    </>
  );
}
