import { expect, test, type Browser, type BrowserContext, type Page } from "@playwright/test";
import { expectAccessible, fits, invitationLink, invite, join, newClinic, newEmail, newPerson, panel, readMail } from "./support";

const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });
const roleGroup = (page: Page, number: number) => panel(page).getByRole("group", { name: `Peran ${number}` });
const ready = async (page: Page) => {
  await expectAccessible(page);
  expect(await fits(page)).toBe(true);
};

async function openTeam(page: Page, slug: string, status = "") {
  await page.goto(`/${slug}/members${status && `?status=${status}`}`);
  await expect(page.getByRole("heading", { name: "Tim", exact: true })).toBeVisible();
}

async function newColleague(browser: Browser, name: string) {
  const page = await (await browser.newContext()).newPage();
  return { page, context: page.context(), email: await newPerson(page, name) };
}

test("inviting someone, who joins with the link in the email", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page, "Klinik <Ayu> & Rekan");
  const guest = await newColleague(browser, "Budi Santoso");
  await page.getByRole("navigation").getByRole("link", { name: "Tim" }).click();
  await expect(row(page, "Ayu Lestari")).toContainText("Pemilik, semua cabang");
  await expect(row(page, "Ayu Lestari")).toContainText("Anda");
  await expect(row(page, "Ayu Lestari").getByRole("button")).toHaveCount(0);
  await ready(page);

  await page.getByRole("button", { name: "Undang anggota" }).click();
  const form = panel(page);
  await expectAccessible(page, "[role=dialog]");
  await form.getByLabel("Email").fill("budi@");
  await form.getByRole("button", { name: "Undang anggota" }).click();
  await expect(form.getByLabel("Email")).toHaveAccessibleDescription(/alamat email lengkap/);
  await expect(form.getByLabel("Peran")).toHaveAccessibleDescription(/Wajib diisi/);
  await expectAccessible(page, "[role=dialog]");
  await form.getByLabel("Peran").selectOption({ label: "Resepsionis" });
  await form.getByLabel("Berlaku di").selectOption({ label: "Menteng" });
  await form.getByRole("button", { name: "Undang anggota" }).click();
  // A refused form still shows what it holds.
  await expect(form.getByLabel("Peran")).not.toHaveAccessibleDescription(/Wajib diisi/);
  await expect(form.getByLabel("Email")).toHaveValue("budi@");
  await expect(form.getByLabel("Peran").locator("option:checked")).toHaveText("Resepsionis");
  await expect(form.getByLabel("Berlaku di").locator("option:checked")).toHaveText("Menteng");
  await form.getByLabel("Email").fill(guest.email);
  await form.getByRole("button", { name: "Undang anggota" }).click();
  await expect(page.getByText(`Undangan dikirim ke ${guest.email}.`)).toBeVisible();

  await page.getByRole("link", { name: "Undangan" }).click();
  await expect(row(page, guest.email)).toContainText("Resepsionis, Menteng");
  await expect(row(page, guest.email)).toContainText("Diundang oleh Ayu Lestari · berlaku sampai");
  await ready(page);

  const mail = await readMail(guest.email, /^Undangan bergabung dengan Klinik <Ayu> & Rekan$/);
  expect(mail.HTML).toContain("Klinik &#60;Ayu&#62; &#38; Rekan");
  await guest.page.goto(await invitationLink(guest.email));
  await expect(guest.page.getByRole("heading", { name: "Bergabung dengan Klinik <Ayu> & Rekan" })).toBeVisible();
  await expect(guest.page.getByText("Resepsionis, Menteng")).toBeVisible();
  await ready(guest.page);
  await guest.page.getByRole("button", { name: "Gabung" }).click();
  await expect(guest.page).toHaveURL(`/${slug}`);
  await expect(guest.page.getByText("Resepsionis, Menteng")).toBeVisible();
  await page.getByRole("link", { name: "Aktif", exact: true }).click();
  await expect(row(page, "Budi Santoso")).toContainText(guest.email);
  // A colleague who does not manage members sees the team, without addresses and buttons.
  await guest.page.getByRole("navigation").getByRole("link", { name: "Tim" }).click();
  await expect(row(guest.page, "Ayu Lestari")).toBeVisible();
  await expect(guest.page.getByText("@example.test")).toHaveCount(0);
  await expect(guest.page.locator("main").getByRole("button")).toHaveText(["Cari"]);
  await expect(guest.page.getByRole("link", { name: "Undangan" })).toHaveCount(0);
});

test("roles can be added, changed and removed, and count from the next request", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await join(page.context(), slug, guest.context, guest.email, "Resepsionis");
  const old = await page.context().newPage();
  await openTeam(old, slug);
  await openTeam(page, slug);
  await page.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
  await roleGroup(page, 1).getByLabel("Berlaku di").selectOption({ label: "Menteng" });
  await panel(page).getByRole("button", { name: "Tambah peran" }).click();
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(roleGroup(page, 2).getByLabel("Peran", { exact: true })).toHaveAccessibleDescription(/Wajib diisi/);
  await expect(roleGroup(page, 1).getByLabel("Berlaku di").locator("option:checked")).toHaveText("Menteng");
  await expectAccessible(page, "[role=dialog]");
  await roleGroup(page, 2).getByLabel("Peran", { exact: true }).selectOption({ label: "Admin" });
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(page.getByText("Peran Budi Santoso disimpan.")).toBeVisible();
  await expect(row(page, "Budi Santoso")).toContainText("Admin, semua cabang · Resepsionis, Menteng");
  await guest.page.goto(`/${slug}/settings`);
  await expect(guest.page.getByRole("heading", { name: "Pengaturan klinik" })).toBeVisible();

  await old.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
  await panel(old).getByRole("button", { name: "Hapus Peran 1" }).click();
  await panel(old).getByRole("button", { name: "Simpan peran" }).click();
  await expect(panel(old).getByText("Pilih minimal satu peran.")).toBeVisible();
  await panel(old).getByRole("button", { name: "Tambah peran" }).click();
  await roleGroup(old, 1).getByLabel("Peran", { exact: true }).selectOption({ label: "Terapis" });
  await panel(old).getByRole("button", { name: "Simpan peran" }).click();
  await expect(panel(old).getByRole("alert")).toContainText("Orang lain baru saja mengubah data ini");

  await page.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
  await panel(page).getByRole("button", { name: "Hapus Peran 1" }).click();
  await panel(page).getByRole("button", { name: "Simpan peran" }).click();
  await expect(row(page, "Budi Santoso")).not.toContainText("Admin");
  await guest.page.goto(`/${slug}/settings`);
  await expect(guest.page.getByRole("heading", { name: "Anda tidak punya akses ke halaman ini" })).toBeVisible();
});

test("suspending works by keyboard and ends access at the next request; reactivating brings it back", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await join(page.context(), slug, guest.context, guest.email, "Resepsionis");
  await guest.page.goto(`/${slug}`);
  await openTeam(page, slug);
  await page.getByRole("button", { name: "Tangguhkan Budi Santoso" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Tangguhkan Budi Santoso?" })).toBeVisible();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Tangguhkan anggota" }).focus();
  await page.keyboard.press("Enter");
  await expect(page.locator(":focus")).toContainText("Budi Santoso ditangguhkan.");
  await expect(row(page, "Budi Santoso")).toBeHidden();
  expect((await guest.page.goto(`/${slug}`))!.status()).toBe(404);

  await page.getByRole("link", { name: "Ditangguhkan" }).click();
  await expect(row(page, "Budi Santoso")).toContainText("Resepsionis");
  await ready(page);
  await page.getByRole("button", { name: "Aktifkan lagi Budi Santoso" }).click();
  await expect(page.getByText("Budi Santoso aktif lagi.")).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tidak ada anggota yang ditangguhkan" })).toBeVisible();
  await ready(page);
  await guest.page.goto(`/${slug}`);
  await expect(guest.page.getByText("Resepsionis, semua cabang")).toBeVisible();
});

test("an invitation can be resent and cancelled, and earlier links stop working", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await invite(page, slug, guest.email, "Terapis");
  const first = await invitationLink(guest.email);
  await page.getByRole("button", { name: `Kirim ulang ${guest.email}` }).click();
  await expect(page.getByText(`Undangan baru dikirim ke ${guest.email}.`)).toBeVisible();
  const second = await invitationLink(guest.email, 2);
  const refused = async (link: string) => {
    await guest.page.goto(link);
    await expect(guest.page.getByText("Undangan ini tidak bisa dipakai.")).toBeVisible();
    await expect(guest.page.getByRole("button", { name: "Gabung" })).toHaveCount(0);
    expect(await guest.page.content()).not.toContain("Klinik Ayu");
  };
  await refused(first);
  await ready(guest.page);
  await guest.page.goto(second);
  await expect(guest.page.getByRole("button", { name: "Gabung" })).toBeVisible();

  await page.getByRole("button", { name: `Batalkan ${guest.email}` }).click();
  await expectAccessible(page, "[role=dialog]");
  await panel(page).getByRole("button", { name: "Batalkan undangan" }).click();
  await expect(page.getByText(`Undangan untuk ${guest.email} dibatalkan.`)).toBeVisible();
  await expect(page.getByRole("heading", { name: "Tidak ada undangan terbuka" })).toBeVisible();
  await ready(page);
  // The page was opened while the link still worked.
  await guest.page.getByRole("button", { name: "Gabung" }).click();
  await expect(guest.page.getByText("Undangan ini tidak bisa dipakai.").first()).toBeVisible();
  await refused(second);
  await guest.page.getByRole("button", { name: "Ke halaman utama" }).click();
  await expect(guest.page).toHaveURL(/\/onboarding/);
});

test("archiving a branch cancels its invitations and rests its roles until it is restored", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  await page.goto(`/${slug}/branches`);
  await page.getByRole("button", { name: "Tambah cabang" }).click();
  await panel(page).getByLabel("Nama cabang").fill("Kemang");
  await panel(page).getByLabel("Kode cabang").fill("KMG");
  await panel(page).getByRole("button", { name: "Tambah cabang" }).click();
  await expect(page.getByText("Cabang Kemang ditambahkan.")).toBeVisible();
  const [guest, late] = [await newColleague(browser, "Budi Santoso"), newEmail()];
  await join(page.context(), slug, guest.context, guest.email, "Manajer", "Kemang");
  await invite(page, slug, late, "Resepsionis", "Kemang");

  await page.goto(`/${slug}/branches`);
  await page.getByRole("button", { name: "Arsipkan Kemang" }).click();
  await panel(page).getByRole("button", { name: "Arsipkan cabang" }).click();
  await expect(page.getByText("Cabang Kemang diarsipkan.")).toBeVisible();
  await openTeam(page, slug, "invitations");
  await expect(page.getByRole("heading", { name: "Tidak ada undangan terbuka" })).toBeVisible();
  await openTeam(page, slug);
  await expect(row(page, "Budi Santoso")).toContainText("Manajer, Kemang (cabang diarsipkan)");
  await page.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
  await expect(roleGroup(page, 1)).toContainText("Manajer, Kemang");
  await expectAccessible(page, "[role=dialog]");
  for (const path of [`/${slug}`, `/${slug}/members`]) {
    await guest.page.goto(path);
    await expect(guest.page.getByRole("heading", { name: "Akses Anda sedang tidak aktif" })).toBeVisible();
    await expect(guest.page.getByText("Ayu Lestari")).toHaveCount(0);
  }
  await ready(guest.page);

  await page.goto(`/${slug}/branches?status=archived`);
  await page.getByRole("button", { name: "Pulihkan Kemang" }).click();
  await expect(page.getByText("Cabang Kemang aktif lagi.")).toBeVisible();
  await openTeam(guest.page, slug);
  await expect(guest.page.getByRole("button", { name: "Undang anggota" })).toBeVisible();
});

test("loading, no-results and no-permission states", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const guest = await newColleague(browser, "Budi Santoso");
  await join(page.context(), slug, guest.context, guest.email, "Resepsionis");
  await page.goto(`/${slug}`);
  // Holds the page's data back; what the browser fetched in advance is already there.
  let release = () => {};
  const held = new Promise<void>((resolve) => (release = resolve));
  await page.route(/\/members\?/, async (route) => {
    if (!route.request().headers()["next-router-prefetch"]) await held;
    await route.continue();
  });
  await page.waitForLoadState("networkidle");
  await page.getByRole("navigation").getByRole("link", { name: "Tim" }).click();
  await expect(page.locator("main .animate-pulse").first()).toBeVisible();
  expect(await fits(page)).toBe(true);
  release();
  await expect(row(page, "Budi Santoso")).toBeVisible();
  await expect(page.locator("main .animate-pulse")).toHaveCount(0);

  const search = page.getByLabel("Cari nama atau email");
  await search.fill("SANTO");
  await search.press("Enter");
  await expect(row(page, "Ayu Lestari")).toHaveCount(0);
  await expect(row(page, "Budi Santoso")).toBeVisible();
  await search.fill("Tidak Ada");
  await page.getByRole("button", { name: "Cari" }).click();
  await expect(page.getByText("Tidak ada anggota aktif yang cocok dengan “Tidak Ada”.")).toBeVisible();
  await ready(page);
  await page.getByRole("link", { name: "Hapus pencarian" }).click();
  await expect(row(page, "Ayu Lestari")).toBeVisible();

  await guest.page.goto(`/${slug}/members?status=invitations`);
  await expect(guest.page.getByRole("heading", { name: "Anda tidak punya akses ke halaman ini" })).toBeVisible();
  await ready(guest.page);
});

test("the server refuses more access than the person has, whatever the page offers", async ({ page, browser }) => {
  test.slow();
  await newPerson(page);
  const slug = await newClinic(page);
  const [manager, target, stranger] = [await newColleague(browser, "Citra Dewi"), await newColleague(browser, "Budi Santoso"), await newColleague(browser, "Orang Lain")];
  await join(page.context(), slug, manager.context, manager.email, "Manajer", "Menteng");
  await join(page.context(), slug, target.context, target.email, "Resepsionis", "Menteng");
  await invite(page, slug, newEmail(), "Admin");

  // What a branch manager is offered: nothing for the whole clinic, no stronger role, no suspension, nothing on themselves.
  await openTeam(manager.page, slug);
  await expect(manager.page.getByRole("button", { name: /^Tangguhkan/ })).toHaveCount(0);
  await expect(row(manager.page, "Citra Dewi").getByRole("button")).toHaveCount(0);
  await manager.page.getByRole("button", { name: "Undang anggota" }).click();
  await expect(panel(manager.page).getByLabel("Peran").locator("option:enabled")).toHaveText(["Keuangan", "Manajer", "Pemasaran", "Resepsionis", "Terapis"]);
  await panel(manager.page).getByLabel("Peran").selectOption({ label: "Terapis" });
  await expect(panel(manager.page).getByLabel("Berlaku di").locator("option")).toHaveText(["Menteng"]);

  // The owner's page, but another person's session: calls the actions with this clinic's real identifiers.
  const owner = await page.context().cookies();
  const as = async (cookies: Awaited<ReturnType<BrowserContext["cookies"]>>) => {
    await page.context().clearCookies();
    await page.context().addCookies(cookies);
  };
  const [weaker, outside] = [await manager.context.cookies(), await stranger.context.cookies()];
  const attempts: { status?: string; prepare: () => Promise<void>; submit: () => Promise<void>; refusal: string }[] = [
    {
      prepare: async () => {
        await page.getByRole("button", { name: "Undang anggota" }).click();
        await panel(page).getByLabel("Email").fill(newEmail());
        await panel(page).getByLabel("Peran").selectOption({ label: "Admin" });
      },
      submit: () => panel(page).getByRole("button", { name: "Undang anggota" }).click(),
      refusal: "Anda hanya bisa mengatur akses yang Anda miliki sendiri",
    },
    {
      prepare: async () => {
        await page.getByRole("button", { name: "Ubah peran Budi Santoso" }).click();
        await roleGroup(page, 1).getByLabel("Peran", { exact: true }).selectOption({ label: "Pemilik" });
      },
      submit: () => panel(page).getByRole("button", { name: "Simpan peran" }).click(),
      refusal: "Anda hanya bisa mengatur akses yang Anda miliki sendiri",
    },
    {
      // The manager's own row, which only the owner's page offers to change.
      prepare: async () => {
        await page.getByRole("button", { name: "Ubah peran Citra Dewi" }).click();
        await roleGroup(page, 1).getByLabel("Peran", { exact: true }).selectOption({ label: "Terapis" });
      },
      submit: () => panel(page).getByRole("button", { name: "Simpan peran" }).click(),
      refusal: "Anda tidak bisa mengubah akses Anda sendiri",
    },
    {
      prepare: () => page.getByRole("button", { name: "Tangguhkan Budi Santoso" }).click(),
      submit: () => panel(page).getByRole("button", { name: "Tangguhkan anggota" }).click(),
      refusal: "Anda tidak punya izin",
    },
    {
      // Invitations for the whole clinic are not visible to a branch manager at all.
      status: "invitations",
      prepare: () => page.getByRole("button", { name: /^Batalkan / }).click(),
      submit: () => panel(page).getByRole("button", { name: "Batalkan undangan" }).click(),
      refusal: "Data ini tidak ditemukan",
    },
  ];
  for (const { status, prepare, submit, refusal } of attempts) {
    await as(owner);
    await openTeam(page, slug, status);
    await prepare();
    await as(weaker);
    await submit();
    await expect(panel(page).getByRole("alert")).toContainText(refusal);
    await as(outside);
    await submit();
    await expect(page.getByRole("heading", { name: "Halaman tidak ditemukan" })).toBeVisible();
  }
  await as(owner);
  await openTeam(page, slug);
  await expect(row(page, "Budi Santoso")).toContainText("Resepsionis, Menteng");
  await expect(row(page, "Citra Dewi")).toContainText("Manajer, Menteng");
  await openTeam(page, slug, "invitations");
  await expect(page.getByRole("list", { name: "Undangan" }).getByRole("listitem")).toHaveCount(1);
});
