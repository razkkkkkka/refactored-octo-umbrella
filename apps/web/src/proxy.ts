import { NextResponse, type NextRequest } from "next/server";
import { clientIpFrom, createAuthClient } from "@/server/supabase";

/** Refreshes the session cookie before a page renders. It authorizes nothing: pages and actions check for themselves. */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });
  if (!request.cookies.getAll().some((c) => c.name.startsWith("sb-"))) return response;
  const client = createAuthClient(
    {
      getAll: () => request.cookies.getAll(),
      setAll(all) {
        for (const { name, value } of all) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of all) response.cookies.set(name, value, options);
      },
    },
    clientIpFrom(request.headers),
  );
  await client.getClaims();
  return response;
}

export const config = { matcher: ["/((?!_next/|api/health|favicon.ico).*)"] };
