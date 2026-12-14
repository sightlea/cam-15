// Run from the project root with node scripts/test-fan-room.cjs. Isolated, disposable D1.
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
const { getAccount, mutate, beginVisit } = require("../lib/account.ts");
const { shopWindow, settleAuctions } = require("../lib/card-shop-server.ts");
const { shopStart, shopSpan } = require("../lib/card-shop.ts");
const { vietnamDay } = require("../lib/rules.ts");
const { cards } = require("../lib/catalog.ts");
const { Miniflare } = require("miniflare");
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch() {return new Response('ok')}}",
  d1Databases: ["DB"],
  compatibilityDate: "2026-05-15",
});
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
  const {
    designs,
    teams,
    boxNames,
    chestRates,
    edition,
    piece,
    rarities,
    place,
    slotGroup,
    boxHas,
    area,
  } = require("../lib/fan.ts");
  const { ensureCases, chestTier } = require("../lib/fan-server.ts"),
    { publicFan } = require("../lib/community.ts");
  assert.equal(new Set(teams.map((t) => t.badge)).size, 126);
  assert.equal(new Set(designs.map((d) => d.base)).size, 756);
  assert.equal(teams.filter((t) => t.league === "nba").length, 30);
  assert.equal(boxNames.length, 8);
  const tally = [0, 0, 0, 0, 0];
  for (let v = 0; v < 10000; v++) tally[chestTier(v)]++;
  assert.deepEqual(tally, [9000, 800, 170, 28, 2]);
  assert.deepEqual(tally, chestRates);
  console.log(
    "PASS exact Common, Rare, Epic, Legendary, Founder distribution across 10,000 draw values",
  );
  for (const t of teams) {
    assert.ok(fs.existsSync("public/crests/" + t.badge + ".webp"), t.name);
    const sorts = designs.filter((d) => d.team === t).map((d) => d.kind);
    assert.deepEqual(sorts, ["shirt", "shorts", "socks", "badge", "rug"]);
  }
  for (let i = 0; i < 8; i++)
    assert.ok(fs.existsSync("public/fan/thumb/case-" + i + ".webp"));
  for (let i = 0; i < 12; i++)
    assert.ok(fs.existsSync("public/fan/grounds/" + i + ".svg"));
  const ids = new Set();
  for (const d of designs) {
    assert.ok(fs.existsSync("public/fan/thumb/" + d.base + ".webp"));
    for (let i = 0; i < rarities.length; i++) {
      const p = edition(d, i);
      assert.deepEqual(piece(p.id), p);
      assert.equal(area(Object.keys(place({}, p))[0]), slotGroup(p.kind));
      ids.add(p.id);
    }
  }
  assert.equal(ids.size, 3780);
  console.log(
    "PASS 126 teams, 756 assets and 3,780 distinct compatible editions",
  );
  const start = shopStart(Date.now() + 365 * 86400000) + 1000,
    day = vietnamDay(start);
  const view = (u, t = start) => getAccount(session(), u, t),
    act = (u, b, t = start) => mutate(session(), u, b, t);
  for (const id of ["alice", "bob", "eve"])
    await sql(
      "INSERT INTO cam_members(player,public_id,joined,opening_hundredths,visible) VALUES(?,?,?,?,1)",
      id,
      id,
      day,
      id === "eve" ? 300000 : 600000,
    ).run();
  await Promise.all([
    ensureCases(session(), start),
    ensureCases(session(), start),
  ]);
  await beginVisit(session(), "new", start);
  for (const u of ["alice", "bob", "new"]) {
    const {
      studio: { chests },
    } = await view(u);
    assert.equal(chests.length, 8);
    assert.equal(new Set(chests.map((x) => x.box)).size, 8);
    assert.ok(chests.every((c) => !c.opened && c.item === null && !c.assigned));
  }
  const gifts = (await view("alice")).studio.chests;
  await beginVisit(session(), "alice", start + 5);
  assert.deepEqual((await view("alice")).studio.chests, gifts);
  const open = (code) => act("alice", { action: "openChest", code });
  const race = await Promise.allSettled([
    open(gifts[0].code),
    open(gifts[0].code),
  ]);
  assert.equal(race.filter((r) => r.status === "fulfilled").length, 1);
  for (const c of gifts.slice(1)) await open(c.code);
  const a = await view("alice");
  assert.ok(
    a.studio.chests.every(
      (c) =>
        c.opened &&
        boxHas(piece(c.item), c.box) &&
        a.owned.some((i) => i.item === c.item),
    ),
  );
  assert.equal(a.balance, 6000);
  console.log(
    "PASS one welcome grant per category for existing and new accounts, immutable contents, concurrent openings",
  );
  const p = edition(designs[0], 2);
  const order = {
    action: "buyChest",
    item: p.id,
    box: p.box,
    code: "order/1234567890123456",
  };
  await assert.rejects(act("alice", order));
  await assert.rejects(act("alice", { action: "buy", item: "scarf-red" }));
  await assert.rejects(open(order.code));
  assert.equal((await view("alice")).balance, 6000);
  const before = a.owned.find((i) => i.item === p.id)?.copies || 0;
  for (const key of [order.code, "gift15/old"]) {
    await sql(
      "INSERT INTO cam_chests(player,code,box,item,received) VALUES(?,?,?,?,?)",
      "alice",
      key,
      p.box,
      p.id,
      start - 1000,
    ).run();
    const sealed = (await view("alice")).studio.chests.find(
      (c) => c.code === key,
    );
    assert.equal(sealed.item, key === order.code ? p.id : null);
    await assert.rejects(act("bob", { action: "openChest", code: key }));
    await act("alice", {
      action: "openChest",
      code: key,
      item: "fake",
      box: 7,
      tier: 4,
    });
    await assert.rejects(open(key));
    assert.equal(
      (await view("alice")).studio.chests.find((c) => c.code === key).item,
      p.id,
    );
  }
  assert.equal(
    (await view("alice")).owned.find((i) => i.item === p.id).copies,
    before + 2,
  );
  assert.equal((await view("alice")).balance, 6000);
  console.log(
    "PASS retired shop actions, existing fixed orders, private legacy gifts, duplicate receipts",
  );
  const ids5 = [...new Set(cards.map((c) => c.collection))].map(
    (col) => cards.find((c) => c.collection === col).id,
  );
  for (const c of cards)
    if (!ids5.includes(c.id) && ids5.length < 5) ids5.push(c.id);
  const look = { shirt: p.id, number: "27", print: "CẢM", sign: "Ánh đèn" };
  for (const [i, id] of ids5.slice(0, 5).entries()) {
    await sql(
      "INSERT INTO cam_items(player,item,kind,source,stamp) VALUES(?,?,'card','demo',?)",
      "alice",
      id,
      start,
    ).run();
    look["card" + (i + 1)] = id;
  }
  const save = (slot, look, revision = 0) =>
    act("alice", { action: "saveStudio", slot, look, revision });
  await assert.rejects(save("active", { face: p.id }));
  await assert.rejects(save("active", { card1: p.id }));
  await assert.rejects(
    save("active", {
      shirt: edition(
        designs.find(
          (d) =>
            d.kind === "shirt" &&
            !a.owned.some((x) => x.item === edition(d, 3).id) &&
            d.base !== p.base,
        ),
        3,
      ).id,
    }),
  );
  await save("active", look);
  await save("kit1", { shirt: p.id });
  await save("room3", { card1: look.card1 });
  await assert.rejects(save("kit5", { card1: look.card1 }));
  await assert.rejects(save("active", {}));
  await save("active", look, 1);
  const room = await view("alice");
  assert.equal(room.studio.revision, 2);
  assert.deepEqual(room.studio.look, look);
  assert.deepEqual(room.pins, ids5.slice(0, 5));
  assert.equal(room.studio.presets.kit1.shirt, p.id);
  const pub = await publicFan(session(), null, "alice");
  assert.deepEqual(pub.room, look);
  assert.equal(pub.chests, undefined);
  await sql("UPDATE cam_members SET visible=0 WHERE player=?", "alice").run();
  assert.equal(await publicFan(session(), null, "alice"), null);
  console.log(
    "PASS 5 cross-season cards, loadouts, stale tab, ownership, privacy and slot validation",
  );
  await act("alice", { action: "buy", item: "shirt-basic" });
  await act("alice", { action: "equip", item: "shirt-basic" });
  assert.equal((await view("alice")).studio.look.shirt, "shirt-basic");
  await act("alice", { action: "equip", item: "shirt-basic", remove: true });
  assert.equal((await view("alice")).studio.look.shirt, undefined);
  assert.equal((await view("alice")).studio.look.card5, look.card5);
  console.log("PASS original wardrobe equipment synced into the active room");
  const decor = await shopWindow(session(), "eve", start, true),
    players = await shopWindow(session(), "eve", start, false);
  assert.equal(new Set(decor.stock.map((s) => piece(s.item).base)).size, 9);
  assert.ok(players.stock.every((s) => !piece(s.item)));
  const bid = (u, item, price = 1500, action = "bidDecor", t = start) =>
    act(u, { action, item, price, starts: decor.starts }, t);
  const lot = decor.stock[0].item,
    card = players.stock[0].item;
  await assert.rejects(bid("eve", card));
  await assert.rejects(bid("eve", lot, 1500, "bidCard"));
  await bid("eve", lot);
  await bid("eve", card, 1500, "bidCard");
  assert.equal((await view("eve")).held, 3000);
  assert.equal((await view("eve")).balance, 0);
  await assert.rejects(act("eve", order));
  await bid("bob", lot, 1550, "bidDecor", decor.ends - 31 * 60000);
  assert.equal((await view("eve")).balance, 1500);
  await assert.rejects(act("eve", order));
  const held = await shopWindow(
    session(),
    "bob",
    decor.ends - 30 * 60000,
    true,
  );
  assert.equal(held.stock[0].closes, decor.ends - 28 * 60000);
  await Promise.all([
    settleAuctions(session(), decor.ends),
    settleAuctions(session(), decor.ends),
  ]);
  const winner = await view("bob", decor.ends);
  assert.equal(winner.balance, 4450);
  assert.equal(winner.held, 0);
  assert.equal(winner.owned.find((i) => i.item === lot).kind, "gear");
  assert.equal((await view("eve", decor.ends)).balance, 1500);
  assert.equal(
    (await view("eve", decor.ends)).owned.find((i) => i.item === card).kind,
    "card",
  );
  console.log(
    "PASS two isolated auction catalogs, shared available funds, 3-minute extensions and single settlement",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mf.dispose());
