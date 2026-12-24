import "server-only";
import type { SentInvitation } from "@clinic-os/domain";
import { getTranslations } from "next-intl/server";
import { sendEmail } from "@/server/email";
import { env } from "@/server/env";

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Written in the language the sender uses: the receiver may not have an account yet, so theirs is unknown. */
export async function sendInvitation({ email, token, role }: SentInvitation, clinic: string, inviter: string): Promise<boolean> {
  const t = await getTranslations("invitationEmail");
  const link = `${new URL("/invite", env().APP_URL).href}?token=${token}`;
  const subject = t("subject", { clinic });
  const [body, note, ignore] = [t("body", { inviter, clinic, role }), t("note", { email }), t("ignore")];
  const p = (s: string) => `<p>${escapeHtml(s)}</p>`;
  return sendEmail({
    to: email,
    subject,
    text: [body, link, note, ignore].join("\n\n"),
    html: `<h2>${escapeHtml(subject)}</h2>\n${p(body)}\n<p><a href="${escapeHtml(link)}">${escapeHtml(t("action"))}</a></p>\n${p(note)}\n${p(ignore)}`,
  });
}
