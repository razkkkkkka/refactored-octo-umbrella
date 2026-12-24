import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, newPerson } from "./support";

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

for (const path of ["/sign-in", "/sign-up", "/forgot-password", "/reset-password", "/auth/confirm", "/auth/confirm?token_hash=0123456789abcdef0123&type=signup", "/no-such-page"]) {
  test(`${path} is accessible and fits`, async ({ page }) => {
    await page.goto(path);
    await expect(page.getByRole("heading").first()).toBeVisible();
    await expectAccessible(page);
    expect(await fits(page)).toBe(true);
  });
}

test("the account page is accessible and fits, including the two-factor steps", async ({ page }) => {
  await newPerson(page);
  await expectAccessible(page);
  await page.getByRole("button", { name: "Aktifkan" }).click();
  await expect(page.getByAltText("Kode QR untuk aplikasi autentikator")).toBeVisible();
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
});

test("components are accessible in light and dark", async ({ page }) => {
  await page.goto("/dev/components");
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
  for (const [open, role] of [["Open dialog", "dialog"], ["Open sheet", "dialog"], ["Open menu", "menu"]] as const) {
    await page.getByRole("button", { name: open }).focus();
    await page.keyboard.press("Enter");
    await expect(page.getByRole(role)).toBeVisible();
    await expectAccessible(page, `[role=${role}]`);
    await page.keyboard.press("Escape");
    await expect(page.getByRole(role)).toBeHidden();
    await expect(page.getByRole("button", { name: open })).toBeFocused();
  }
  await page.getByRole("switch", { name: "Dark" }).click();
  await expectAccessible(page);
});

test("sign-in works with the keyboard alone", async ({ page }) => {
  await page.goto("/sign-in");
  for (const name of ["Email", "Kata sandi"]) {
    await page.keyboard.press("Tab");
    await expect(page.getByLabel(name, { exact: true })).toBeFocused();
  }
  await page.keyboard.press("Enter");
  await expect(page.getByText("Periksa kembali isian yang ditandai.")).toBeVisible();
});
