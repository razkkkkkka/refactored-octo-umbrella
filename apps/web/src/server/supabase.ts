import "server-only";
import { createServerClient, type CookieMethodsServer } from "@supabase/ssr";
import { cookies, headers } from "next/headers";
import { env } from "./env";

/**
 * The only place that uses the Supabase secret key, and only for Auth.
 * The key is what makes Supabase accept `sb-forwarded-for`. Without it, every visitor would share one sign-in limit,
 * because all requests come from our server.
 */
export function createAuthClient(cookieMethods: CookieMethodsServer, clientIp: string | undefined) {
  const { APP_URL, SUPABASE_URL, SUPABASE_SECRET_KEY } = env();
  return createServerClient(SUPABASE_URL, SUPABASE_SECRET_KEY, {
    cookies: cookieMethods,
    // Browser scripts never need the session, so they cannot read it.
    cookieOptions: { httpOnly: true, sameSite: "lax", secure: APP_URL.startsWith("https:"), path: "/" },
    global: { headers: clientIp ? { "sb-forwarded-for": clientIp } : {} },
  }).auth;
}

/** The hosting platform sets this header itself, replacing anything the visitor sent. */
export const clientIpFrom = (h: Headers) => h.get("x-forwarded-for")?.split(",")[0]?.trim() || undefined;

export async function auth() {
  const [store, h] = await Promise.all([cookies(), headers()]);
  return createAuthClient(
    {
      getAll: () => store.getAll(),
      setAll(all) {
        try {
          for (const { name, value, options } of all) store.set(name, value, options);
        } catch {
          // Pages cannot set cookies while rendering. proxy.ts has already refreshed the session by then.
        }
      },
    },
    clientIpFrom(h),
  );
}
