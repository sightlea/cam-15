import type { DB } from "./launch";
import { goods } from "./goods";

import {
  boxNames,
  boxHas,
  designs,
  piece,
  edition,
  popularity,
  chestRates,
  slotGroup,
  area,
  presetKeys,
  allKeys,
  legacySlots,
  printable,
  startingLook,
  slotGroups,
  type Studio,
  type Look,
  type Chest,
  type Design,
} from "./fan";

// Only new free chests use this draw. The original stored item is immutable
// for any previously assigned gift or fulfilled shop order.
const pools = boxNames.map((_, b) => designs.filter((d) => boxHas(d, b)));
function sample(max: number) {
  const r = new Uint32Array(1);
  const bound = 4294967296 - (4294967296 % max);
  do {
    crypto.getRandomValues(r);
  } while (r[0] >= bound);
  return r[0] % max;
}
export function chestTier(value: number) {
  for (let i = 0; i < chestRates.length; i++) {
    if (value < chestRates[i]) return i;
    value -= chestRates[i];
  }
  throw Error("Invalid chest draw");
}
function gift(b: number) {
  const candidates = pools[b];
  let d: Design;
  do {
    d = candidates[sample(candidates.length)];
  } while (sample(4) >= [4, 2, 1][popularity(d.team)]);
  return edition(d, chestTier(sample(10000))).id;
}
export async function ensureCases(db: DB, now: number, uid?: string) {
  const one = uid !== undefined;
  const sql = `SELECT player FROM cam_members m WHERE ${one ? "m.player=? AND" : ""} (SELECT count(*) FROM cam_chests c WHERE c.player=m.player AND c.code LIKE 'gift15/%')<8 LIMIT 50`;
  const q = db.prepare(sql);
  const rows = (await (one ? q.bind(uid) : q).all<{ player: string }>())
    .results;
  if (!rows.length) return;
  const payload = rows.flatMap(({ player }) =>
    boxNames.map((_, b) => [player, "gift15/" + b, b]),
  );
  await db
    .prepare(
      `INSERT OR IGNORE INTO cam_chests(player,code,box,item,received) SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),'',?2 FROM json_each(?1)`,
    )
    .bind(JSON.stringify(payload), now)
    .run();
  if (!one && rows.length === 50) await ensureCases(db, now);
}
export function decorLots() {
  const seen = new Set<string>(),
    result: string[] = [];
  for (const kinds of [
    ["shirt", "shorts", "socks"],
    ["face", "hat", "hair", "mask", "eyes", "shoe"],
    ["trophy", "floor", "badge", "art", "rug", "flag", "ground"],
  ]) {
    const group = designs.filter((d) => kinds.includes(d.kind));
    while (true) {
      const d = group[sample(group.length)];
      if (seen.has(d.base)) continue;
      seen.add(d.base);
      // The lineup is published with the exact tier before bidding starts.
      const quality = sample(1000 * (1 + popularity(d.team)));
      result.push(
        edition(
          d,
          quality < 5
            ? 4
            : quality < 40
              ? 3
              : quality < 160
                ? 2
                : quality < 460
                  ? 1
                  : 0,
        ).id,
      );
      if (result.length % 3 === 0) break;
    }
  }
  return result;
}
type Row = { slot: string; layout: string; revision: number };
export function readStudio(
  rows: Row[],
  chests: Chest[],
  equip: Look,
  pins: string[],
): Studio {
  const current = rows.find((r) => r.slot === "active");
  return {
    chests,
    look: current ? JSON.parse(current.layout) : startingLook(equip, pins),
    revision: current?.revision || 0,
    presets: Object.fromEntries(
      rows
        .filter((r) => r.slot !== "active")
        .map((r) => [r.slot, JSON.parse(r.layout)]),
    ),
  };
}
type Fail = (s: string) => never;
export async function studioAction(
  db: DB,
  uid: string,
  b: Record<string, unknown>,
  now: number,
  fail: Fail,
) {
  const q = (s: string, ...v: (string | number)[]) => db.prepare(s).bind(...v);
  if (b.action === "openChest") {
    const code = typeof b.code === "string" ? b.code : "";
    const held = await q(
      "SELECT box,item FROM cam_chests WHERE player=? AND code=? AND opened IS NULL",
      uid,
      code,
    ).first<{ box: number; item: string }>();
    if (!held) return fail("Rương này đã mở hoặc không có trong túi đồ.");
    // An empty item marks an unopened free reward. Resolve it in the same
    // guarded transaction that stores the receipt and records the copy.
    const item = held.item || gift(held.box);
    const actual = piece(item);
    if (!actual || !boxHas(actual, held.box))
      return fail("Chưa đọc được vật phẩm trong rương.");
    const token = crypto.randomUUID();
    const r = await db.batch([
      q(
        `UPDATE cam_chests SET opened=?3,receipt=?4,item=?5,
           duplicate=EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?5)
         WHERE player=?1 AND code=?2 AND opened IS NULL AND box=?6 AND item=?7`,
        uid,
        code,
        now,
        token,
        item,
        held.box,
        held.item,
      ),
      q(
        `INSERT INTO cam_items(player,item,kind,source,stamp)
           SELECT player,item,'gear',CASE WHEN code LIKE 'match/%' THEN 'Rương Cảm. bóng' ELSE 'Rương vật phẩm' END,opened
           FROM cam_chests WHERE receipt=? AND duplicate=0`,
        token,
      ),
    ]);
    if (!r[0].meta.changes)
      return fail("Rương này đã mở hoặc không có trong túi đồ.");
    return "Đã thêm vật phẩm vào kho.";
  }
  if (b.action !== "saveStudio") return fail("Thao tác không hợp lệ.");
  const slot = String(b.slot);
  if (
    !/^(active|kit[1-5]|room[1-3])$/.test(slot) ||
    !b.look ||
    typeof b.look !== "object" ||
    Array.isArray(b.look)
  )
    return fail("Bố cục không hợp lệ.");
  const keys = slot === "active" ? allKeys : presetKeys(slot);
  const owned = new Map(
    (
      await q("SELECT item,kind FROM cam_items WHERE player=?", uid).all<{
        item: string;
        kind: string;
      }>()
    ).results.map((r) => [r.item, r.kind]),
  );
  const output: Look = {},
    used = new Set<string>();
  for (const [k, v] of Object.entries(b.look)) {
    if (!keys.includes(k) || typeof v !== "string")
      return fail("Vị trí không hợp lệ.");
    if (!v) continue;
    if (k === "print" || k === "sign") {
      if (!/^[\p{L}\p{N} .'’-]{1,16}$/u.test(printable(v)))
        return fail("Dùng tối đa 16 ký tự cho tên áo và chữ LED.");
      output[k] = printable(v);
      continue;
    }
    if (k === "number" || k === "pose" || k === "neon" || k === "season") {
      const ok =
        k === "number"
          ? /^\d{1,2}$/
          : k === "neon"
            ? /^#[0-9a-f]{6}$/i
            : k === "season"
              ? /^[0-4]$/
              : /^[0-2]$/;
      if (!ok.test(v)) return fail("Tùy chỉnh chưa hợp lệ.");
      output[k] = v;
      continue;
    }
    if (!owned.has(v) || used.has(v))
      return fail("Chỉ dùng vật phẩm đã sở hữu và mỗi món ở một vị trí.");
    const p = piece(v),
      old = goods.find((g) => g.id === v);
    if (
      area(k) === "card"
        ? owned.get(v) !== "card"
        : owned.get(v) !== "gear" ||
          !(p
            ? slotGroup(p.kind) === area(k)
            : old && legacySlots[old.slot] === k)
    )
      return fail("Món này không khớp với ô đã chọn.");
    used.add(v);
    output[k] = v;
  }
  const revision = Number(b.revision);
  if (!Number.isSafeInteger(revision) || revision < 0)
    return fail("Tải lại phòng để lưu.");
  const token = crypto.randomUUID();
  const saved = q(
    `INSERT INTO cam_studios(player,slot,layout,revision,last_write) VALUES(?1,?2,?3,1,?4) ON CONFLICT(player,slot) DO UPDATE SET layout=excluded.layout,revision=revision+1,last_write=excluded.last_write WHERE slot<>'active' OR revision=?5`,
    uid,
    slot,
    JSON.stringify(output),
    token,
    revision,
  );
  const list = [saved];
  if (slot === "active")
    list.push(
      q(
        `UPDATE cam_members SET pins=?1 WHERE player=?2 AND EXISTS(SELECT 1 FROM cam_studios WHERE player=?2 AND last_write=?3 AND slot='active')`,
        JSON.stringify(slotGroups.card.map((k) => output[k]).filter(Boolean)),
        uid,
        token,
      ),
    );
  const r = await db.batch(list);
  if (!r[0].meta.changes)
    return fail("Phòng đã đổi ở cửa sổ khác. Tải lại trước khi lưu.");
  return slot === "active" ? "Đã lưu Fan Room." : "Đã lưu bộ phối.";
}
