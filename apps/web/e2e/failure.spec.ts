import { expect, test } from "@playwright/test";
import { databaseRoad, fragile } from "./fragile";
import { expectAccessible, fits, newClinic, newEmail, newPerson, panel } from "./support";

// Both tests use the one road to the database.
test.describe.configure({ mode: "serial" });

test("when the database cannot be reached, a page says so, keeps the navigation, and recovers", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const road = databaseRoad();
  await road.open();
  try {
    const visits = [["", "Cabang", "Menteng"], ["", "Tim", "Ayu Lestari"], ["/members", "Peran", "Resepsionis"]] as const;
    for (const [width, [from, link, content]] of visits.flatMap((visit) => [[360, visit], [1440, visit]] as const)) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${fragile.url}/${slug}${from}`);
      await expect(page.locator("main").getByText("Pemilik, semua cabang")).toBeVisible();
      await road.cut();
      await page.getByRole("navigation").getByRole("link", { name: link }).click();
      await expect(page.getByRole("heading", { name: "Halaman ini gagal dimuat" })).toBeVisible();
      await expect(page.getByText(/Kode referensi: \d+/)).toBeVisible();
      await expect(page.getByRole("navigation").getByRole("link", { name: "Beranda" })).toBeVisible();
      await expectAccessible(page);
      expect(await fits(page)).toBe(true);
      await road.open();
      await page.getByRole("button", { name: "Coba lagi" }).click();
      await expect(page.getByRole("heading", { name: content })).toBeVisible();
    }
  } finally {
    await road.cut();
  }
});

test("an invitation whose email fails is saved, and the person is told to resend it", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const email = newEmail();
  const road = databaseRoad();
  await road.open();
  try {
    await page.goto(`${fragile.url}/${slug}/members?status=invitations`);
    await page.getByRole("button", { name: "Undang anggota" }).click();
    await panel(page).getByLabel("Email").fill(email);
    await panel(page).getByLabel("Peran").selectOption({ label: "Terapis" });
    await panel(page).getByRole("button", { name: "Undang anggota" }).click();
    await expect(page.getByText("Undangan tersimpan, tetapi emailnya gagal dikirim.")).toBeVisible();
    await expect(page.getByRole("button", { name: `Kirim ulang ${email}` })).toBeVisible();
    await expectAccessible(page);
  } finally {
    await road.cut();
  }
});
