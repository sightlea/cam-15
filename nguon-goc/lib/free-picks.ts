import type { DB } from "./launch";
import { vietnamDay } from "./rules";

// Keep the old five daily slots out of the exchange. The old picker used those
// before pack credits. Voided fixtures returned their slot for that day.
const once = "NOT EXISTS (SELECT 1 FROM cam_release WHERE id='cam-free-picks')";
export const packCase =
  "CASE league WHEN 'epl' THEN 'epl-2627' WHEN 'c1' THEN 'ucl-2627' WHEN 'laliga' THEN 'laliga-2627' WHEN 'nba' THEN 'nba-2627' END";

export async function retireTickets(db: DB, now: number) {
  const day = vietnamDay(now);
  if (
    await db
      .prepare("SELECT 1 FROM cam_release WHERE id='cam-free-picks'")
      .first()
  )
    return;
  const q = (sql: string, ...args: (string | number)[]) =>
    db.prepare(sql).bind(...args);
  // All steps, including dormant members and the audit marker, commit together.
  await db.batch([
    q(`INSERT INTO cam_album_packs(player,code,series,received,opened,receipt,card,buns,duplicate)
    SELECT player,code,series,received,opened,receipt,card,buns,duplicate FROM cam_packs WHERE ${once}`),
    q(
      `WITH usage_by_day AS (
      SELECT p.player,p.day,count(*) AS n FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture
      WHERE f.status NOT IN ('cancelled','postponed') GROUP BY p.player,p.day
     ), used AS (
       SELECT player,sum(max(n-5,0)) AS extra,sum(CASE WHEN day=?1 THEN n ELSE 0 END) AS today
       FROM usage_by_day GROUP BY player
     ), pack AS (SELECT player,sum(tickets) AS n FROM cam_packs WHERE opened IS NOT NULL GROUP BY player),
     promo AS (SELECT player,sum(tickets) AS n FROM cam_redemptions WHERE day=?1 GROUP BY player),
     remaining AS (
      SELECT m.player,max(0,coalesce(pack.n,0)-coalesce(used.extra,0)) AS packs,
      min(coalesce(promo.n,0),max(0,5-coalesce(used.today,0))) AS codes
      FROM cam_members m LEFT JOIN pack USING(player) LEFT JOIN used USING(player) LEFT JOIN promo USING(player)
     )
     INSERT INTO cam_ticket_exchange(player,from_packs,from_codes,credit,stamp)
     SELECT player,packs,codes,100*(packs+codes),?2 FROM remaining WHERE packs+codes>0 AND ${once}`,
      day,
      now,
    ),
    q(
      `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
      SELECT player,'ticket-exchange/v1',?1,stamp,credit*100,0 FROM cam_ticket_exchange WHERE ${once}`,
      day,
    ),
    // Include choices awaiting results. A match already decided at cutover stays historical.
    q(`UPDATE cam_picks SET pack_series=(SELECT ${packCase} FROM cam_matches f
       WHERE f.id=cam_picks.fixture AND (f.status IN ('scheduled','live','postponed') OR (f.status='final' AND f.outcome IS NULL)))
       WHERE ${once}`),
    q(
      `INSERT INTO cam_release(id,opened,existing_accounts,matching_balances)
      SELECT 'cam-free-picks',?1,(SELECT count(*) FROM cam_ticket_exchange),
      (SELECT count(*) FROM cam_ticket_exchange t JOIN cam_entries e USING(player) WHERE e.entry='ticket-exchange/v1' AND e.delta=100*t.credit)
      WHERE ${once}`,
      now,
    ),
  ]);
}

// A free pick can earn one chest in every league. Existing season pack
// eligibility is independent. Two independent receipt keys also repair a
// missing chest if a season pack was already delivered before this change.
export async function issueMatchRewards(db: DB, now: number, uid?: string) {
  const params = uid === undefined ? [now] : [now, uid];
  const winners = `FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id
      WHERE f.status='final' AND f.outcome=p.choice
      AND p.stamp<f.kickoff AND f.kickoff<=?1 ${uid === undefined ? "" : "AND p.player=?2"}`;
  const packs = `${winners} AND p.pack_series IS NOT NULL AND p.pack_series=${packCase}
    AND NOT EXISTS(SELECT 1 FROM cam_album_packs a WHERE a.player=p.player AND a.code='match/'||p.fixture)`;
  const chests = `${winners} AND p.stamp>=(SELECT opened FROM cam_release WHERE id='cam-free-picks')
    AND NOT EXISTS(SELECT 1 FROM cam_chests a WHERE a.player=p.player AND a.code='match/'||p.fixture)`;
  if (
    uid !== undefined &&
    !(await db
      .prepare(
        `SELECT 1 WHERE EXISTS(SELECT 1 ${packs}) OR EXISTS(SELECT 1 ${chests})`,
      )
      .bind(...params)
      .first())
  )
    return;
  // Select one of the eight box families at award time. Only the opening
  // transaction resolves its collectible. Neither operation debits a wallet.
  await db.batch([
    db
      .prepare(
        `INSERT INTO cam_album_packs(player,code,series,received)
       SELECT p.player,'match/'||p.fixture,p.pack_series,?1 ${packs}
       ON CONFLICT(player,code) DO NOTHING`,
      )
      .bind(...params),
    db
      .prepare(
        `INSERT INTO cam_chests(player,code,box,item,received)
       SELECT p.player,'match/'||p.fixture,(random() & 7),'',?1 ${chests}
       ON CONFLICT(player,code) DO NOTHING`,
      )
      .bind(...params),
  ]);
}
