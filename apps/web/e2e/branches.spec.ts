import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, fits, join, newClinic, newPerson } from "./support";

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
const panel = (page: Page) => page.getByRole("dialog");

async function openBranches(page: Page, slug: string) {
  await page.goto(`/${slug}/branches`);
  await expect(page.getByRole("heading", { name: "Cabang", exact: true })).toBeVisible();
}

async function addBranch(page: Page, name: string, code: string) {
  await page.getByRole("button", { name: "Tambah cabang" }).click();
  await panel(page).getByLabel("Nama cabang").fill(name);
  await panel(page).getByLabel("Kode cabang").fill(code);
  await panel(page).getByRole("button", { name: "Tambah cabang" }).click();
  await expect(page.getByText(`Cabang ${name} ditambahkan.`)).toBeVisible();
  await expect(panel(page)).toBeHidden();
}

test("a branch can be added and edited, and appears on the clinic's home page", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  await page.getByRole("navigation").getByRole("link", { name: "Cabang" }).click();
  await expect(row(page, "Menteng")).toContainText("MAIN · WIB");
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);

  await page.getByRole("button", { name: "Tambah cabang" }).click();
  await expectAccessible(page, "[role=dialog]");
  const form = panel(page);
  await form.getByLabel("Nama cabang").fill("Kuta");
  await form.getByLabel("Kode cabang").fill("k");
  await form.getByLabel("Zona waktu").selectOption("Asia/Makassar");
  await form.getByLabel("Telepon").fill("123");
  await form.getByLabel("Alamat").fill("Jl. Pantai Kuta 1\nBali");
  await form.getByRole("button", { name: "Tambah cabang" }).click();
  await expect(form.getByLabel("Kode cabang")).toHaveAccessibleDescription(/2 sampai 8 huruf/);
  await expect(form.getByLabel("Telepon")).toHaveAccessibleDescription(/nomor lengkap/);
  await expectAccessible(page, "[role=dialog]");
  // Nothing typed is lost.
  await expect(form.getByLabel("Nama cabang")).toHaveValue("Kuta");
  await expect(form.getByLabel("Zona waktu")).toHaveValue("Asia/Makassar");
  await expect(form.getByLabel("Alamat")).toHaveValue("Jl. Pantai Kuta 1\nBali");
  await form.getByLabel("Kode cabang").fill("main");
  await form.getByLabel("Telepon").fill("0361 555 0101");
  await form.getByRole("button", { name: "Tambah cabang" }).click();
  await expect(form.getByLabel("Kode cabang")).toHaveAccessibleDescription(/sudah dipakai/);
  await form.getByLabel("Kode cabang").fill("kta");
  await form.getByRole("button", { name: "Tambah cabang" }).click();
  await expect(page.getByText("Cabang Kuta ditambahkan.")).toBeVisible();
  await expect(row(page, "Kuta")).toContainText("KTA · WITA (Bali, Makassar) · +623615550101");
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);

  await page.getByRole("button", { name: "Ubah Kuta" }).click();
  await expect(form.getByLabel("Alamat")).toHaveValue("Jl. Pantai Kuta 1\nBali");
  await form.getByLabel("Nama cabang").fill("Seminyak");
  await form.getByRole("button", { name: "Simpan" }).click();
  await expect(page.getByText("Cabang Seminyak disimpan.")).toBeVisible();
  await expect(row(page, "Seminyak")).toContainText("KTA");
  // Editing again right away starts from the saved state.
  await page.getByRole("button", { name: "Ubah Seminyak" }).click();
  await form.getByLabel("Telepon").fill("");
  await form.getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page)).toBeHidden();
  await expect(row(page, "Seminyak")).not.toContainText("+62");
  await page.goto(`/${slug}`);
  await expect(page.getByRole("cell", { name: "Seminyak" })).toBeVisible();
});

test("archiving and restoring work by keyboard, and the last active branch stays", async ({ page }) => {
  await newPerson(page);
  await openBranches(page, await newClinic(page));
  await addBranch(page, "Kemang", "KMG");
  await page.getByRole("button", { name: "Arsipkan Kemang" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Arsipkan cabang Kemang?" })).toBeVisible();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Arsipkan cabang" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Cabang Kemang diarsipkan.")).toBeVisible();
  await expect(row(page, "Kemang")).toBeHidden();
  // The button that was pressed is gone; the keyboard continues from the confirmation, not from the top of the page.
  await expect(page.locator(":focus")).toContainText("Cabang Kemang diarsipkan.");

  await page.getByRole("button", { name: "Arsipkan Menteng" }).click();
  await panel(page).getByRole("button", { name: "Arsipkan cabang" }).click();
  await expect(panel(page).getByRole("alert")).toContainText("minimal satu cabang aktif");
  await panel(page).getByRole("button", { name: "Batal" }).click();
  await expect(row(page, "Menteng")).toBeVisible();

  await page.getByRole("link", { name: "Diarsipkan" }).click();
  await page.getByRole("button", { name: "Pulihkan Kemang" }).click();
  await expect(page.getByText("Cabang Kemang aktif lagi.")).toBeVisible();
  await page.getByRole("link", { name: "Aktif", exact: true }).click();
  await expect(row(page, "Kemang")).toBeVisible();
});

test("loading, empty and no-results states", async ({ page }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  // Holds the page's data back; what the browser fetched in advance is already there.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/branches\?/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  await page.waitForLoadState("networkidle");
  await page.getByRole("navigation").getByRole("link", { name: "Cabang" }).click();
  await expect(page.locator("main .animate-pulse").first()).toBeVisible();
  expect(await fits(page)).toBe(true);
  release();
  await expect(row(page, "Menteng")).toBeVisible();
  await expect(page.locator("main .animate-pulse")).toHaveCount(0);

  await page.getByRole("link", { name: "Diarsipkan" }).click();
  await expect(page.getByRole("heading", { name: "Belum ada cabang yang diarsipkan" })).toBeVisible();
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "Lihat cabang aktif" }).click();
  await expect(page).toHaveURL(`/${slug}/branches`);

  await page.getByLabel("Cari nama atau kode").fill("mAi");
  await page.getByLabel("Cari nama atau kode").press("Enter");
  await expect(page).toHaveURL(/q=mAi/);
  await expect(row(page, "Menteng")).toBeVisible();
  await page.getByLabel("Cari nama atau kode").fill("Bandung");
  await page.getByRole("button", { name: "Cari" }).click();
  await expect(page.getByText("Tidak ada cabang aktif dengan nama atau kode “Bandung”.")).toBeVisible();
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
  await page.getByRole("link", { name: "Hapus pencarian" }).click();
  await expect(row(page, "Menteng")).toBeVisible();
  await expect(page.getByLabel("Cari nama atau kode")).toHaveValue("");
});

test("an outdated edit is refused, and a lost connection keeps what was typed", async ({ page, context }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const old = await context.newPage();
  await openBranches(old, slug);
  await openBranches(page, slug);
  await page.getByRole("button", { name: "Ubah Menteng" }).click();
  await panel(page).getByLabel("Nama cabang").fill("Cikini");
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(row(page, "Cikini")).toBeVisible();

  await old.getByRole("button", { name: "Ubah Menteng" }).click();
  await panel(old).getByLabel("Nama cabang").fill("Lama");
  await panel(old).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(old).getByRole("alert")).toContainText("Orang lain baru saja mengubah data ini");
  await expect(panel(old).getByLabel("Nama cabang")).toHaveValue("Lama");

  await page.getByRole("button", { name: "Ubah Cikini" }).click();
  await panel(page).getByLabel("Nama cabang").fill("Gondangdia");
  await panel(page).getByLabel("Alamat").fill("Jl. Srikaya 2");
  await context.setOffline(true);
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(panel(page).getByRole("alert")).toContainText("Terjadi kesalahan");
  await expect(panel(page).getByLabel("Alamat")).toHaveValue("Jl. Srikaya 2");
  await context.setOffline(false);
  await panel(page).getByRole("button", { name: "Simpan" }).click();
  await expect(row(page, "Gondangdia")).toContainText("Jl. Srikaya 2");
});

test("people without the permission are told so, and the server refuses them whatever the page shows", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const [colleague, stranger] = [await browser.newContext(), await browser.newContext()];
  const desk = await colleague.newPage();
  const email = await newPerson(desk);
  await newPerson(await stranger.newPage());
  await join(page.context(), slug, colleague, email, "receptionist");

  await desk.goto(`/${slug}/branches`);
  await expect(desk.getByRole("heading", { name: "Anda tidak punya akses ke halaman ini" })).toBeVisible();
  await expect(desk.getByRole("navigation").getByRole("link", { name: "Beranda" })).toBeVisible();
  await expect(desk.getByRole("link", { name: "Cabang" })).toHaveCount(0);
  await expectAccessible(desk);
  expect(await fits(desk)).toBe(true);
  const response = await stranger.pages()[0]!.goto(`/${slug}/branches`);
  expect(response!.status()).toBe(404);

  // The owner's page, but another person's session: calls the actions with this clinic's real identifiers.
  const as = async (other: typeof colleague) => {
    const cookies = await other.cookies();
    await page.context().clearCookies();
    await page.context().addCookies(cookies);
  };
  const owner = await page.context().cookies();
  for (const [button, submit] of [["Ubah Menteng", "Simpan"], ["Arsipkan Menteng", "Arsipkan cabang"]] as const) {
    await page.context().clearCookies();
    await page.context().addCookies(owner);
    await openBranches(page, slug);
    await page.getByRole("button", { name: button }).click();
    await as(colleague);
    await panel(page).getByRole("button", { name: submit }).click();
    await expect(panel(page).getByRole("alert")).toContainText("Anda tidak punya izin");
    await as(stranger);
    await panel(page).getByRole("button", { name: submit }).click();
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  }
  await page.context().clearCookies();
  await page.context().addCookies(owner);
  await openBranches(page, slug);
  await expect(row(page, "Menteng")).toBeVisible();
});
