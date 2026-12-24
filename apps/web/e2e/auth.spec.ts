import { expect, test } from "@playwright/test";
import { linkIn, newEmail, newPerson, password, readMail, readSession, signIn, signOut, signUp, totp } from "./support";

test("signing up needs a confirmed email, and the link works once", async ({ page, context }) => {
  const email = await signUp(page);
  await signIn(page, email);
  await expect(page.getByText("Email Anda belum dikonfirmasi")).toBeVisible();

  const link = linkIn(await readMail(email, /^Konfirmasi email Anda$/));
  // Opening the link must not use it up: mail scanners do that.
  await page.request.get(link);
  await page.goto(link);
  await page.getByRole("button", { name: "Aktifkan akun" }).click();
  await expect(page.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
  await page.goto("/account");
  await expect(page.getByLabel("Nama lengkap")).toHaveValue("Ayu Lestari");

  await context.clearCookies();
  await page.goto(link);
  await page.getByRole("button", { name: "Aktifkan akun" }).click();
  await expect(page.getByText("Tautan ini sudah dipakai atau kedaluwarsa")).toBeVisible();
});

test("signing up again with a registered address looks the same as the first time", async ({ page, context }) => {
  const email = await newPerson(page);
  await context.clearCookies();
  await signUp(page, email);
});

test("an email link works on another device than the one that asked for it", async ({ page, browser }) => {
  const email = await signUp(page);
  const phone = await (await browser.newContext()).newPage();
  await phone.goto(linkIn(await readMail(email, /Konfirmasi/)));
  await phone.getByRole("button", { name: "Aktifkan akun" }).click();
  await expect(phone.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
});

test("asking for reset links quickly looks the same for registered and unknown addresses", async ({ page }) => {
  const registered = await newPerson(page);
  for (const email of [registered, newEmail()]) {
    for (let i = 0; i < 2; i++) {
      await page.goto("/forgot-password");
      await page.getByLabel("Email").fill(email);
      await page.getByRole("button", { name: "Kirim tautan" }).click();
      await expect(page.getByText("Periksa email Anda")).toBeVisible();
    }
  }
});

test("wrong details get one message, and the email stays filled in", async ({ page }) => {
  const email = await newPerson(page);
  await signOut(page);
  for (const [address, secret] of [[email, "bukan-kata-sandi"], [newEmail(), password]] as const) {
    await signIn(page, address, secret);
    await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
    await expect(page.getByLabel("Email")).toHaveValue(address);
  }
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
});

test("forms explain what to fix and keep what was typed", async ({ page }) => {
  await page.goto("/sign-up");
  await page.getByLabel("Nama lengkap").fill("Dewi");
  await page.getByLabel("Email").fill("dewi@");
  await page.getByLabel("Kata sandi", { exact: true }).fill("pendek");
  await page.getByRole("button", { name: "Buat akun" }).click();
  await expect(page.getByLabel("Email")).toHaveAccessibleDescription(/alamat email lengkap/);
  await expect(page.getByLabel("Kata sandi", { exact: true })).toHaveAccessibleDescription(/minimal 10 karakter/);
  await expect(page.getByLabel("Nama lengkap")).toHaveValue("Dewi");
});

test("resetting a password signs out everyone who used the old one", async ({ page, browser }) => {
  const email = await newPerson(page);
  const other = await (await browser.newContext()).newPage();
  await other.goto("/sign-in");
  await signIn(other, email);
  await expect(other.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
  await signOut(page);

  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(email);
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.getByText("Periksa email Anda")).toBeVisible();
  await page.goto(linkIn(await readMail(email, /^Buat kata sandi baru$/)));
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await page.getByLabel("Kata sandi baru").fill("teh-tarik-tanpa-gula");
  await page.getByRole("button", { name: "Simpan kata sandi" }).click();
  await expect(page.getByText("Kata sandi sudah diganti")).toBeVisible();

  await signIn(page, email);
  await expect(page.getByText("Email atau kata sandi salah.")).toBeVisible();
  await signIn(page, email, "teh-tarik-tanpa-gula");
  await expect(page.getByRole("heading", { name: "Buat klinik" })).toBeVisible();

  // At once, although the other device's token has not expired.
  await other.goto("/account");
  await expect(other).toHaveURL(/\/sign-in/);
});

test("asking for a reset does not reveal whether an address is registered", async ({ page }) => {
  await page.goto("/forgot-password");
  await page.getByLabel("Email").fill(newEmail());
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.getByText("Periksa email Anda")).toBeVisible();
});

test("two-factor: turned on, asked for at sign-in, cannot be skipped, turned off", async ({ page }) => {
  const email = await newPerson(page);
  await page.getByRole("button", { name: "Aktifkan" }).click();
  await expect(page.getByAltText("Kode QR untuk aplikasi autentikator")).toBeVisible();
  const secret = (await page.locator("code").textContent())!;
  await page.getByLabel("Kode", { exact: true }).fill("12");
  await page.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(page.getByLabel("Kode", { exact: true })).toHaveAccessibleDescription(/6 angka/);
  await page.getByLabel("Kode", { exact: true }).fill(totp(secret));
  await page.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(page.getByText("Aktif", { exact: true })).toBeVisible();

  await signOut(page);
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Verifikasi dua langkah" })).toBeVisible();
  for (const path of ["/", "/account", "/sign-in"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/two-factor/);
  }
  const wrong = String((Number(totp(secret)) + 1) % 1_000_000).padStart(6, "0");
  await page.getByLabel("Kode").fill(wrong);
  await page.getByRole("button", { name: "Verifikasi" }).click();
  await expect(page.getByText("Kode salah atau sudah kedaluwarsa")).toBeVisible();
  await page.getByLabel("Kode").fill(totp(secret));
  await page.getByRole("button", { name: "Verifikasi" }).click();
  await expect(page.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
  await page.goto("/account");

  await page.getByRole("button", { name: "Nonaktifkan" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Nonaktifkan" }).click();
  await expect(page.getByText("Tidak aktif", { exact: true })).toBeVisible();
});

test("a reset link does not get past two-factor", async ({ page }) => {
  const email = await newPerson(page);
  await page.getByRole("button", { name: "Aktifkan" }).click();
  const secret = (await page.locator("code").textContent())!;
  await page.getByLabel("Kode", { exact: true }).fill(totp(secret));
  await page.getByRole("button", { name: "Konfirmasi" }).click();
  await expect(page.getByText("Aktif", { exact: true })).toBeVisible();
  await page.getByRole("button", { name: "Kirim tautan" }).click();
  await expect(page.getByText(`Tautan sudah dikirim ke ${email}`)).toBeVisible();
  await signOut(page);
  await page.goto(linkIn(await readMail(email, /^Buat kata sandi baru$/)));
  await page.getByRole("button", { name: "Lanjutkan" }).click();
  await expect(page).toHaveURL(/\/two-factor/);
  await page.getByLabel("Kode").fill(totp(secret));
  await page.getByRole("button", { name: "Verifikasi" }).click();
  await expect(page.getByLabel("Kata sandi baru")).toBeVisible();
});

test("changing language changes the interface and later emails", async ({ page }) => {
  const email = await newPerson(page);
  await page.getByLabel("Nama lengkap").fill("Ayu L.");
  await page.getByLabel("Bahasa tampilan").selectOption("en");
  await page.getByRole("button", { name: "Simpan profil" }).click();
  await expect(page.getByText("Profile saved.")).toBeVisible();
  await page.reload();
  await expect(page.getByRole("heading", { name: "Your account" })).toBeVisible();
  await expect(page.getByLabel("Full name")).toHaveValue("Ayu L.");
  await expect(page.getByLabel("Display language")).toHaveValue("en");
  await page.getByRole("button", { name: "Send link" }).click();
  await readMail(email, /^Create a new password$/);
});

test("signed-out visitors reach nothing, and the session is hidden from scripts", async ({ page, context }) => {
  for (const path of ["/", "/account", "/two-factor"]) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/sign-in/);
  }
  await newPerson(page);
  const session = (await context.cookies()).filter((c) => c.name.startsWith("sb-"));
  expect(session.length).toBeGreaterThan(0);
  expect(session.every((c) => c.httpOnly && c.sameSite === "Lax")).toBe(true);
});

test("an altered session cookie is refused", async ({ page, context }) => {
  await newPerson(page);
  const { parts, session } = await readSession(context);
  const [head, body, signature] = session.access_token.split(".");
  const claims = { ...JSON.parse(Buffer.from(body!, "base64url").toString()), aal: "aal2" };
  const write = async (token: string) => {
    const value = `base64-${Buffer.from(JSON.stringify({ ...session, access_token: token })).toString("base64url")}`;
    await context.clearCookies();
    const size = Math.ceil(value.length / parts.length);
    await context.addCookies(parts.map((c, i) => ({ ...c, value: value.slice(i * size, (i + 1) * size) })));
  };
  // Written back unchanged it still works, so the refusal below is about the change.
  await write(session.access_token);
  await page.goto("/account");
  await expect(page.getByRole("heading", { name: "Akun Anda" })).toBeVisible();
  await write([head, Buffer.from(JSON.stringify(claims)).toString("base64url"), signature].join("."));
  await page.goto("/account");
  await expect(page).toHaveURL(/\/sign-in/);
});
