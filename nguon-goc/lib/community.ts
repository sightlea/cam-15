import { collectionList } from "./catalog";
import type { DB } from "./launch";
import { dayStart, vietnamDay, weekDay } from "./rules";
import type { SavedSquad } from "./account";
const named = "COALESCE(m.nickname,'CĐV '||upper(substr(m.public_id,1,5)))";
export const boardLabels = {
  cards: "Thẻ sưu tầm",
  albums: "Album hoàn chỉnh",
  quiz: "Kiến thức",
  right: "Trận đúng",
  streak: "Chuỗi đúng dài nhất",
  accuracy: "Độ chính xác",
  xp: "Kinh nghiệm",
  room: "Fan Room",
  squad: "Đội hình",
} as const;
export type BoardKey = keyof typeof boardLabels;
export type RankRow = {
  id: string;
  name: string;
  visible: number;
  score: number;
  rank: number;
};
// Count completed club sets within each collection so adding a season never revokes an older set.
const sets = JSON.stringify(
  collectionList.flatMap((book) =>
    book.clubs.flatMap((club) => {
      const members = book.cards.filter((c) => c.club === club.id);
      return members.map((c) => [
        c.id,
        book.id + "/" + club.id,
        members.length,
      ]);
    }),
  ),
);
export async function rankings(
  db: DB,
  metric: string,
  period: string,
  now: number,
) {
  const day = vietnamDay(now),
    year = Number(day.slice(0, 4)),
    season = (Number(day.slice(5, 7)) >= 7 ? year : year - 1) + "-07-01";
  const start = dayStart(
    (
      {
        today: day,
        week: weekDay(day),
        month: day.slice(0, 7) + "-01",
        season,
        all: "1970-01-01",
      } as Record<string, string>
    )[period] ?? "1970-01-01",
  );
  const sources: Record<BoardKey, string> = {
    cards:
      "SELECT player,count(*) AS score FROM cam_items WHERE kind='card' AND stamp>=? GROUP BY player",
    albums: `SELECT player,count(*) AS score FROM (
        SELECT i.player,json_extract(s.value,'$[1]') AS album
        FROM json_each(?2) s JOIN cam_items i ON i.item=json_extract(s.value,'$[0]')
        WHERE i.kind='card'
        GROUP BY i.player,album HAVING COUNT(*)=MAX(json_extract(s.value,'$[2]')) AND MAX(i.stamp)>=?1
      ) GROUP BY player`,
    quiz: "SELECT player,count(*) AS score FROM cam_quizzes WHERE stamp>=? GROUP BY player",
    right:
      "SELECT player,sum(p.choice=f.outcome) AS score FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=? GROUP BY p.player",
    streak: `SELECT player,max(run) AS score FROM (
      SELECT player,grp,count(*) AS run FROM (
        SELECT p.player,p.choice=f.outcome AS ok,
        sum(p.choice<>f.outcome) OVER (PARTITION BY p.player ORDER BY f.kickoff DESC,f.id ROWS UNBOUNDED PRECEDING) AS grp
        FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=?
      ) WHERE ok=1 GROUP BY player,grp
    ) GROUP BY player`,
    accuracy:
      "SELECT player,round(100.0*sum(p.choice=f.outcome)/count(*),1) AS score FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=? GROUP BY p.player HAVING count(*)>=5",
    xp: "SELECT player,sum(xp) AS score FROM cam_entries WHERE stamp>=? GROUP BY player",
    room: "SELECT target AS player,count(*) AS score FROM cam_social WHERE kind='room' AND stamp>=? GROUP BY target",
    squad:
      "SELECT target AS player,count(*) AS score FROM cam_social WHERE kind='squad' AND stamp>=? GROUP BY target",
  };
  const key = Object.hasOwn(sources, metric) ? (metric as BoardKey) : "cards";
  return (
    await db
      .prepare(
        `WITH scores AS (${sources[key]}) SELECT m.public_id AS id,${named} AS name,m.visible,s.score,dense_rank() OVER(ORDER BY s.score DESC) AS rank
    FROM scores s JOIN cam_members m ON s.player=m.player WHERE s.score>0 ${["room", "squad"].includes(key) ? "AND m.visible=1" : ""} ORDER BY s.score DESC,name,id LIMIT 100`,
      )
      .bind(...(key === "albums" ? [start, sets] : [start]))
      .all<RankRow>()
  ).results;
}
export async function people(db: DB, uid: string | null, search: string) {
  return (
    await db
      .prepare(
        `SELECT m.public_id AS id,${named} AS name,m.favorite,(SELECT COUNT(*) FROM cam_items WHERE player=m.player AND kind='card') AS cards,
    EXISTS(SELECT 1 FROM cam_social WHERE player=?1 AND target=m.player AND kind='follow') AS following,
    EXISTS(SELECT 1 FROM cam_social WHERE target=?1 AND player=m.player AND kind='follow') AS followsMe
    FROM cam_members m WHERE m.visible=1 AND instr(lower(${named}),lower(?2))>0 ORDER BY following DESC,cards DESC,name LIMIT 60`,
      )
      .bind(uid, search.slice(0, 40))
      .all<{
        id: string;
        name: string;
        favorite: string;
        cards: number;
        following: number;
        followsMe: number;
      }>()
  ).results;
}
export async function publicFan(db: DB, uid: string | null, id: string) {
  const m = await db
    .prepare(
      `SELECT player,public_id AS id,${named} AS name,favorite,pins,(SELECT version FROM cam_avatars WHERE player=m.player) AS avatar FROM cam_members m WHERE visible=1 AND public_id=?`,
    )
    .bind(id)
    .first<{
      player: string;
      id: string;
      name: string;
      favorite: string;
      pins: string;
      avatar: string | null;
    }>();
  if (!m) return null;
  const r = await db.batch<Record<string, unknown>>([
    db
      .prepare("SELECT slot,item FROM cam_equipped WHERE player=?")
      .bind(m.player),
    db
      .prepare(
        "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? ORDER BY slot LIMIT 1",
      )
      .bind(m.player),
    db
      .prepare(
        "SELECT kind,COUNT(*) AS n,MAX(CASE WHEN player=? THEN 1 ELSE 0 END) AS mine FROM cam_social WHERE target=? GROUP BY kind",
      )
      .bind(uid, m.player),
    db
      .prepare(
        "SELECT club,count(*) AS n FROM cam_items WHERE kind='card' AND player=? GROUP BY club",
      )
      .bind(m.player),
    db
      .prepare(
        "SELECT layout FROM cam_studios WHERE player=? AND slot='active'",
      )
      .bind(m.player),
  ]);
  const raw = r[1].results[0];
  return {
    id: m.id,
    avatar: m.avatar,
    name: m.name,
    favorite: m.favorite,
    room: r[4].results[0]
      ? (JSON.parse(String(r[4].results[0].layout)) as Record<string, string>)
      : null,
    pins: JSON.parse(m.pins) as string[],
    equipped: Object.fromEntries(
      r[0].results.map((x) => [String(x.slot), String(x.item)]),
    ),
    squad: raw
      ? ({ ...raw, cards: JSON.parse(String(raw.cards)) } as SavedSquad)
      : null,
    reactions: r[2].results as { kind: string; n: number; mine: number }[],
    albums: r[3].results as { club: string; n: number }[],
  };
}
