import { issueMatchRewards } from "./free-picks";
import { fetchLeague, type SourceMatch } from "./football-feed";
import { leagueIds, next48h, type League, type Fixture } from "./football";
import { vietnamDay } from "./rules";
import { ensureLaunch, type DB } from "./launch";
export type FeedStatus = {
  league: League;
  attempt: number;
  refreshed: number;
  error: string | null;
};
export async function footballStatus(db: DB) {
  const rows = (
    await db
      .prepare("SELECT league,attempt,refreshed,error FROM cam_feed")
      .all<FeedStatus>()
  ).results;
  return leagueIds.map(
    (league) =>
      rows.find((r) => r.league === league) ?? {
        league,
        attempt: 0,
        refreshed: 0,
        error: null,
      },
  );
}
const normalize = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/\b(?:a?fc|cf|afc|club|football)\b/g, "")
    .replace(/[^a-z0-9]/g, "");
const fixtureCols =
  "id,league,kickoff,home,away,home_logo AS homeLogo,away_logo AS awayLogo,status,outcome,home_score AS homeScore,away_score AS awayScore";
async function updateLeague(db: DB, league: League, now: number) {
  const feed = await fetchLeague(league, now);
  const old = (
    await db
      .prepare(
        "SELECT id,kickoff,home,away FROM cam_matches WHERE league=? AND kickoff BETWEEN ? AND ?",
      )
      .bind(league, now - 7 * 86400000, now + 7 * 86400000)
      .all<Pick<Fixture, "id" | "kickoff" | "home" | "away">>()
  ).results;
  const key = (m: { home: string; away: string }) =>
    normalize(m.home) + "/" + normalize(m.away);
  const past = new Map(old.map((m) => [key(m), m]));
  const seen = new Set<string>();
  const matches: SourceMatch[] = [];
  for (const m of feed) {
    if (m.kickoff < now - 6 * 86400000 || m.kickoff > now + 4 * 86400000)
      continue;
    const prior = past.get(key(m));
    const id =
      prior && Math.abs(prior.kickoff - m.kickoff) < 4 * 86400000
        ? prior.id
        : m.id;
    if (seen.has(id)) continue;
    seen.add(id);
    matches.push({ ...m, id });
  }
  const save = (m: SourceMatch) =>
    db
      .prepare(
        `INSERT INTO cam_matches(id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET kickoff=excluded.kickoff,home=excluded.home,away=excluded.away,status=excluded.status,outcome=excluded.outcome,home_score=excluded.home_score,away_score=excluded.away_score,
    home_logo=COALESCE(NULLIF(excluded.home_logo,''),cam_matches.home_logo),away_logo=COALESCE(NULLIF(excluded.away_logo,''),cam_matches.away_logo) WHERE cam_matches.status<>'final' OR excluded.status='final'`,
      )
      .bind(
        m.id,
        m.league,
        m.kickoff,
        m.home,
        m.away,
        m.status,
        m.outcome,
        m.homeScore,
        m.awayScore,
        m.homeLogo,
        m.awayLogo,
      );
  for (let i = 0; i < matches.length; i += 40)
    await db.batch(matches.slice(i, i + 40).map(save));
  await db
    .prepare(
      "UPDATE cam_feed SET refreshed=?,error=NULL WHERE league=? AND attempt=?",
    )
    .bind(now, league, now)
    .run();
}
export async function refreshFootball(db: DB, now: number) {
  await ensureLaunch(db, now);
  const rows = await footballStatus(db);
  const due = rows.filter(
    (r) =>
      now - r.attempt >= 180000 &&
      (now - r.refreshed >= 25 * 60000 ||
        vietnamDay(r.refreshed) !== vietnamDay(now)),
  );
  if (!due.length) {
    await issueMatchRewards(db, now);
    return rows;
  }
  const locks = await db.batch(
    due.map((r) =>
      db
        .prepare(
          `INSERT INTO cam_feed(league,attempt) VALUES(?,?) ON CONFLICT(league) DO UPDATE SET attempt=excluded.attempt WHERE cam_feed.attempt=?`,
        )
        .bind(r.league, now, r.attempt),
    ),
  );
  const selected = due.filter((_, i) => locks[i].meta.changes);
  for (let i = 0; i < selected.length; i += 5)
    await Promise.all(
      selected.slice(i, i + 5).map(async (r) => {
        try {
          await updateLeague(db, r.league, now);
        } catch {
          await db
            .prepare("UPDATE cam_feed SET error=? WHERE league=? AND attempt=?")
            .bind("Đang chờ nguồn lịch cập nhật.", r.league, now)
            .run();
        }
      }),
    );
  await issueMatchRewards(db, now);
  return footballStatus(db);
}
export async function readFixtures(db: DB, now: number) {
  await ensureLaunch(db, now);
  const [rows, feeds] = await Promise.all([
    db
      .prepare(
        "SELECT " +
          fixtureCols +
          " FROM cam_matches WHERE kickoff BETWEEN ? AND ? ORDER BY kickoff,id",
      )
      .bind(now - 2 * 86400000, now + next48h)
      .all<Fixture>(),
    footballStatus(db),
  ]);
  return {
    matches: rows.results.filter(
      (m) => m.status !== "scheduled" || m.kickoff >= now,
    ),
    feeds: feeds.map(({ league, refreshed, error }) => ({
      league,
      refreshed,
      delayed: !!error,
    })),
  };
}
