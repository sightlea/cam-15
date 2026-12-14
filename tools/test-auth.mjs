import assert from "node:assert/strict";
import { dispatch } from "../runtime/handler.mjs";
import { fixture } from "./fixture.mjs";
import { blobStore } from "../server/store.mjs";
import { BlobPreconditionFailedError } from "@vercel/blob";
const root = "https://cam.example";
const ctx = fixture();
const call = (path, cookie = "", body) =>
  dispatch(
    new Request(root + "/api/" + path, {
      method: body ? "POST" : "GET",
      headers: { cookie, origin: root, "content-type": "application/json" },
      body: body ? JSON.stringify(body) : undefined,
    }),
    ctx,
  );
const user = { username: "fan_15", password: crypto.randomUUID() };
const retry = { ...user, action: "login" };
const register = await call("auth", "", { ...user, action: "signup" });
assert.equal(register.status, 200);
const { backup } = await register.json();
assert.equal(backup.length, 32);
const cookie = (res) => res.headers.get("set-cookie").split(";")[0];
const session = cookie(register);
assert(register.headers.get("set-cookie").includes("HttpOnly; Secure"));
const signed = async (k) => (await (await call("session", k)).json()).signed;
const member = async (k) => (await (await call("cam", k)).json()).account.id;
assert(await signed(session));
const id = await member(session);
assert.equal(
  (await call("auth", "", { ...user, action: "signup" })).status,
  409,
);
assert.equal(
  (await call("auth", "", { ...retry, password: "12345678901" })).status,
  401,
);
const existing = await call("auth", "", retry);
assert.equal(await member(cookie(existing)), id);
assert.equal((await call("auth", session, { action: "leave" })).status, 200);
assert.equal(await signed(session), false);
const reset = {
  action: "recover",
  username: user.username,
  recovery: backup,
  password: crypto.randomUUID(),
};
const newSession = await call("auth", "", reset);
assert.equal(newSession.status, 200);
assert.equal(await signed(cookie(existing)), false);
assert.equal(await member(cookie(newSession)), id);
assert.equal((await call("auth", "", reset)).status, 401);
assert.equal((await call("auth", "", retry)).status, 401);
assert.equal(
  (await call("auth", "", { ...reset, action: "login" })).status,
  200,
);
console.log(
  "OK · signup, session cookies, login, sign-out, recovery, revocation and replay",
);
let version = 0,
  buffer;
const sdk = {
  async get(key, opts) {
    assert.equal(key, "testing/world-v1.cam");
    assert.equal(opts.access, "private");
    assert.equal(opts.useCache, false);
    return version
      ? {
          stream: new Response(buffer).body,
          blob: { etag: String(version) },
          statusCode: 200,
        }
      : null;
  },
  async put(key, bytes, opts) {
    assert.equal(opts.access, "private");
    assert.equal(opts.addRandomSuffix, false);
    if (!opts.allowOverwrite && version) throw Error("Already exists");
    if (opts.allowOverwrite && opts.ifMatch !== String(version))
      throw new BlobPreconditionFailedError();
    buffer = Buffer.from(bytes);
    return { etag: String(++version) };
  },
};
const store = blobStore("testing/", sdk);
const req = new Request(root + "/api/session");
for (const res of await Promise.all([
  dispatch(req, { store }),
  dispatch(req, { store }),
]))
  assert.equal(res.status, 200);
assert.equal(version, 1);
assert.equal(
  (await store.set("world-v1.cam", Buffer.from("test"), { onlyIfMatch: "old" }))
    .modified,
  false,
);
const result = await dispatch(new Request(root + "/api/cam"), {
  store,
  user: { id: "local-test" },
});
assert.equal(result.status, 200);
assert.equal(version, 2);
for (const name of [
  "auth",
  "session",
  "cam",
  "stand",
  "football",
  "avatar",
  "football/refresh",
]) {
  const { default: handler } = await import("../api/" + name + ".js");
  assert.equal(typeof handler.fetch, "function");
}
console.log(
  "OK · private storage adapter, initial race, stale write, 7 Vercel entrypoints",
);
