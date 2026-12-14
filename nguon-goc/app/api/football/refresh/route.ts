import {env} from "cloudflare:workers";
import {refreshFootball} from "../../../../lib/football-server";

export const dynamic = "force-dynamic";
export async function GET() {
  const db = (env as unknown as {DB:D1Database}).DB.withSession("first-primary");
  const leagues = await refreshFootball(db,Date.now());
  return Response.json({leagues},{headers:{"Cache-Control":"no-store"}});
}
