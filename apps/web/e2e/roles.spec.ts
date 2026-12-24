import { expect, test, type Page } from "@playwright/test";
import { expectAccessible, fits, invitationLink, invite, join, newClinic, newColleague, newEmail, newPerson, panel, row, actAs, type Cookies } from "./support";

const box = (page: Page, name: string) => panel(page).getByRole("checkbox", { name });
const ready = async (page: Page) => {
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
};

async function openRoles(page: Page, slug: string) {
  await page.goto(`/${slug}/members/roles`);
  await expect(page.getByRole("heading", { name: "Peran", exact: true })).toBeVisible();
}

async function createRole(page: Page, name: string, ...permissions: string[]) {
  await page.getByRole("button", { name: "Buat peran" }).click();
  await panel(page).getByLabel("Nama peran").fill(name);
  for (const permission of permissions) await box(page, permission).check();
  await panel(page).getByRole("button", { name: "Buat peran" }).click();
  await expect(page.getByText(`Peran ${name} dibuat.`)).toBeVisible();
}

test("a role can be created, handed out, changed and, once unused, deleted", async ({ page, browser }) => {
  test.slow();
  await newPerson(page);
  const slug = await newClinic(page);
  await page.getByRole("navigation").getByRole("link", { name: "Tim" }).click();
  await page.getByRole("link", { name: "Peran", exact: true }).click();
  await expect(row(page, "Pemilik")).toContainText("Semua izin. Peran ini tidak bisa diubah.");
  await expect(row(page, "Pemilik")).toContainText("Peran Anda");
  await expect(row(page, "Pemilik").getByRole("button")).toHaveCount(0);
  await expect(row(page, "Manajer")).toContainText("Melihat tim · Mengundang, menangguhkan, dan mengatur peran anggota");
  await expect(row(page, "Manajer")).toContainText("Anggota: 0");
  // A starting role can be changed, not deleted.
  await expect(row(page, "Manajer").getByRole("button")).toHaveText(["Ubah"]);
  await ready(page);

  await page.getByRole("button", { name: "Buat peran" }).click();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Buat peran" }).click();
  await expect(panel(page).getByLabel("Nama peran")).toHaveAccessibleDescription(/Wajib diisi/);
  await expect(panel(page).getByRole("group", { name: "Tim" })).toHaveAccessibleDescription(/Pilih minimal satu izin/);
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByLabel("Nama peran").fill("resepsionis");
  await box(page, "Membuat peran").check();
  // Seeing the team comes with managing roles, and stays as long as that is chosen.
  await expect(box(page, "Melihat tim")).toBeChecked();
  await expect(box(page, "Melihat tim")).toBeDisabled();
  await expect(box(page, "Melihat tim")).toHaveAccessibleDescription("Dibutuhkan oleh izin lain yang dipilih");
  await box(page, "Membuat peran").uncheck();
  await expect(box(page, "Melihat tim")).toBeEnabled();
  await panel(page).getByRole("button", { name: "Buat peran" }).click();
  await expect(panel(page).getByLabel("Nama peran")).toHaveAccessibleDescription(/sudah memakai nama ini/);
  // A refused form still shows what it holds.
  await expect(panel(page).getByLabel("Nama peran")).toHaveValue("resepsionis");
  await expect(box(page, "Melihat tim")).toBeChecked();
  await panel(page).getByLabel("Nama peran").fill("Kasir");
  await panel(page).getByRole("button", { name: "Buat peran" }).click();
  await expect(page.getByText("Peran Kasir dibuat.")).toBeVisible();
  await expect(row(page, "Kasir")).toContainText("Melihat tim");

  const guest = await newColleague(browser, "Budi Santoso");
  await join(page.context(), slug, guest.context, guest.email, "Kasir");
  const late = newEmail();
  await invite(page, slug, late, "Kasir");
  await guest.page.goto(`/${slug}/branches`);
  await expect(guest.page.getByRole("heading", { name: "Anda tidak punya akses ke halaman ini" })).toBeVisible();
  const old = await page.context().newPage();
  await openRoles(old, slug);
  await openRoles(page, slug);
  await expect(row(page, "Kasir")).toContainText("Anggota: 1 · Undangan terbuka: 1");
  await page.getByRole("button", { name: "Ubah Kasir" }).click();
  await expect(panel(page)).toContainText("Perubahan langsung berlaku untuk semua yang punya peran ini.");
  await panel(page).getByLabel("Nama peran").fill("Kasir utama");
  await box(page, "Menambah, mengubah, dan mengarsipkan cabang").check();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(page.getByText("Peran Kasir utama disimpan.")).toBeVisible();
  await guest.page.reload();
  await expect(guest.page.getByRole("button", { name: "Tambah cabang" })).toBeVisible();

  await old.getByRole("button", { name: "Ubah Kasir" }).click();
  await panel(old).getByRole("button", { name: "Simpan peran" }).click();
  await expect(panel(old).getByRole("alert")).toContainText("Orang lain baru saja mengubah data ini");

  // In use: the page says by whom, and offers nothing that would be refused.
  await page.getByRole("button", { name: "Hapus Kasir utama" }).click();
  await expect(panel(page)).toContainText("Anggota: 1. Undangan terbuka: 1.");
  await expect(panel(page).getByRole("button", { name: "Hapus peran" })).toHaveCount(0);
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Kembali" }).click();

  await page.goto(`/${slug}/members`);
  await page.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
  await panel(page).getByLabel("Peran", { exact: true }).selectOption({ label: "Terapis" });
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(page.getByText("Peran Budi Santoso disimpan.")).toBeVisible();
  await page.getByRole("link", { name: "Undangan", exact: true }).click();
  await page.getByRole("button", { name: `Batalkan ${late}` }).click();
  await panel(page).getByRole("button", { name: "Batalkan undangan" }).click();
  await expect(page.getByText(`Undangan untuk ${late} dibatalkan.`)).toBeVisible();
  await page.getByRole("link", { name: "Peran", exact: true }).click();
  // The accepted and the cancelled invitation do not stand in the way. By keyboard this time.
  await page.getByRole("button", { name: "Hapus Kasir utama" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Hapus peran Kasir utama?" })).toBeVisible();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Hapus peran" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus")).toContainText("Peran Kasir utama dihapus.");
  await expect(row(page, "Kasir utama")).toHaveCount(0);
  await ready(page);
});

test("an open invitation gives what its role allows when it is accepted", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await invite(page, slug, guest.email, "Resepsionis");
  await openRoles(page, slug);
  await page.getByRole("button", { name: "Ubah Resepsionis" }).click();
  await box(page, "Mengubah data klinik").check();
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(page.getByText("Peran Resepsionis disimpan.")).toBeVisible();
  await guest.page.goto(await invitationLink(guest.email));
  await guest.page.getByRole("button", { name: "Gabung" }).click();
  await expect(guest.page).toHaveURL(`/${slug}`);
  await guest.page.goto(`/${slug}/settings`);
  await expect(guest.page.getByRole("heading", { name: "Pengaturan klinik" })).toBeVisible();
});

test("people cannot change their own role, or give and take what they do not have", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  await openRoles(page, slug);
  await createRole(page, "Pengelola peran", "Membuat peran");
  const editor = await newColleague(browser, "Citra Dewi");
  await join(page.context(), slug, editor.context, editor.email, "Pengelola peran");
  await editor.page.goto(`/${slug}/members`);
  await editor.page.getByRole("link", { name: "Peran", exact: true }).click();
  await expect(row(editor.page, "Pengelola peran")).toContainText("Hanya orang lain yang bisa mengubah peran Anda.");
  await expect(row(editor.page, "Pengelola peran").getByRole("button", { name: /^Ubah/ })).toHaveCount(0);
  await expect(row(editor.page, "Pemilik").getByRole("button")).toHaveCount(0);
  await ready(editor.page);
  await editor.page.getByRole("button", { name: "Ubah Manajer" }).click();
  // Held by the role but not by the editor: shown, and fixed.
  await expect(box(editor.page, "Mengundang")).toBeChecked();
  await expect(box(editor.page, "Mengundang")).toBeDisabled();
  await expect(box(editor.page, "Mengundang")).toHaveAccessibleDescription("Di luar akses Anda");
  await expect(box(editor.page, "Mengubah data klinik")).toBeDisabled();
  await expectAccessible(editor.page, "[role=dialog]");
  await box(editor.page, "Membuat peran").check();
  await panel(editor.page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(editor.page.getByText("Peran Manajer disimpan.")).toBeVisible();
  await expect(row(editor.page, "Manajer")).toContainText("Mengundang, menangguhkan, dan mengatur peran anggota · Membuat peran dan mengatur izinnya");
});

test("loading and no-permission states", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await join(page.context(), slug, guest.context, guest.email, "Manajer");
  await page.goto(`/${slug}/members`);
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/members\/roles\?/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  await page.waitForLoadState("networkidle");
  await page.getByRole("link", { name: "Peran", exact: true }).click();
  await expect(page.locator("main .animate-pulse").first()).toBeVisible();
  expect(await fits(page)).toBe(true);
  release();
  await expect(row(page, "Resepsionis")).toBeVisible();
  await expect(page.locator("main .animate-pulse")).toHaveCount(0);

  await guest.page.goto(`/${slug}/members`);
  await expect(row(guest.page, "Ayu Lestari")).toBeVisible();
  await expect(guest.page.getByRole("link", { name: "Peran", exact: true })).toHaveCount(0);
  await guest.page.goto(`/${slug}/members/roles`);
  await expect(guest.page.getByRole("heading", { name: "Anda tidak punya akses ke halaman ini" })).toBeVisible();
  await ready(guest.page);
});

test("the server refuses what a person may not do, whatever the page offers", async ({ page, browser }) => {
  test.slow();
  await newPerson(page);
  const slug = await newClinic(page);
  await openRoles(page, slug);
  await createRole(page, "Kasir", "Melihat tim");
  const [boss, manager, stranger] = [await newColleague(browser, "Citra Dewi"), await newColleague(browser, "Budi Santoso"), await newColleague(browser, "Orang Lain")];
  await join(page.context(), slug, boss.context, boss.email, "Admin");
  await join(page.context(), slug, manager.context, manager.email, "Manajer");
  const owner = await page.context().cookies();
  const [ofBoss, ofManager, ofStranger] = [await boss.context.cookies(), await manager.context.cookies(), await stranger.context.cookies()];
  const saveRole = () => panel(page).getByRole("button", { name: "Simpan peran" }).click();
  const attempts: { prepare: () => Promise<void>; submit: () => Promise<void>; refusals: [Cookies, string][] }[] = [
    {
      prepare: async () => {
        await page.getByRole("button", { name: "Buat peran" }).click();
        await panel(page).getByLabel("Nama peran").fill("Baru");
        await box(page, "Melihat tim").check();
      },
      submit: () => panel(page).getByRole("button", { name: "Buat peran" }).click(),
      refusals: [[ofManager, "Anda tidak punya izin"]],
    },
    {
      // The admin's own role, which only the owner's page offers to change.
      prepare: async () => {
        await page.getByRole("button", { name: "Ubah Admin" }).click();
        await panel(page).getByLabel("Nama peran").fill("Bos");
      },
      submit: saveRole,
      refusals: [[ofManager, "Anda tidak punya izin"], [ofBoss, "Anda tidak bisa mengubah peran yang Anda miliki sendiri"]],
    },
    {
      prepare: () => page.getByRole("button", { name: "Hapus Kasir" }).click(),
      submit: () => panel(page).getByRole("button", { name: "Hapus peran" }).click(),
      refusals: [[ofManager, "Anda tidak punya izin"]],
    },
  ];
  for (const { prepare, submit, refusals } of attempts) {
    await actAs(page, owner);
    await openRoles(page, slug);
    await prepare();
    for (const [cookies, refusal] of refusals) {
      await actAs(page, cookies);
      await submit();
      await expect(panel(page).getByRole("alert")).toContainText(refusal);
    }
    await actAs(page, ofStranger);
    await submit();
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  }
  await actAs(page, owner);
  await openRoles(page, slug);
  await expect(page.getByRole("list", { name: "Peran" }).getByRole("listitem")).toHaveCount(8);
  await expect(row(page, "Admin")).toBeVisible();
});
