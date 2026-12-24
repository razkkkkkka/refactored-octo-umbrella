import { locales, type Locale } from "@clinic-os/domain";
import { getRequestConfig } from "next-intl/server";
import { cookies } from "next/headers";

export const localeCookie = "locale";

export default getRequestConfig(async () => {
  const chosen = (await cookies()).get(localeCookie)?.value;
  const locale: Locale = locales.find((l) => l === chosen) ?? "id";
  return { locale, timeZone: "Asia/Jakarta", messages: (await import(`../../messages/${locale}.json`)).default };
});
