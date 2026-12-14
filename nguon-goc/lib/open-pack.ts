import type { DB } from "./launch";
import { collections, type CollectionKey } from "./catalog";
import { packName, cardForIndex, totalWeight } from "./pack";

// Rejection sampling keeps even the last interval equiprobable.
function randomBelow(limit: number) {
  const bound = 4294967296 - (4294967296 % limit);
  const value = new Uint32Array(1);
  do crypto.getRandomValues(value);
  while (value[0] >= bound);
  return value[0] % limit;
}
export function drawCard(series: CollectionKey) {
  return cardForIndex(series, randomBelow(totalWeight(series)));
}

export async function openPack(
  db: DB,
  uid: string,
  code: string,
  day: string,
  now: number,
) {
  const row = await db
    .prepare(
      "SELECT series,opened FROM cam_album_packs WHERE player=? AND code=?",
    )
    .bind(uid, code)
    .first<{ series: CollectionKey; opened: number | null }>();
  if (!row || !Object.hasOwn(collections, row.series)) return false;
  if (row.opened !== null) return true; // A retried request can display the original receipt.
  const selected = drawCard(row.series),
    nonce = crypto.randomUUID(),
    buns = 100 + randomBelow(101);
  const q = (sql: string, ...args: (string | number)[]) =>
    db.prepare(sql).bind(...args);
  await db.batch([
    q(
      `UPDATE cam_album_packs SET opened=?3,receipt=?4,buns=?5,
    card=?6, duplicate=EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?6)
    WHERE player=?1 AND code=?2 AND opened IS NULL`,
      uid,
      code,
      now,
      nonce,
      buns,
      selected.id,
    ),
    q(
      `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
     SELECT player,'pack/'||code,?3,opened,100*buns,0 FROM cam_album_packs WHERE player=?1 AND receipt=?2`,
      uid,
      nonce,
      day,
    ),
    q(
      `INSERT INTO cam_items(player,item,kind,club,source,stamp)
     SELECT player,card,'card',?3,?4,opened
     FROM cam_album_packs WHERE player=?1 AND receipt=?2 AND duplicate=0`,
      uid,
      nonce,
      selected.club,
      packName(row.series),
    ),
  ]);
  return true;
}
