import { defineConfig, devices } from "@playwright/test";
import { fragile, invitationOnly } from "./e2e/fragile";

const executablePath = process.env.CHROMIUM_PATH;

export default defineConfig({
  testDir: "e2e",
  fullyParallel: true,
  workers: 4,
  forbidOnly: Boolean(process.env.CI),
  timeout: 30_000,
  use: { baseURL: "http://127.0.0.1:3000", trace: "on-first-retry", launchOptions: executablePath ? { executablePath } : {} },
  retries: process.env.CI ? 1 : 0,
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"], viewport: { width: 1440, height: 900 } } },
    { name: "phone", use: { ...devices["Desktop Chrome"], viewport: { width: 360, height: 740 }, hasTouch: true, isMobile: true }, testMatch: /screens|clinic|branches|members|roles/ },
  ],
  // The production build, not the development server: run `pnpm build` first.
  webServer: [
    { command: "next start --hostname 127.0.0.1 --port 3000", url: "http://127.0.0.1:3000/api/health", env: { ENABLE_COMPONENT_GALLERY: "1" }, reuseExistingServer: false },
    // The same build, reaching the database through a connection that failure.spec.ts can cut, and without a mail server. Its first page needs no database.
    { command: `next start --hostname 127.0.0.1 --port ${fragile.port}`, url: `${fragile.url}/sign-in`, env: { CLINIC_DATABASE_URL: fragile.databaseUrl, SMTP_URL: fragile.smtpUrl }, reuseExistingServer: false },
    { command: `next start --hostname 127.0.0.1 --port ${invitationOnly.port}`, url: `${invitationOnly.url}/api/health`, env: { SIGN_UP: "invitation" }, reuseExistingServer: false },
  ],
});
