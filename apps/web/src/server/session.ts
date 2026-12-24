import "server-only";
import { getAccount, getWorkspace, type Account, type Workspace } from "@clinic-os/domain";
import type { Identity } from "@clinic-os/db";
import { notFound, redirect } from "next/navigation";
import { cache } from "react";
import { database } from "./database";
import { auth } from "./supabase";

export interface Session {
  identity: Identity;
  email: string;
  account: Account;
  /** When this session was opened from a link we emailed, in seconds since 1970. */
  emailLinkAt: number | undefined;
}

/** Verifies the token's signature, then that the session has not been signed out. Null when there is no valid session. */
export const getSession = cache(async (): Promise<Session | null> => {
  const { data } = await (await auth()).getClaims();
  if (!data) return null;
  const { sub, aal, email, amr, session_id } = data.claims;
  const identity: Identity = { userId: sub, aal: aal === "aal2" ? "aal2" : "aal1" };
  const account = await getAccount(database(), identity, session_id);
  if (!account) return null;
  // Supabase records an opened email link as "otp". We offer no other way to sign in that uses it.
  const links = (amr ?? []).flatMap((m) => (typeof m === "object" && m.method === "otp" ? [m.timestamp] : []));
  return { identity, email: email ?? "", account, emailLinkAt: links.length ? Math.max(...links) : undefined };
});

/** A new password can be set only shortly after opening an emailed link, which proves control of the address. */
export const mayResetPassword = (s: Session) => s.emailLinkAt !== undefined && Date.now() / 1000 - s.emailLinkAt <= 15 * 60;

export const needsSecondFactor = (s: Session) => s.account.hasSecondFactor && s.identity.aal !== "aal2";

/** For every signed-in page and action. Sends people to sign in, or to finish two-factor, first. */
export async function requireSession(): Promise<Session> {
  const session = await getSession();
  if (!session) redirect("/sign-in");
  if (needsSecondFactor(session)) redirect("/two-factor");
  return session;
}

/**
 * The clinic in the address, for this person. "Not found" for an unknown address and for someone else's clinic alike.
 * Every page and action under /[clinic] calls this itself: a check in the layout does not protect them.
 */
export const requireWorkspace = cache(async (slug: string): Promise<{ session: Session; workspace: Workspace }> => {
  const session = await requireSession();
  const workspace = await getWorkspace(database(), session.identity, slug);
  if (!workspace) notFound();
  return { session, workspace };
});
