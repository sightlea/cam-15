import { piece } from "./fan";
import { decorLots } from "./fan-server";
import { collections, cards } from "./catalog";
import {
  shopPrice,
  bidStep,
  holdWindow,
  lockWindow,
  shopLaunch,
  shopSeries,
  shopSpan,
  shopStart,
  type ShopWindow,
} from "./card-shop";
import type { DB } from "./launch";
import { vietnamDay } from "./rules";

// The assortment is shared. Randomness ends before any purchase can be made.
export function selectShopCards() {
  const names = new Set<string>();
  const result: string[] = [];
  for (const series of shopSeries) {
    const pool = collections[series].cards.filter(
      (c) => !names.has(athlete(c.name)),
    );
    for (let n = 0; n < 3; ) {
      const [card] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      const key = athlete(card.name);
      if (names.has(key)) continue;
      names.add(key);
      result.push(card.id);
      n++;
    }
  }
  return result;
}
function athlete(name: string) {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

const byId = new Map(cards.map((c) => [c.id, c]));
// Expiry is authoritative even when nobody has the shop open. The next read
// posts every due sale, with one receipt for the debit and the card together.
export async function settleAuctions(db: DB, now: number) {
  await settleMarket(db, now, false);
  await settleMarket(db, now, true);
}
async function settleMarket(db: DB, now: number, decor: boolean) {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock",
    bidTable = decor ? "cam_decor_bids" : "cam_card_bids";
  const due = (
    await db
      .prepare(
        `SELECT starts,item,closes FROM ${stockTable}
   WHERE leader IS NOT NULL AND buyer IS NULL AND closes<=? ORDER BY closes,starts,position LIMIT 24`,
      )
      .bind(now)
      .all<{ starts: number; item: string; closes: number }>()
  ).results;
  if (!due.length) return;
  const q = (sql: string, ...v: (string | number | null)[]) =>
    db.prepare(sql).bind(...v);
  await db.batch(
    due.flatMap(({ starts, item, closes }) => {
      const receipt = crypto.randomUUID();
      const card = decor ? piece(item) : byId.get(item);
      if (!card) throw Error("Missing auction card");
      // The old receipt schema stores sold_at inside the half-open shop window.
      // closes keeps the exact deadline, even at reset.
      return [
        q(
          `UPDATE ${stockTable} SET buyer=leader,receipt=?1,sold_at=min(closes,starts+${shopSpan}-1),
    duplicate=EXISTS(SELECT 1 FROM cam_items i WHERE i.player=${stockTable}.leader AND i.item=${stockTable}.item)
    WHERE starts=?2 AND item=?3 AND buyer IS NULL AND leader IS NOT NULL AND closes=?4 AND closes<=?5`,
          receipt,
          starts,
          item,
          closes,
          now,
        ),
        q(
          `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
    SELECT buyer,'auction/'||starts||'/'||item,?1,closes,-100*price,0
    FROM ${stockTable} WHERE receipt=?2`,
          vietnamDay(closes),
          receipt,
        ),
        q(
          `INSERT INTO cam_items(player,item,kind,club,source,stamp)
    SELECT buyer,item,'${decor ? "gear" : "card"}',?1,'${decor ? "Đấu giá vật phẩm" : "Đấu giá thẻ"}',closes
    FROM ${stockTable} WHERE receipt=?2 AND duplicate=0`,
          "club" in card ? card.club : null,
          receipt,
        ),
      ];
    }),
  );
  if (due.length === 24) await settleMarket(db, now, decor);
}

// A single guarded insert lets concurrent first viewers agree on all nine cards.
export async function shopWindow(
  db: DB,
  uid: string | null,
  now: number,
  decor = false,
): Promise<ShopWindow> {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock",
    bidTable = decor ? "cam_decor_bids" : "cam_card_bids";

  await settleAuctions(db, now);
  const starts = shopStart(now),
    ends = starts + shopSpan;
  const q = (sql: string, ...v: (string | number | null)[]) =>
    db.prepare(sql).bind(...v);
  const read = q(
    `SELECT item,buyer IS NOT NULL AS sold,buyer=?2 AS mine,
   buyer IS NULL AND leader=?2 AS leading,price,
   COALESCE((SELECT max(b.price) FROM ${bidTable} b WHERE b.player=?2 AND b.starts=?1 AND b.item=s.item),0) AS last,
   coalesce(closes,?3) AS closes
   FROM ${stockTable} s WHERE starts=?1 ORDER BY position`,
    starts,
    uid,
    ends - lockWindow,
  );
  type Row = {
    item: string;
    sold: number;
    mine: number;
    leading: number;
    price: number;
    closes: number;
    last: number;
  };
  const [lots, wallet, history] = await db.batch<Record<string, unknown>>([
    read,
    q("SELECT hundredths,held FROM cam_funds WHERE player=?", uid),
    q(
      `SELECT b.starts,b.item,max(b.price) AS price,s.buyer=?1 AS won,s.buyer IS NOT NULL AS closed,
       s.buyer IS NULL AND s.leader=?1 AS leading
       FROM ${bidTable} b JOIN ${stockTable} s ON s.starts=b.starts AND s.item=b.item
       WHERE b.player=?1 GROUP BY b.starts,b.item ORDER BY b.starts DESC,max(b.placed) DESC LIMIT 24`,
      uid,
    ),
  ]);
  let rows = lots.results as unknown as Row[];
  if (!rows.length) {
    const insert = q(
      `INSERT INTO ${stockTable}(starts,item,position)
      SELECT ?1,value,key FROM json_each(?2)
      WHERE NOT EXISTS(SELECT 1 FROM ${stockTable} WHERE starts=?1)`,
      starts,
      JSON.stringify(decor ? decorLots() : selectShopCards()),
    );
    rows = (await db.batch<Row>([insert, read]))[1].results;
  }
  return {
    starts,
    ends,
    now,
    balance: wallet.results.length
      ? Number(wallet.results[0].hundredths) / 100
      : null,
    held: Number(wallet.results[0]?.held ?? 0) / 100,
    stock: rows.map((r) => ({
      item: r.item,
      sold: !!r.sold,
      mine: !!r.mine,
      leading: !!r.leading,
      price: r.price || (r.sold ? 1000 : 0),
      next: r.price ? r.price + bidStep : shopPrice,
      closes: r.closes,
      last: r.last,
    })),
    history: history.results.map((r) => ({
      starts: Number(r.starts),
      item: String(r.item),
      price: Number(r.price),
      won: !!r.won,
      closed: !!r.closed,
      leading: !!r.leading,
    })),
  };
}

export async function bidShopCard(
  db: DB,
  uid: string,
  starts: unknown,
  item: unknown,
  amount: unknown,
  now: number,
  fail: (s: string) => never,
  decor = false,
) {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock",
    bidTable = decor ? "cam_decor_bids" : "cam_card_bids";

  if (
    now < shopLaunch ||
    typeof starts !== "number" ||
    starts !== shopStart(now)
  )
    return fail("Phiên đã đổi. Hãy tải lại quầy.");
  const card =
    typeof item === "string" && (decor ? piece(item) : byId.get(item));
  if (!card) return fail("Món không hợp lệ.");
  if (
    typeof amount !== "number" ||
    !Number.isSafeInteger(amount) ||
    amount < shopPrice ||
    (amount - shopPrice) % bidStep !== 0
  )
    return fail("Giá chưa hợp lệ. Mỗi bước tăng 50 bánh bao.");
  const token = crypto.randomUUID(),
    ends = starts + shopSpan;
  // The requested price must still be the exact next step when D1 serializes
  // the write. Check the clock again there so a queued bid cannot reopen a lot.
  const stamp = "max(?6,cast(unixepoch('subsec')*1000 AS INTEGER))";
  const [accepted] = await db.batch([
    db
      .prepare(
        `UPDATE ${stockTable} SET leader=?1,price=?2,bid_token=?3,bid_at=${stamp},
    closes=min(?7,max(?8,${stamp}+${holdWindow}))
    WHERE starts=?4 AND item=?5 AND buyer IS NULL AND leader IS NOT ?1
    AND ${stamp} < COALESCE(closes,?8)
    AND ?2=CASE WHEN leader IS NULL THEN ${shopPrice} ELSE price+${bidStep} END
    AND EXISTS(SELECT 1 FROM cam_funds WHERE player=?1 AND hundredths>=100*?2)`,
      )
      .bind(uid, amount, token, starts, card.id, now, ends, ends - lockWindow),
    db
      .prepare(
        `INSERT INTO ${bidTable}(starts,item,price,player,placed)
       SELECT starts,item,price,leader,bid_at FROM ${stockTable} WHERE starts=? AND item=? AND bid_token=?`,
      )
      .bind(starts, card.id, token),
  ]);
  if (!accepted.meta.changes) {
    const state = await db
      .prepare(
        `SELECT buyer IS NOT NULL OR coalesce(closes,?4)<=max(?5,cast(unixepoch('subsec')*1000 AS INTEGER)) AS closed,
   leader=?1 AS mine,price FROM ${stockTable} WHERE starts=?2 AND item=?3`,
      )
      .bind(uid, starts, card.id, ends - lockWindow, now)
      .first<{ closed: number; mine: number; price: number }>();
    if (!state) return fail("Món này không có trong phiên.");
    if (state.closed)
      return fail("Phiên đã chốt. Giá của bạn không được ghi nhận.");
    if (state.mine) return fail("Bạn đang dẫn giá.");
    if ((state.price ? state.price + bidStep : shopPrice) !== amount)
      return fail("Giá đã đổi. Xem lại mức mới trước khi xác nhận.");
    return fail("Không đủ bánh bao khả dụng. Kiểm tra số đang được giữ.");
  }
  return (
    "Bạn đang dẫn giá " +
    card.name +
    ". Đã giữ " +
    amount.toLocaleString("vi-VN") +
    " bánh bao."
  );
}
