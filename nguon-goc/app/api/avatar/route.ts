import { env } from "cloudflare:workers";
import { loadPhoto } from "../../../lib/avatar";
export const dynamic = "force-dynamic";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams,
    viewer = req.headers.get("oai-authenticated-user-id");
  const db = (env as unknown as { DB: D1Database }).DB.withSession(
    "first-primary",
  );
  const row = await loadPhoto(db, viewer, q.get("id") ?? "", q.get("v") ?? "");
  const headers = {
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox",
  };
  if (!row) return new Response(null, { status: 404, headers });
  return new Response(
    Array.isArray(row.photo) ? new Uint8Array(row.photo) : row.photo,
    { headers: { ...headers, "Content-Type": "image/jpeg" } },
  );
}
