import type { Locale } from "@clinic-os/domain";
import type messages from "../../messages/id.json";

// Makes a missing or misspelled message key a type error.
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
