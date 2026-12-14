import assert from "node:assert/strict";
import { readFileSync, existsSync, readdirSync } from "node:fs";
import { dispatch } from "../.cam-build/handler.mjs";
import { fixture } from "./fixture.mjs";
import { transact } from "../server/database.mjs";
const ctx = fixture();
const base = "https://app.example";
const request = (id, path, body, origin = base) =>
  dispatch(
    new Request(base + path, {
      method: body ? "POST" : "GET",
      headers: {
        origin,
        "content-type": "application/json",
        "oai-authenticated-user-id": "old/test",
      },
      body: body ? JSON.stringify(body) : undefined,
    }),
    { ...ctx, user: id ? { id } : null },
  );
const fetchJson = async (...args) => {
  const r = await request(...args);
  assert.equal(r.status, 200);
  return r.json();
};
const account = async (id) => (await fetchJson(id, "/api/cam")).account;
const a = "a",
  b = "b";
assert.equal(await account(null), null);
await transact(ctx, async (db) => {
  for (const t of [
    "cam_members",
    "cam_entries",
    "cam_items",
    "cam_chat_messages",
    "cam_album_packs",
    "cam_picks",
    "cam_chests",
    "cam_studios",
  ])
    assert.equal(db.prepare("SELECT COUNT(*) n FROM " + t).get().n, 0);
});
assert.equal(
  (await request(null, "/api/cam", { action: "checkin" })).status,
  401,
);
assert.equal(
  (
    await request(
      a,
      "/api/cam",
      { action: "checkin" },
      "https://another.example",
    )
  ).status,
  403,
);
const profiles = await Promise.all([account(a), account(a)]);
assert.equal(profiles[0].id, profiles[1].id);
ctx.founder = profiles[0].id;
assert.equal(profiles[0].balance, 1000);
const fresh = await account(b);
assert.notEqual(ctx.founder, fresh.id);
assert.equal(fresh.balance, 1000);
assert.equal(fresh.studio.chests.length, 8);
assert.equal((await fetchJson(a, "/api/stand")).admin, true);
assert.equal((await fetchJson(b, "/api/stand")).admin, false);
console.log(
  "OK · empty store, new accounts, founder, protected routes and initial gifts",
);
const open = { action: "openChest", code: fresh.studio.chests[0].code };
const race = await Promise.all([
  request(b, "/api/cam", open),
  request(b, "/api/cam", open),
]);
assert.deepEqual(race.map((r) => r.status).sort(), [200, 409]);
const changed = await account(b);
assert.equal(changed.studio.chests.filter((c) => c.opened).length, 1);
assert.equal(changed.balance, fresh.balance);
assert.equal(
  (await request(b, "/api/cam", { action: "buyChest" })).status,
  409,
);
await fetchJson(b, "/api/cam", { action: "checkin" });
assert.equal((await request(b, "/api/cam", { action: "checkin" })).status, 409);
await fetchJson(b, "/api/cam", {
  action: "profile",
  name: "Thử Cảm",
  favorite: "",
  visible: true,
});
await fetchJson(b, "/api/stand", {
  action: "send",
  body: "Xin chào!",
  receipt: crypto.randomUUID(),
});
assert.equal((await fetchJson(a, "/api/stand")).messages.length, 1);
for (const p of [
  "/api/cam?scope=people",
  "/api/cam?scope=rank&metric=albums",
  "/api/cam?scope=rank&metric=xp",
  "/api/cam?scope=fan&id=" + fresh.id,
  "/api/cam?scope=cardShop",
  "/api/cam?scope=decorShop",
  "/api/football",
  "/api/stand?mode=profile",
])
  await fetchJson(b, p);
await transact(ctx, async (db) => {
  assert.equal(
    db.prepare("pragma integrity_check").get().integrity_check,
    "ok",
  );
  assert.equal(db.prepare("pragma foreign_key_check").all().length, 0);
  assert.equal(db.prepare("SELECT count(*) n from cam_members").get().n, 2);
});
console.log(
  "OK · concurrent opens, saved inventory, attendance, chat, rankings, collections, both shops, SQLite integrity",
);
const html = readFileSync("dist/index.html", "utf8");
for (const [, name] of html.matchAll(/(?:src|href)="\/([^"]+)"/g))
  assert(existsSync("dist/" + name));
assert(!existsSync("dist/server"));
const client = readdirSync("dist/assets")
  .filter((s) => s.endsWith(".js"))
  .map((s) => readFileSync("dist/assets/" + s, "utf8"))
  .join("\n");
for (const txt of [
  "signin-with-chatgpt",
  "signout-with-chatgpt",
  "CAM_DATA_KEY",
  "nl_transfers",
  "server/seed.json",
  "oai-authenticated-user-id",
])
  assert(!client.includes(txt), txt);
assert(client.includes("/dang-nhap?return_to="));
assert(client.includes("/dang-xuat"));
console.log("OK · browser bundle, route rewrites and private file separation");

const { build } = await import("esbuild");
const view = await build({
  entryPoints: ["client/Gate.tsx"],
  jsx: "automatic",
  platform: "node",
  format: "esm",
  bundle: true,
  packages: "external",
  write: false,
  define: { "process.env.NODE_ENV": '"production"' },
});
const { writeFileSync, rmSync } = await import("node:fs");
const output = new URL("../.cam-build/validate-views.mjs", import.meta.url);
writeFileSync(output, view.outputFiles[0].contents);
try {
  const { Gate } = await import(output.href);
  const { createElement } = await import("react");
  const { renderToStaticMarkup } = await import("react-dom/server");
  for (const initial of [
    "login",
    "signup",
    "leave",
    "recover",
    "saved",
    "setup",
  ]) {
    const markup = renderToStaticMarkup(createElement(Gate, { initial }));
    assert(markup.includes("<h1>") && markup.includes("<button"));
    if (initial === "signup") assert(markup.includes('name="username"'));
  }
  console.log("OK · rendered 6 login, recovery and status views");
} finally {
  rmSync(output, { force: true });
}

await import("./test-auth.mjs");
