import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, newClinic, newPerson } from "./support";

const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
const clinicMenu = (page: Page) => page.getByRole("button", { name: /^Ganti klinik/ });

test("creating a clinic opens it, and signing in later leads straight to it", async ({ page }) => {
  await newPerson(page);
  await page.goto("/");
  await expect(page).toHaveURL(/\/onboarding/);
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);

  await page.getByLabel("Nama klinik").fill("Klinik Ayu & Rekan");
  await expect(page.getByLabel("Alamat halaman")).toHaveValue("klinik-ayu-rekan");
  const slug = await newClinic(page);
  await expect(page.getByRole("cell", { name: "Menteng" })).toBeVisible();
  await expect(page.getByRole("cell", { name: /^WIB/ })).toBeVisible();
  await expect(page.getByText("Pemilik, semua cabang")).toBeVisible();
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
  await page.goto("/");
  await expect(page).toHaveURL(`/${slug}`);
});

test("an address in use is explained, and nothing typed is lost", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  await page.goto("/onboarding");
  await page.getByLabel("Nama klinik").fill("Klinik Lain");
  await page.getByLabel("Alamat halaman").fill(slug);
  await page.getByLabel("Nama cabang pertama").fill("Kuta");
  await page.getByLabel("Zona waktu cabang").selectOption("Asia/Makassar");
  await page.getByRole("button", { name: "Buat klinik" }).click();
  await expect(page.getByLabel("Alamat halaman")).toHaveAccessibleDescription(/sudah dipakai/);
  await expect(page.getByLabel("Nama klinik")).toHaveValue("Klinik Lain");
  await expect(page.getByLabel("Nama cabang pertama")).toHaveValue("Kuta");
  await expect(page.getByLabel("Zona waktu cabang")).toHaveValue("Asia/Makassar");
});

test("two clinics in two tabs stay separate", async ({ page, context }) => {
  await newPerson(page);
  const first = await newClinic(page, "Klinik Satu");
  const second = await newClinic(page, "Klinik Dua");
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Pilih klinik" })).toBeVisible();
  await expectAccessible(page);

  const tab = await context.newPage();
  await tab.goto(`/${first}/settings`);
  await page.goto(`/${second}/settings`);
  await tab.getByLabel("Nama klinik").fill("Satu Baru");
  await tab.getByRole("button", { name: "Simpan" }).click();
  await expect(tab.getByText("Perubahan disimpan.")).toBeVisible();
  await expect(clinicMenu(tab)).toHaveText("Satu Baru");
  await page.reload();
  await expect(page.getByLabel("Nama klinik")).toHaveValue("Klinik Dua");

  await clinicMenu(page).click();
  await page.getByRole("menuitem", { name: "Satu Baru" }).click();
  await expect(page).toHaveURL(`/${first}`);
  await expect(clinicMenu(page)).toHaveText("Satu Baru");
});

test("another person's clinic looks exactly like one that does not exist", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const stranger = await (await browser.newContext()).newPage();
  await newPerson(stranger);
  for (const path of [`/${slug}`, `/${slug}/settings`, "/klinik-yang-tidak-ada", `/${slug}/tidak-ada`]) {
    const response = await stranger.goto(path);
    expect(response!.status(), path).toBe(404);
    await expect(stranger.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
    expect(await stranger.content()).not.toContain("Klinik Ayu");
  }
});

test("a change based on an outdated page is refused instead of overwriting the newer one", async ({ page, context }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const old = await context.newPage();
  await old.goto(`/${slug}/settings`);
  await page.goto(`/${slug}/settings`);
  await page.getByLabel("Nama klinik").fill("Nama Terbaru");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Perubahan disimpan.")).toBeVisible();
  // Saving twice in a row from the same page is not a conflict.
  await page.getByLabel("Nama klinik").fill("Nama Terbaru 2");
  await page.getByRole("button", { name: "Simpan" }).click();
  await expect(clinicMenu(page)).toHaveText("Nama Terbaru 2");

  for (let i = 0; i < 2; i++) {
    await old.getByLabel("Nama klinik").fill("Nama Lama");
    await old.getByRole("button", { name: "Simpan" }).click();
    await expect(old.getByText("Orang lain baru saja mengubah data ini")).toBeVisible();
  }
  await expect(old.getByLabel("Nama klinik")).toHaveValue("Nama Lama");
  await page.reload();
  await expect(page.getByLabel("Nama klinik")).toHaveValue("Nama Terbaru 2");
});

test("the menus work by keyboard, and signing out ends the session", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  await page.getByRole("link", { name: "Pengaturan" }).click();
  await expect(page.getByRole("heading", { name: "Pengaturan klinik" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Pengaturan" })).toHaveAttribute("aria-current", "page");
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
  await page.getByRole("button", { name: "Menu akun" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("menuitem", { name: "Akun Anda" })).toBeFocused();
  await expectAccessible(page, "[role=menu]");
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL(/\/sign-in/);
  await page.goto(`/${slug}`);
  await expect(page).toHaveURL(/\/sign-in/);
});

test("the navigation never covers the page, at any width", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  for (const [width, labels] of [[768, false], [1099, false], [1100, true], [1440, true]] as const) {
    await page.setViewportSize({ width, height: 800 });
    await page.goto(`/${slug}`);
    const content = (await page.getByRole("banner").boundingBox())!;
    for (const text of [page.getByRole("navigation").getByText("Pengaturan"), page.getByRole("navigation").getByRole("link", { name: "Pengaturan" })]) {
      const box = (await text.boundingBox())!;
      expect(box.x + box.width, `${width}px`).toBeLessThanOrEqual(content.x);
    }
    expect((await page.getByRole("navigation").getByText("Pengaturan").boundingBox())!.width > 10, `${width}px shows words`).toBe(labels);
    expect(await fits(page)).toBe(true);
  }
});
