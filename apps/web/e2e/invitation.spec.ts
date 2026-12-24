import { expect, test } from "@playwright/test";
import { invitationOnly } from "./fragile";
import { expectAccessible, fits, invitationLink, invite, linkIn, newClinic, newEmail, newPerson, password, readMail, signIn, signOut, totp } from "./support";

test("someone without an account creates one on the way in", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const email = newEmail();
  await invite(page, slug, email, "Terapis", "Menteng");
  const guest = await (await browser.newContext()).newPage();
  await guest.goto(await invitationLink(email));
  // Nothing about the clinic yet: whoever holds the link has not shown that it is theirs.
  expect(await guest.content()).not.toContain("Klinik Ayu");
  await guest.getByRole("button", { name: "Buat akun baru" }).click();
  await expect(guest).toHaveURL("/sign-up");
  await guest.getByLabel("Nama lengkap").fill("Budi Santoso");
  await guest.getByLabel("Email").fill(email);
  await guest.getByLabel("Kata sandi", { exact: true }).fill(password);
  await guest.getByRole("button", { name: "Buat akun" }).click();
  await guest.goto(linkIn(await readMail(email, /^Konfirmasi email Anda$/)));
  await guest.getByRole("button", { name: "Aktifkan akun" }).click();
  await expect(guest).toHaveURL("/invite");
  await guest.getByRole("button", { name: "Gabung" }).click();
  await expect(guest).toHaveURL(`/${slug}`);
  await expect(guest.getByText("Terapis, Menteng")).toBeVisible();
  // The invitation is used and forgotten.
  await guest.goto("/");
  await expect(guest).toHaveURL(`/${slug}`);
});

test("the wrong account learns nothing and can change to the right one, past its second factor", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const right = await (await browser.newContext()).newPage();
  const email = await newPerson(right);
  await right.getByRole("button", { name: "Aktifkan" }).click();
  const secret = (await right.locator("code").textContent())!;
  await right.getByLabel("Kode", { exact: true }).fill(totp(secret));
  await right.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(right.getByText("Aktif", { exact: true })).toBeVisible();
  await signOut(right);
  await newPerson(right);
  await invite(page, slug, email, "Resepsionis");

  const link = await invitationLink(email);
  await right.goto(link);
  await expect(right.getByText("Undangan ini tidak bisa dipakai.")).toBeVisible();
  expect(await right.content()).not.toContain("Klinik Ayu");
  await right.getByRole("button", { name: "Masuk dengan akun lain" }).click();
  await expect(right).toHaveURL("/sign-in");
  await signIn(right, email);
  await expect(right).toHaveURL("/two-factor");
  await right.goto(link);
  expect(await right.content()).not.toContain("Klinik Ayu");
  await right.getByRole("button", { name: "Lanjutkan" }).click();
  await right.getByLabel("Kode").fill(totp(secret));
  await right.getByRole("button", { name: "Verifikasi" }).click();
  await expect(right).toHaveURL("/invite");
  await expect(right.getByRole("heading", { name: "Bergabung dengan Klinik Ayu" })).toBeVisible();
  // Not now: the invitation stays open, and the way home is free again.
  await right.getByRole("button", { name: "Jangan sekarang" }).click();
  await expect(right).toHaveURL("/onboarding");
  await right.goto(link);
  await right.getByRole("button", { name: "Gabung" }).click();
  await expect(right).toHaveURL(`/${slug}`);
});

test("with sign-up by invitation only, an account needs an invitation to the same address", async ({ page, browser }) => {
  await newPerson(page);
  const slug = await newClinic(page);
  const email = newEmail();
  await invite(page, slug, email, "Resepsionis");
  const context = await browser.newContext({ baseURL: invitationOnly.url });
  const guest = await context.newPage();
  await guest.goto("/sign-in");
  await expect(guest.getByRole("button", { name: "Masuk", exact: true })).toBeVisible();
  await expect(guest.getByRole("link", { name: "Daftar" })).toHaveCount(0);
  await guest.goto("/sign-up");
  await expect(guest.getByText("Pendaftaran hanya untuk yang diundang.")).toBeVisible();
  await expect(guest.getByLabel("Email")).toHaveCount(0);
  await expectAccessible(guest);
  expect(await fits(guest)).toBe(true);

  const fill = async (address: string) => {
    await guest.getByLabel("Nama lengkap").fill("Budi Santoso");
    await guest.getByLabel("Email").fill(address);
    await guest.getByLabel("Kata sandi", { exact: true }).fill(password);
    await guest.getByRole("button", { name: "Buat akun" }).click();
  };
  // A made-up invitation opens the page, but the action checks it. The page is not what keeps people out.
  await context.addCookies([{ name: "invitation", value: "A".repeat(43), url: invitationOnly.url }]);
  await guest.goto("/sign-up");
  await fill(email);
  await expect(guest.getByRole("main").getByRole("alert")).toContainText("Pendaftaran hanya untuk yang diundang.");

  await guest.goto(invitationOnly.url + new URL(await invitationLink(email)).pathname + new URL(await invitationLink(email)).search);
  await guest.getByRole("button", { name: "Buat akun baru" }).click();
  await fill(newEmail());
  await expect(guest.getByRole("main").getByRole("alert")).toContainText("Pendaftaran hanya untuk yang diundang.");
  await fill(email);
  await expect(guest.getByText("Periksa email Anda")).toBeVisible();
  await readMail(email, /^Konfirmasi email Anda$/);
});
