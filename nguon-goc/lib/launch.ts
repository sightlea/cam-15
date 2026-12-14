import { ensureCases } from "./fan-server";
import { retireTickets, issueMatchRewards } from "./free-picks";
import { premierGift, nbaGift, laligaGift } from "./pack";

export type DB = D1DatabaseSession;
let ready = false;
const giftRows = JSON.stringify([
  ...premierGift.codes.map((code) => [code, premierGift.series]),
  [nbaGift.code, nbaGift.series],
  [laligaGift.code, laligaGift.series],
]);
// A single statement covers dormant accounts at launch and the same keys
// cover new members on sign-in. Opening a pack keeps its (player, code) key.
export function issueSeasonGifts(db: DB, now: number, uid?: string) {
  const members = uid === undefined ? "cam_members" : "(SELECT ?3 AS player)";
  return db
    .prepare(
      `INSERT INTO cam_album_packs(player,code,series,received)
       SELECT m.player,json_extract(g.value,'$[0]'),json_extract(g.value,'$[1]'),?1
       FROM ${members} m CROSS JOIN json_each(?2) g
       WHERE NOT EXISTS (
         SELECT 1 FROM cam_album_packs p WHERE p.player=m.player AND p.code=json_extract(g.value,'$[0]')
       ) ON CONFLICT(player,code) DO NOTHING`,
    )
    .bind(now, giftRows, ...(uid === undefined ? [] : [uid]));
}

/** Snapshot the existing wallet view atomically, including dormant accounts.
 * Legacy facts stay immutable after cutover. All new accounting uses cam_entries. */
export async function ensureLaunch(db: DB, now: number) {
  if (ready) return;
  const key = "cam-collection-v1";
  if (
    !(await db
      .prepare("SELECT id FROM cam_release WHERE id=?")
      .bind(key)
      .first())
  ) {
    await db.batch([
      db
        .prepare(
          `INSERT INTO cam_members(player,public_id,joined,nickname,nickname_key,opening_hundredths,legacy)
        SELECT w.player,lower(hex(randomblob(10))),p.joined,n.name,n.name_key,w.hundredths,1
        FROM game_wallets w JOIN players p ON p.id=w.player LEFT JOIN room_names n ON n.player=w.player
        WHERE NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?)
        ON CONFLICT(player) DO NOTHING`,
        )
        .bind(key),
      db
        .prepare(
          `INSERT OR IGNORE INTO cam_matches(id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo)
        SELECT id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo FROM football_fixtures
        WHERE kickoff BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?)`,
        )
        .bind(now - 7 * 86400000, now + 7 * 86400000, key),
      db
        .prepare(
          `INSERT INTO cam_release(id,opened,existing_accounts,matching_balances)
        SELECT ?1,?2,(SELECT COUNT(*) FROM players),(SELECT COUNT(*) FROM cam_members m JOIN game_wallets w ON w.player=m.player WHERE m.legacy=1 AND m.opening_hundredths=w.hundredths)
        WHERE NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?1)`,
        )
        .bind(key, now),
    ]);
  }
  await retireTickets(db, now);
  await issueSeasonGifts(db, now).run();
  await ensureCases(db, now);
  await issueMatchRewards(db, now);
  ready = true;
}
