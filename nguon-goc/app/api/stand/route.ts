import { env } from "cloudflare:workers";
import {
  ChatError,
  chatViewer,
  member,
  moderation,
  readStand,
  standPreferences,
  updateStand,
} from "../../../lib/stand-server";
export const dynamic = "force-dynamic";
const reply = (body: unknown, status = 200) =>
  Response.json(body, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
async function handle(req: Request, write: boolean) {
  try {
    const { DB, CAM_FOUNDER_ID: owner = "" } = env as unknown as {
      DB: D1Database;
      CAM_FOUNDER_ID?: string;
    };
    const url = new URL(req.url),
      db = DB.withSession("first-primary");
    if (
      write &&
      ((req.headers.get("origin") &&
        req.headers.get("origin") !== url.origin) ||
        req.headers.get("sec-fetch-site") === "cross-site")
    )
      return reply({ message: "Không thể thực hiện từ trang ngoài." }, 403);
    const viewer = await chatViewer(
      db,
      req.headers.get("oai-authenticated-user-id"),
      owner,
      Date.now(),
    );
    if (write) {
      const actor = member(viewer);
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        return reply({}, 415);
      if (Number(req.headers.get("content-length")) > 6000)
        return reply({ message: "Nội dung quá dài." }, 413);
      const raw = await req.text();
      if (raw.length > 6000)
        return reply({ message: "Nội dung quá dài." }, 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {}
      if (!body || typeof body.action !== "string")
        return reply({ message: "Nội dung không hợp lệ." }, 400);
      await updateStand(db, actor, owner, body, Date.now());
      return reply({ ok: true });
    }
    switch (url.searchParams.get("mode")) {
      case "profile":
        return reply(await standPreferences(db, member(viewer)));
      case "moderate":
        return reply(await moderation(db, member(viewer), Date.now()));
      default:
        return reply(
          await readStand(
            db,
            viewer,
            owner,
            Number(url.searchParams.get("size") ?? 3),
            Number(url.searchParams.get("after") ?? -1),
          ),
        );
    }
  } catch (e) {
    if (e instanceof ChatError) return reply({ message: e.message }, e.status);
    throw e;
  }
}
export const GET = (req: Request) => handle(req, false);
export const POST = (req: Request) => handle(req, true);
