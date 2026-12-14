import { shopWindow, settleAuctions } from "../../../lib/card-shop-server";
import { env } from "cloudflare:workers";
import { ensureLaunch } from "../../../lib/launch";
import {
  beginVisit,
  getAccount,
  mutate,
  giftPreview,
  Notice,
} from "../../../lib/account";
import { rankings, people, publicFan } from "../../../lib/community";
export const dynamic = "force-dynamic";
const dbSession = () =>
  (env as unknown as { DB: D1Database }).DB.withSession("first-primary");
const reply = (data: unknown, status = 200) =>
  Response.json(data, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function GET(req: Request) {
  const url = new URL(req.url),
    scope = url.searchParams.get("scope"),
    uid = req.headers.get("oai-authenticated-user-id"),
    db = dbSession(),
    now = Date.now();
  await ensureLaunch(db, now);
  if (scope === "cardShop" || scope === "decorShop")
    return reply(await shopWindow(db, uid, Date.now(), scope === "decorShop"));
  if (scope === "rank" || scope === "people" || scope === "fan")
    await settleAuctions(db, now);
  if (scope === "rank")
    return reply({
      rows: await rankings(
        db,
        url.searchParams.get("metric") ?? "",
        url.searchParams.get("period") ?? "all",
        now,
      ),
    });
  if (scope === "people")
    return reply({
      rows: await people(db, uid, url.searchParams.get("q") ?? ""),
    });
  if (scope === "fan") {
    const fan = await publicFan(db, uid, url.searchParams.get("id") ?? "");
    return reply({ fan }, fan ? 200 : 404);
  }
  if (!uid) return reply({ account: null });
  await beginVisit(db, uid, now);
  return reply({ account: await getAccount(db, uid, now) });
}
export async function POST(req: Request) {
  const uid = req.headers.get("oai-authenticated-user-id");
  if (!uid) return reply({ message: "Đăng nhập để lưu hoạt động." }, 401);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return reply({}, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply({}, 415);
  if (Number(req.headers.get("content-length")) > 210000)
    return reply({ message: "Ảnh quá lớn. Hãy chọn ảnh nhỏ hơn." }, 413);
  const b = (await req.json().catch(() => null)) as Record<
    string,
    unknown
  > | null;
  if (!b || Array.isArray(b) || typeof b.action !== "string")
    return reply({}, 400);
  const db = dbSession(),
    now = Date.now();
  try {
    await beginVisit(db, uid, now);
    if (b.action === "preview")
      return reply({ gift: await giftPreview(db, uid, b.code, now) });
    const message = await mutate(
      db,
      uid,
      b,
      ["bidCard", "bidDecor"].includes(b.action) ? Date.now() : now,
    );
    return reply({ message, account: await getAccount(db, uid, Date.now()) });
  } catch (e) {
    if (e instanceof Notice) return reply({ message: e.message }, 409);
    throw e;
  }
}
