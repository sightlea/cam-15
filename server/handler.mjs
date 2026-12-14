import { blobStore } from "./store.mjs";
import { auth, sessionUser } from "./auth.mjs";
import { scoped } from "./bindings.mjs";
import { transact } from "./database.mjs";
import { createHash } from "node:crypto";
import * as cam from "../nguon-goc/app/api/cam/route.ts";
import * as stand from "../nguon-goc/app/api/stand/route.ts";
import * as avatar from "../nguon-goc/app/api/avatar/route.ts";
import * as matches from "../nguon-goc/app/api/football/route.ts";
import * as refresh from "../nguon-goc/app/api/football/refresh/route.ts";
import { settleAuctions } from "../nguon-goc/lib/card-shop-server.ts";

const routes = new Map([
  ["/api/cam", cam],
  ["/api/stand", stand],
  ["/api/avatar", avatar],
  ["/api/football", matches],
  ["/api/football/refresh", refresh],
]);
const reply = (value, status = 200) =>
  Response.json(value, {
    status,
    headers: { "Cache-Control": "private, no-store", Vary: "Cookie" },
  });
export async function dispatch(request, ctx) {
  const url = new URL(request.url),
    path = url.pathname.replace(/\/+$/, ""),
    method = request.method;
  const route = routes.get(path);
  const isAuth = path === "/api/auth";
  if (!route && path !== "/api/session" && !isAuth)
    return reply({ message: "Không tìm thấy." }, 404);
  if (
    route
      ? !["GET", "POST"].includes(method) || typeof route[method] !== "function"
      : method !== (isAuth ? "POST" : "GET")
  )
    return reply({}, 405);
  const post = method === "POST",
    h = request.headers;
  if (
    post &&
    (h.get("origin") !== url.origin || h.get("sec-fetch-site") === "cross-site")
  )
    return reply({}, 403);
  if (
    post &&
    !/^application\/json(?:\s*;|$)/i.test(h.get("content-type") || "")
  )
    return reply({}, 415);
  const cap = isAuth ? 2500 : path === "/api/stand" ? 6000 : 210000;
  if (post && Number(h.get("content-length")) > cap) return reply({}, 413);
  const body = post ? await request.text() : undefined;
  if (post && Buffer.byteLength(body) > cap) return reply({}, 413);
  return transact(ctx, async (raw, db) => {
    if (isAuth) return auth(raw, request, body, reply);
    const id = ctx.user?.id || sessionUser(raw, request);
    const player = id
      ? createHash("sha256")
          .update("vercel:" + id)
          .digest("hex")
      : null;
    if (post && !player)
      return reply({ message: "Đăng nhập để tiếp tục." }, 401);
    if (path === "/api/session") return reply({ signed: !!player });
    // Rebuild every internal request. Never forward an inbound identity header.
    const headers = new Headers();
    if (player) headers.set("oai-authenticated-user-id", player);
    if (post) {
      headers.set("content-type", "application/json");
      headers.set("origin", url.origin);
    }
    const replyFromRoute = await scoped(db, ctx.founder || "", () =>
      route[method](new Request(url, { method, headers, body })),
    );
    if (path === "/api/football/refresh" && replyFromRoute.ok)
      await settleAuctions(db, Date.now());
    replyFromRoute.headers.set("Cache-Control", "private, no-store");
    replyFromRoute.headers.set("Vary", "Cookie");
    return replyFromRoute;
  });
}
export async function handle(req) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      return reply(
        { message: "Dự án cần kết nối Vercel Blob ở chế độ Private." },
        503,
      );
    const preview = process.env.VERCEL_ENV !== "production";
    const project = process.env.VERCEL_PROJECT_ID || "cam";
    const ctx = {
      store: blobStore(project + (preview ? "/preview/" : "/live/")),
      founder: preview ? "" : process.env.CAM_FOUNDER_ID?.trim() || "",
    };
    return await dispatch(req, ctx);
  } catch (error) {
    // Never log headers, player records, codes or environment values.
    console.error("Cam: request not committed.", error?.name, error?.message);
    return reply(
      {
        message:
          "Chưa kết nối được dữ liệu Cảm. Kiểm tra cấu hình máy chủ rồi thử lại.",
      },
      503,
    );
  }
}
