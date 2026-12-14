// Run from the project root with node scripts/test-stand.cjs. Isolated, disposable D1.
const fs = require("node:fs"),
  ts = require("typescript"),
  assert = require("node:assert/strict");
require.extensions[".ts"] = (m, f) =>
  m._compile(
    ts.transpileModule(fs.readFileSync(f, "utf8"), {
      compilerOptions: {
        module: ts.ModuleKind.CommonJS,
        esModuleInterop: true,
        target: ts.ScriptTarget.ES2022,
      },
    }).outputText,
    f,
  );
const { cards, collections } = require("../lib/catalog.ts");
const { Miniflare } = require("miniflare");
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch() {return new Response('ok')}}",
  d1Databases: ["DB"],
  compatibilityDate: "2026-05-15",
});
const {
  member,
  chatViewer,
  standPreferences,
  readStand,
  updateStand,
  moderation,
} = require("../lib/stand-server.ts");
const { loadPhoto } = require("../lib/avatar.ts");
const { sampleFive, five } = require("../lib/nba-2026.ts");
async function run() {
  const storage = await mf.getD1Database("DB"),
    session = () => storage.withSession("first-primary"),
    db = session();
  for (const f of fs
    .readdirSync("drizzle")
    .filter((f) => f.endsWith(".sql"))
    .sort())
    await db.batch(
      fs
        .readFileSync("drizzle/" + f, "utf8")
        .split("--> statement-breakpoint")
        .map((s) => s.trim())
        .filter(Boolean)
        .map((q) => db.prepare(q)),
    );
  const sql = (q, ...args) => db.prepare(q).bind(...args);
  const owner = "public-h";
  let t = Date.parse("2026-12-13T00:00:00+07:00");
  for (const name of ["a", "b", "h"])
    await sql(
      "INSERT INTO cam_members(player,public_id,nickname,joined,opening_hundredths) VALUES(?,?,?,'2026-12-10',0)",
      "private-" + name,
      "public-" + name,
      "Nickname " + name,
    ).run();
  const viewer = (name) =>
    chatViewer(session(), name ? "private-" + name : null, owner, t);
  const read = async (name, size = 40, after = 0) =>
    readStand(session(), await viewer(name), owner, size, after);
  const act = async (name, action, b = {}) =>
    updateStand(
      session(),
      member(await viewer(name)),
      owner,
      { action, ...b },
      t,
    );
  const say = (who, body, opts = {}) =>
    act(who, "send", { body, receipt: crypto.randomUUID(), ...opts });
  const prefs = async (name) =>
    standPreferences(session(), member(await viewer(name)));
  const admin = member(await viewer("h"));
  assert.equal(admin.admin, true);
  assert.equal((await prefs("h")).title, "founder");
  assert.equal((await prefs("a")).title, "rookie");
  // A nickname change or reuse cannot transfer the founder role.
  await sql(
    "UPDATE cam_members SET nickname='New owner name' WHERE player='private-h'",
  ).run();
  await sql(
    "UPDATE cam_members SET nickname='Nickname h' WHERE player='private-b'",
  ).run();
  assert.equal((await viewer("b")).admin, false);
  assert.equal((await viewer("h")).admin, true);
  assert.equal((await chatViewer(db, "private-h", "", t)).admin, false);
  assert.equal((await read()).messages.length, 0);
  await assert.rejects(say(null, "hello"), /Đăng nhập/);
  await assert.rejects(act("a", "profile", { title: "founder" }), /chưa mở/);
  await assert.rejects(say("a", "", { card: cards[0].id }), /sở hữu/);
  await assert.rejects(say("a", "", { slot: 4 }), /lưu đội/);
  await assert.rejects(say("a", "x".repeat(251)), /250/);
  await assert.rejects(say("a", "foo@example.com"), /liên kết/);
  const ids = collections["epl-2324"].cards.concat(
    collections["nba-2627"].cards.slice(0, 20),
  );
  await db.batch(
    ids.map((c) =>
      sql(
        "INSERT INTO cam_items(player,item,kind,club,source,stamp) VALUES('private-a',?,'card',?,'test',?)",
        c.id,
        c.club,
        t,
      ),
    ),
  );
  await sql(
    "INSERT INTO cam_equipped VALUES('private-a','frame',?)",
    sampleFive[0],
  ).run();
  await sql(
    "INSERT INTO cam_avatars VALUES('private-a','img',?)",
    new Uint8Array([1, 2, 3]),
  ).run();
  await sql(
    "INSERT INTO cam_entries VALUES('private-a','e','2026-12-13',?,0,401)",
    t,
  ).run();
  assert.deepEqual((await prefs("a")).unlocked, [
    "rookie",
    "collector",
    "basketball",
    "champions",
  ]);
  await act("a", "profile", { title: "basketball", photo: false });
  const receipt = crypto.randomUUID();
  await say("a", "Thẻ mình thích", { card: ids[0].id, receipt });
  await say("a", "Thẻ mình thích", { card: ids[0].id, receipt });
  await assert.rejects(say("a", "dòng 2"), /3 giây/);
  const feed = await read("b"),
    first = feed.messages[0];
  assert.equal(feed.messages.length, 1);
  assert.equal(first.author.title, "basketball");
  assert.equal(first.author.level, 5);
  assert.equal(first.author.equipped.frame, sampleFive[0]);
  assert.equal(first.author.avatar, null);
  assert(!JSON.stringify(feed).includes("private-"));
  assert.equal(await loadPhoto(db, null, "public-a", "img"), null);
  await act("a", "profile", { title: "basketball", photo: true });
  assert.equal((await read()).messages[0].author.avatar, "img");
  assert(await loadPhoto(db, null, "public-a", "img"));
  await act("a", "profile", { title: "basketball", photo: false });
  assert.equal(await loadPhoto(db, null, "public-a", "img"), null);
  assert.equal((await read()).messages[0].author.avatar, null);
  await say("b", "@Nickname a đẹp đó", { reply: first.id });
  await act("b", "react", { id: first.id, emoji: "🔥" });
  const updated = await read("b");
  assert.equal(updated.messages[1].parent.name, first.author.name);
  assert.equal(updated.unread, 1);
  assert.equal((await read("b", 0, first.id)).unread, 0);
  assert.equal(updated.messages[0].reactions[0].mine, true);
  assert.equal((await read()).messages[0].reactions[0].mine, false);
  await act("b", "react", { id: first.id, emoji: "" });
  assert.equal((await read()).messages[0].reactions.length, 0);
  console.log(
    "PASS login, ownership, avatar visibility, titles, level, replies, reactions, unread, nonce, spam and limits",
  );
  await act("b", "report", { id: first.id, reason: "Spam hoặc quảng cáo" });
  await assert.rejects(moderation(db, await viewer("b"), t), /quản trị/);
  assert.equal((await moderation(db, admin, t)).reports.length, 1);
  for (const action of ["pin", "unpin", "mute", "delete", "resolve"])
    await assert.rejects(
      act("b", action, { id: first.id, target: "public-a" }),
    );
  await act("h", "pin", { id: first.id });
  assert.equal((await read(null, 1)).pinned.id, first.id);
  await act("b", "block", { target: "public-a" });
  const hidden = await read("b");
  assert.equal(hidden.messages.length, 1);
  assert.equal(hidden.pinned, null);
  assert.equal(hidden.messages[0].parent.name, "");
  await act("b", "unblock", { target: "public-a" });
  assert.equal((await read("b")).messages.length, 2);
  await act("h", "mute", { target: "public-a", period: "day" });
  t += 4000;
  await assert.rejects(say("a", "hello"), /hạn chế/);
  await act("h", "unmute", { target: "public-a" });
  await assert.rejects(
    say("a", "Thẻ mình thích", { card: ids[0].id }),
    /30 giây/,
  );
  await sql(
    "INSERT INTO cam_squads(player,slot,title,formation,cards,captain,updated) VALUES('private-a',4,'Đội A',?,?,?,?)",
    five,
    JSON.stringify(sampleFive),
    sampleFive[0],
    t,
  ).run();
  await say("a", "", { slot: 4 });
  assert.deepEqual((await read()).messages.at(-1).squad.cards, sampleFive);
  await act("h", "delete", { id: first.id });
  assert.equal((await read()).pinned, null);
  assert.equal((await moderation(db, admin, t)).reports.length, 0);
  assert.equal((await read()).messages[0].parent.name, "");
  const attempts = await Promise.allSettled(
    ["1", "2", "3", "4"].map((m) => say("h", m)),
  );
  assert.equal(attempts.filter((r) => r.status === "fulfilled").length, 1);
  console.log(
    "PASS owner-only moderation, pin, block, unmute, queue, deletion, squad snapshot and simultaneous rate limiting",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mf.dispose());
