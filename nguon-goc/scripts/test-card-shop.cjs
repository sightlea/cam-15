// Run from the project root with node scripts/test-card-shop.cjs. Isolated, disposable D1.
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
const {
  getAccount,
  mutate,
  beginVisit,
  giftPreview,
} = require("../lib/account.ts");
const {
  shopWindow,
  selectShopCards,
  settleAuctions,
} = require("../lib/card-shop-server.ts");
const {
  shopStart,
  shopSpan,
  shopLaunch: zero,
  shopSeries,
} = require("../lib/card-shop.ts");
const { retireTickets, issueMatchRewards } = require("../lib/free-picks.ts");
const { rankings } = require("../lib/community.ts");
const { vietnamDay } = require("../lib/rules.ts");
const { cards, collections } = require("../lib/catalog.ts");
const { Miniflare } = require("miniflare");
const mf = new Miniflare({
  modules: true,
  script: "export default {fetch() {return new Response('ok')}}",
  d1Databases: ["DB"],
  compatibilityDate: "2026-05-15",
});
const byId = new Map(cards.map((c) => [c.id, c]));
async function run() {
  assert.equal(zero, Date.UTC(2026, 11, 12, 17));
  for (let i = 0; i < 10; i++) {
    const start = zero + i * 21600000;
    assert.equal(shopStart(start), start);
    assert.equal(shopStart(start + 21599999), start);
  }
  for (let i = 0; i < 100; i++) {
    const pick = selectShopCards().map((id) => byId.get(id));
    assert.equal(new Set(pick.map((c) => c.name)).size, 9);
    for (const s of shopSeries)
      assert.equal(pick.filter((c) => c.collection === s).length, 3);
  }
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
  // Fixed Vietnam-time shop windows in the future also exercise the DB clock guard.
  const start = shopStart(Date.now() + 365 * 86400000),
    min = 60000;
  const finish = start + shopSpan,
    lock = finish - 30 * min,
    day = vietnamDay(start);
  const users = Array.from({ length: 12 }, (_, i) => "bidder" + i);
  const add = async (id, buns = 5000) =>
    sql(
      "INSERT INTO cam_members(player,public_id,joined,opening_hundredths) VALUES(?,?,?,?)",
      id,
      id,
      day,
      buns * 100,
    ).run();
  const member = (name, t = start) => getAccount(session(), name, t);
  const runAs = (u, b, t = start) => mutate(session(), u, b, t);
  for (const id of [
    ...users,
    "a",
    "b",
    "c",
    "old",
    "gift",
    "daily",
    "auction",
    "collector",
    "had",
    "noCredit",
  ])
    await add(id, id === "noCredit" ? 0 : 5000);
  await add("exact", 1500);
  await add("short", 1499);
  const oldId = cards[0].id;
  for (let i = 0; i < 3; i++)
    await sql(
      "INSERT INTO cam_packs(player,code,series,received,opened,receipt,card,buns,tickets,duplicate) VALUES('old',?,'epl-2324',?,?,?,?,110,2,?)",
      "legacy-" + i,
      start - 30,
      start - 25,
      "opened" + i,
      oldId,
      i === 0 ? 0 : 1,
    ).run();
  await sql(
    "INSERT INTO cam_items(player,item,kind,club,source,stamp) VALUES('old',?,'card',?,'old',?)",
    oldId,
    cards[0].club,
    start - 25,
  ).run();
  await sql(
    "INSERT INTO cam_packs(player,code,series,received) VALUES('old','sealed','epl-2627',?)",
    start - 30,
  ).run();
  await sql("INSERT INTO cam_tickets VALUES('daily',?,5)", day).run();
  await sql(
    "INSERT INTO cam_redemptions VALUES('gift','PHIEUCAM',?,?,2,'foo')",
    start - 5,
    day,
  ).run();
  const fixture = (id, league, kick, status = "scheduled", out = null) =>
    sql(
      "INSERT INTO cam_matches(id,league,kickoff,home,away,status,outcome) VALUES(?,?,?,'Home','Away',?,?)",
      id,
      league,
      kick,
      status,
      out,
    ).run();
  for (let i = 0; i < 15; i++) {
    const past = i < 7;
    await fixture(
      "m" + i,
      "c1",
      past ? start - 5000 : start + min,
      past ? "final" : i === 14 ? "postponed" : "live",
      past ? "home" : null,
    );
    await sql(
      "INSERT INTO cam_picks(player,fixture,choice,day,stamp) VALUES('old',?,'home',?,?)",
      "m" + i,
      past ? vietnamDay(start - 86400000) : day,
      start - 10000,
    ).run();
  }
  await Promise.all([1, 2, 3].map(() => retireTickets(session(), start)));
  const previous = await member("old");
  assert.equal(previous.exchange.credit, 200);
  assert.equal(previous.balance, 5200);
  assert.equal(previous.packs.length, 4);
  assert.equal(previous.owned[0].copies, 3);
  assert.equal((await member("daily")).balance, 5000);
  assert.equal((await member("gift")).balance, 5200);
  assert.equal((await member("daily")).exchange, null);
  await runAs("old", { action: "openPack", code: "sealed" });
  const opened = await member("old");
  assert.equal(
    opened.balance,
    5200 + opened.packs.find((p) => p.code === "sealed").buns,
  );
  assert(!opened.packs.some((p) => "tickets" in p));
  await retireTickets(db, start + 86400000);
  assert.equal((await member("old")).balance, opened.balance);
  await assert.rejects(giftPreview(db, "a", "PHIEUCAM", zero));
  await runAs("a", { action: "redeem", code: "CAMKHAIMAC" }, zero);
  assert.equal((await member("a")).balance, 5100);
  await assert.rejects(
    runAs("a", { action: "redeem", code: "CAMKHAIMAC" }, zero),
  );
  console.log(
    "PASS one credit per member, over-five usage by day, cancelled slots, promo and login distinction, unopened and duplicate receipts",
  );
  const pick = (id, choice, extra = {}) =>
    runAs("noCredit", { action: "pick", fixture: id, choice, ...extra });
  for (let i = 0; i < 12; i++)
    await fixture(
      "game" + i,
      ["epl", "c1", "nba", "fa"][i % 4],
      start + (i + 1) * min,
    );
  await assert.rejects(pick("game2", "draw"));
  await assert.rejects(pick("game1", "home", { amount: 8 }));
  for (let i = 0; i < 12; i++)
    await pick("game" + i, i === 8 ? "away" : i === 0 ? "draw" : "home");
  await assert.rejects(pick("game1", "home"));
  await fixture("late", "epl", start - 1);
  await assert.rejects(pick("late", "home"));
  await fixture("outside", "nba", start + 49 * 3600000);
  await assert.rejects(pick("outside", "home"));
  assert.equal((await member("noCredit")).balance, 0);
  await sql(
    "UPDATE cam_matches SET status='final',outcome=CASE id WHEN 'game0' THEN 'draw' ELSE 'home' END WHERE id LIKE 'game%' OR id='m7'",
  ).run();
  // This draw already paid its season pack before free chests were added.
  await sql(
    "INSERT INTO cam_album_packs(player,code,series,received) VALUES('noCredit','match/game0','epl-2627',?)",
    start + 14 * min,
  ).run();
  await Promise.all(
    users.slice(0, 3).map(() => issueMatchRewards(session(), start + 15 * min)),
  );
  const stats = await member("noCredit", start + 15 * min);
  assert.deepEqual(stats.stats, {
    settled: 12,
    correct: 11,
    current: 3,
    best: 8,
  });
  const earned = stats.studio.chests.filter((c) => c.code.startsWith("match/"));
  assert.equal(earned.length, 11);
  assert.equal(new Set(earned.map((c) => c.code)).size, 11);
  assert(
    earned.every(
      (c) =>
        c.item === null &&
        !c.opened &&
        c.assigned === 0 &&
        c.box >= 0 &&
        c.box < 8,
    ),
  );
  assert(earned.some((c) => c.code === "match/game0"));
  assert.equal(
    stats.packs.find((p) => p.code === "match/game0").received,
    start + 14 * min,
  );
  assert(earned.some((c) => c.code === "match/game3"));
  assert(!earned.some((c) => c.code === "match/game8"));
  assert.equal(
    (await member("old", start + 15 * min)).studio.chests.filter((c) =>
      c.code.startsWith("match/"),
    ).length,
    0,
  );
  const oneReward = earned[0];
  await runAs(
    "noCredit",
    { action: "openChest", code: oneReward.code },
    start + 15 * min,
  );
  const credited = await member("noCredit", start + 15 * min);
  assert.equal(credited.balance, 0);
  assert.equal(
    credited.studio.chests.filter((c) => c.code.startsWith("match/")).length,
    11,
  );
  assert(
    credited.owned.some(
      (i) =>
        i.kind === "gear" &&
        i.item ===
          credited.studio.chests.find((c) => c.code === oneReward.code).item,
    ),
  );
  assert.equal(stats.packs.length, 8);
  console.log(
    "PASS 11 correct free picks including a draw and FA Cup, 11 free chests plus 8 season packs, no debit, no duplicates",
  );
  assert.equal(stats.packs.filter((p) => p.series === "epl-2627").length, 2);
  assert.equal(stats.packs.filter((p) => p.series === "ucl-2627").length, 3);
  assert.equal(stats.packs.filter((p) => p.series === "nba-2627").length, 3);
  assert.equal(
    (await member("old", start + 15 * min)).packs.filter((p) =>
      p.code.startsWith("match/"),
    ).length,
    1,
  );
  assert.equal(
    (await rankings(db, "right", "all", start + 15 * min))[0].score,
    11,
  );
  assert.equal(
    (await rankings(db, "streak", "all", start + 15 * min)).find(
      (r) => r.id === "noCredit",
    ).score,
    8,
  );
  await Promise.all(
    [1, 2].map(() =>
      runAs(
        "noCredit",
        { action: "openPack", code: "match/game1" },
        start + 16 * min,
      ),
    ),
  );
  const openedMatch = await member("noCredit", start + 16 * min);
  assert.equal(
    openedMatch.balance,
    openedMatch.packs.find((p) => p.code === "match/game1").buns,
  );
  await beginVisit(db, "new-user", start);
  assert.equal((await member("new-user")).packs.length, 5);
  console.log(
    "PASS unlimited free choices, NBA/draw and kickoff checks, historical vs pending, correct/streak/rank and exactly one pack per eligible result",
  );
  const read = (u = null, t = start) => shopWindow(session(), u, t);
  const bid = (u, item, price = 1500, t = start, starts = start) =>
    runAs(u, { action: "bidCard", starts, item, price }, t);
  const windows = await Promise.all(users.map(() => read()));
  for (const w of windows) assert.deepEqual(w.stock, windows[0].stock);
  const [a, b, c, d, e, f, g, h, i] = windows[0].stock.map((o) => o.item);
  await sql(
    "UPDATE cam_shop_stock SET buyer='had',receipt='old-sale',sold_at=? WHERE item=? AND starts=?",
    start,
    i,
    start,
  ).run();
  await assert.rejects(bid("a", i), /chốt/);
  assert.equal((await read("had")).stock[8].price, 1000);
  await assert.rejects(
    runAs("a", { action: "buyCard", starts: start, item: b }),
  );
  await assert.rejects(bid("a", oldId));
  await assert.rejects(bid("a", a, 1550));
  await assert.rejects(bid("a", a, 1499));
  await assert.rejects(bid("short", a), /đủ/);
  const same = await Promise.allSettled(users.map((u) => bid(u, a)));
  assert.equal(same.filter((r) => r.status === "fulfilled").length, 1);
  const winner = users[same.findIndex((r) => r.status === "fulfilled")];
  await assert.rejects(bid(winner, a, 1550));
  const one = await member(winner);
  assert.equal(one.held, 1500);
  assert.equal(one.balance, 3500);
  const paired = await Promise.allSettled([bid("exact", b), bid("exact", c)]);
  assert.equal(paired.filter((r) => r.status === "fulfilled").length, 1);
  const held = paired[0].status === "fulfilled" ? b : c,
    other = held === b ? c : b;
  await assert.rejects(runAs("exact", { action: "buy", item: "cap-navy" }));
  await bid("a", held, 1550, start + min);
  assert.equal((await member("exact")).held, 0);
  assert.equal((await member("exact")).balance, 1500);
  await assert.rejects(runAs("exact", { action: "buy", item: "cap-navy" }));
  assert.equal((await member("exact")).balance, 1500);
  await bid("a", other, 1500, start + 2 * min);
  assert.equal((await member("a")).held, 3050);
  console.log(
    "PASS stock race, one legal next price, identical bids, no double spending, released funds, legacy sales preserved",
  );
  await sql(
    "INSERT INTO cam_items(player,item,kind,club,source,stamp) VALUES('collector',?,'card',?,'Album',?)",
    d,
    byId.get(d).club,
    start - 1000,
  ).run();
  await bid("collector", d, 1500, lock - 3 * min);
  await bid("b", e, 1500, lock - min);
  await bid("b", f, 1500, lock - 1);
  await bid("c", g, 1500, lock - 4 * min);
  await assert.rejects(bid("auction", h, 1500, lock));
  const atLock = await read("collector", lock);
  assert.equal(atLock.stock[3].mine, true);
  assert.equal(atLock.stock[4].closes, lock + 2 * min);
  assert.equal(atLock.stock[5].closes, lock + 3 * min - 1);
  assert.equal(atLock.stock[6].sold, true);
  assert.equal(atLock.stock[7].sold, false);
  await assert.rejects(bid("b", g, 1550, lock));
  await assert.rejects(bid("c", e, 1550, lock + 2 * min));
  await Promise.all(users.map(() => settleAuctions(session(), lock + 2 * min)));
  assert.equal((await member("collector", lock)).owned[0].copies, 2);
  assert.equal((await member("collector", lock)).balance, 3500);
  assert.equal((await member("collector", lock)).held, 0);
  let price = 1500;
  // Extend a single card to :57 while the others remain closed.
  for (let n = 2; n <= 28; n += 2)
    await bid(n % 4 === 2 ? "c" : "b", f, (price += 50), lock + n * min);
  await bid("c", f, (price += 50), finish - 3 * min);
  assert.equal((await read("c", finish - 3 * min)).stock[5].closes, finish);
  await bid("auction", f, (price += 50), finish - 1);
  await assert.rejects(bid("a", f, price + 50, finish));
  await Promise.all([1, 2, 3].map(() => settleAuctions(session(), finish)));
  const final = await member("auction", finish);
  assert.equal(final.held, 0);
  assert.equal(final.balance, 5000 - price);
  assert.equal(final.owned[0].item, f);
  const after = await read("auction", finish);
  assert.equal(after.starts, finish);
  assert.equal(after.history[0].won, true);
  assert.equal(after.stock.filter((o) => o.price === 0).length, 9);
  assert.equal((await member("c", finish)).balance, 3500);
  console.log(
    "PASS :27, :29, :30, :32, rolling protection per lot, :57 ceiling, final millisecond, reset, concurrent settlement and duplicate cards",
  );
}
run()
  .catch((e) => {
    console.error(e);
    process.exitCode = 1;
  })
  .finally(() => mf.dispose());
