import { createHmac, randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { expect, type Browser, type BrowserContext, type Page } from "@playwright/test";

const mailbox = process.env.MAILBOX_URL ?? "http://127.0.0.1:54324";
export const password = "kopi-susu-gula-aren";
export const newEmail = () => `${randomUUID()}@example.test`;

interface Mail { ID: string; Subject: string; HTML: string }

/** Waits for the newest email to this address whose subject matches. */
export async function readMail(to: string, subject: RegExp, nth = 1): Promise<Mail> {
  let found: Mail | undefined;
  await expect
    .poll(async () => {
      const list = (await (await fetch(`${mailbox}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`)).json()) as { messages: Mail[] };
      const matching = list.messages.filter((m) => subject.test(m.Subject));
      if (matching.length < nth) return false;
      found = (await (await fetch(`${mailbox}/api/v1/message/${matching[0]!.ID}`)).json()) as Mail;
      return true;
    }, { message: `email "${subject}" to ${to}`, timeout: 10_000 })
    .toBe(true);
  return found!;
}

export const linkIn = (mail: Mail) => mail.HTML.match(/href="([^"]+)"/)![1]!.replaceAll("&amp;", "&");

export async function signUp(page: Page, email = newEmail(), name = "Ayu Lestari") {
  await page.goto("/sign-up");
  await page.getByLabel("Nama lengkap").fill(name);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Buat akun" }).click();
  await expect(page.getByText("Periksa email Anda")).toBeVisible();
  return email;
}

/** A confirmed, signed-in person, made through the interface. */
export async function newPerson(page: Page, name?: string) {
  const email = await signUp(page, newEmail(), name);
  await page.goto(linkIn(await readMail(email, /Konfirmasi/)));
  await page.getByRole("button", { name: "Aktifkan akun" }).click();
  await expect(page.getByRole("heading", { name: "Buat klinik" })).toBeVisible();
  await page.goto("/account");
  return email;
}

export async function signIn(page: Page, email: string, secret = password) {
  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Kata sandi", { exact: true }).fill(secret);
  await page.getByRole("button", { name: "Masuk", exact: true }).click();
}

export async function signOut(page: Page) {
  await page.getByRole("button", { name: "Keluar" }).click();
  await expect(page).toHaveURL(/\/sign-in/);
}

/** What an authenticator app does (RFC 6238). */
export function totp(secret: string, at = Date.now()) {
  const bits = [...secret.replace(/=+$/, "")].map((c) => "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567".indexOf(c).toString(2).padStart(5, "0")).join("");
  const key = Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeBigUInt64BE(BigInt(Math.floor(at / 30_000)));
  const mac = createHmac("sha1", key).update(counter).digest();
  return String((mac.readUInt32BE(mac.at(-1)! & 15) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}

/** The readable content of the session cookie, which may be split over several cookies. */
export async function readSession(context: BrowserContext) {
  const parts = (await context.cookies()).filter((c) => /^sb-.*-auth-token(\.\d+)?$/.test(c.name)).sort((a, b) => a.name.localeCompare(b.name));
  const json = Buffer.from(parts.map((c) => c.value).join("").replace(/^base64-/, ""), "base64url").toString();
  return { parts, session: JSON.parse(json) as { access_token: string } };
}

/** `within` limits the scan to an open dialog or menu: the page behind it is inert, which the scanner cannot tell. */
export async function expectAccessible(page: Page, within?: string) {
  // Colours are measured once a transition has finished.
  await page.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getTiming().iterations !== Infinity).map((a) => a.finished.catch(() => undefined))));
  const { violations } = await (within ? new AxeBuilder({ page }).include(within) : new AxeBuilder({ page })).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"]).analyze();
  expect(violations.map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(" ")).join(", ")}`)).toEqual([]);
}

export const fits = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);

/** Creates a clinic through the interface and returns its address. */
export async function newClinic(page: Page, name = "Klinik Ayu") {
  const address = `t-${randomUUID().slice(0, 18)}`;
  await page.goto("/onboarding");
  await page.getByLabel("Nama klinik").fill(name);
  await page.getByLabel("Alamat halaman").fill(address);
  await page.getByLabel("Nama cabang pertama").fill("Menteng");
  await page.getByRole("button", { name: "Buat klinik" }).click();
  await expect(page).toHaveURL(`/${address}`);
  return address;
}

/** Someone else, signed in, in a browser of their own. */
export async function newColleague(browser: Browser, name: string) {
  const page = await (await browser.newContext()).newPage();
  return { page, context: page.context(), email: await newPerson(page, name) };
}

export type Cookies = Awaited<ReturnType<BrowserContext["cookies"]>>;

/** Another person's session on a page that is already open, to call its actions as them. */
export async function actAs(page: Page, cookies: Cookies) {
  await page.context().clearCookies();
  await page.context().addCookies(cookies);
}

/** The list item with this heading. */
export const row = (page: Page, name: string) => page.getByRole("listitem").filter({ has: page.getByRole("heading", { name, exact: true }) });

export const panel = (page: Page) => page.getByRole("dialog");

/** The first link in the newest invitation to this address. */
export const invitationLink = async (email: string, nth = 1) => linkIn(await readMail(email, /^Undangan bergabung dengan /, nth));

/** Invites through the interface. Leaves the page on the list of invitations. */
export async function invite(page: Page, slug: string, email: string, role: string, branch?: string) {
  await page.goto(`/${slug}/members?status=invitations`);
  await page.getByRole("button", { name: "Undang anggota" }).click();
  await panel(page).getByLabel("Email").fill(email);
  await panel(page).getByLabel("Peran").selectOption({ label: role });
  if (branch) await panel(page).getByLabel("Berlaku di").selectOption({ label: branch });
  await panel(page).getByRole("button", { name: "Undang anggota" }).click();
  await expect(page.getByText(`Undangan dikirim ke ${email}.`)).toBeVisible();
}

/** Brings a signed-in person into a clinic by invitation, for the whole clinic unless a branch is given. */
export async function join(owner: BrowserContext, slug: string, guest: BrowserContext, guestEmail: string, role: string, branch?: string) {
  const [desk, inbox] = [await owner.newPage(), await guest.newPage()];
  await invite(desk, slug, guestEmail, role, branch);
  await inbox.goto(await invitationLink(guestEmail));
  await inbox.getByRole("button", { name: "Gabung" }).click();
  await expect(inbox).toHaveURL(`/${slug}`);
  await Promise.all([desk.close(), inbox.close()]);
}
