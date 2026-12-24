import type { Timezone } from "@clinic-os/domain";
import type { useTranslations } from "next-intl";

/** The local name of a time zone we offer, or its identifier for any other. */
export const zoneName = (t: ReturnType<typeof useTranslations<"timezones">>, id: string) => (t.has(id as Timezone) ? t(id as Timezone) : id);
