import { database } from "@/server/database";

export const dynamic = "force-dynamic";

export async function GET() {
  const healthy = await database().isReachable();
  return Response.json({ status: healthy ? "ok" : "unavailable" }, { status: healthy ? 200 : 503 });
}
