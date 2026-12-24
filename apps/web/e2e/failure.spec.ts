import { expect, test } from "@playwright/test";
import { databaseRoad, fragile } from "./fragile";
import { expectAccessible, fits, newClinic, newPerson } from "./support";

test("when the database cannot be reached, a page says so, keeps the navigation, and recovers", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const road = databaseRoad();
  await road.open();
  try {
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: 800 });
      await page.goto(`${fragile.url}/${slug}`);
      await expect(page.getByRole("cell", { name: "Menteng" })).toBeVisible();
      await road.cut();
      await page.getByRole("navigation").getByRole("link", { name: "Cabang" }).click();
      await expect(page.getByRole("heading", { name: "Halaman ini gagal dimuat" })).toBeVisible();
      await expect(page.getByText(/Kode referensi: \d+/)).toBeVisible();
      await expect(page.getByRole("navigation").getByRole("link", { name: "Cabang" })).toBeVisible();
      await expectAccessible(page);
      expect(await fits(page)).toBe(true);
      await road.open();
      await page.getByRole("button", { name: "Coba lagi" }).click();
      await expect(page.getByRole("heading", { name: "Menteng" })).toBeVisible();
    }
  } finally {
    await road.cut();
  }
});
