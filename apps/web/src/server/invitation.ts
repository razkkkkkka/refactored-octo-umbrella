import "server-only";
import { cookies } from "next/headers";
import { env } from "./env";

const name = "invitation";

/** Remembers an opened invitation while the person signs in or creates an account. The link's secret then no longer travels in addresses. */
export async function keepInvitation(token: string) {
  (await cookies()).set(name, token, { httpOnly: true, sameSite: "lax", secure: env().APP_URL.startsWith("https:"), path: "/", maxAge: 7 * 86_400 });
}
export const keptInvitation = async () => (await cookies()).get(name)?.value;
export const forgetInvitation = async () => void (await cookies()).delete(name);

/** Whether this visitor may see the sign-up form. `signUp` itself checks that the invitation is real. */
export const maySignUp = async () => env().SIGN_UP === "open" || (await keptInvitation()) !== undefined;
