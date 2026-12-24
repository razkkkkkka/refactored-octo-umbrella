import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const config: NextConfig = {
  transpilePackages: ["@clinic-os/db", "@clinic-os/domain", "@clinic-os/ui"],
  serverExternalPackages: ["pg", "nodemailer"],
  poweredByHeader: false,
};

export default createNextIntlPlugin("./src/i18n/request.ts")(config);
