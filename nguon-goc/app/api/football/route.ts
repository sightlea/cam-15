import { env } from "cloudflare:workers";
import { readFixtures } from "../../../lib/football-server";
export const dynamic = "force-dynamic";
export async function GET() {
  const db = (env as unknown as { DB: D1Database }).DB.withSession(
    "first-primary",
  );
  return Response.json(await readFixtures(db, Date.now()), {
    headers: { "Cache-Control": "no-store" },
  });
}
export function POST() {
  return Response.json({ message: "Hãy tải lại trang Cảm." }, { status: 410 });
}
