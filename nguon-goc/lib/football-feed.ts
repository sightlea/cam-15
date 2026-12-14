import {
  leagues,
  type League,
  type Fixture,
  type MatchStatus,
  type Side,
} from "./football";
import { fetchNBA } from "./nba-feed";

type FeedTeam = { id?: string; name?: string };
type FeedMatch = {
  id?: string;
  home?: FeedTeam;
  away?: FeedTeam;
  status?: {
    utcTime?: string;
    finished?: boolean;
    started?: boolean;
    awarded?: boolean;
    cancelled?: boolean;
    postponed?: boolean;
    scoreStr?: string;
    reason?: { short?: string; longKey?: string };
  };
};
export type SourceMatch = Fixture & {
  homeId: string;
  awayId: string;
};

const crest = (team: string) =>
  "https://images.fotmob.com/image_resources/logo/teamlogo/" + team + ".png";

function readMatch(raw: FeedMatch, league: League): SourceMatch | null {
  const { id, home, away, status } = raw;
  if (
    !id ||
    !home?.name ||
    !away?.name ||
    !status?.utcTime ||
    !/^\d+$/.test(id) ||
    !/^\d+$/.test(home.id ?? "") ||
    !/^\d+$/.test(away.id ?? "")
  )
    return null;
  const kickoff = Date.parse(status.utcTime);
  if (!Number.isFinite(kickoff)) return null;
  const reason =
    (status.reason?.short ?? "") + " " + (status.reason?.longKey ?? "");
  const extraTime = /afterextra|penalt|aet|\bap\b|\bpens?\b/i.test(reason);
  let state: MatchStatus = "scheduled";
  let outcome: Side | null = null,
    homeScore: number | null = null,
    awayScore: number | null = null;
  if (status.postponed || /postp/i.test(reason)) state = "postponed";
  else if (
    status.cancelled ||
    status.awarded ||
    /abandon|cancel|award|walkover/i.test(reason)
  )
    state = "cancelled";
  else if (status.finished) {
    const score = /^(\d+)\s*[-–]\s*(\d+)$/.exec(status.scoreStr ?? "");
    if (extraTime) {
      state = "final";
      outcome = "draw";
    } else if (score) {
      state = "final";
      homeScore = Number(score[1]);
      awayScore = Number(score[2]);
      outcome =
        homeScore === awayScore
          ? "draw"
          : homeScore > awayScore
            ? "home"
            : "away";
    } else state = "live";
  } else if (status.started) state = "live";
  return {
    id: league + "-" + id,
    league,
    kickoff,
    home: home.name,
    away: away.name,
    homeId: home.id!,
    awayId: away.id!,
    homeLogo: crest(home.id!),
    awayLogo: crest(away.id!),
    status: state,
    homeScore,
    awayScore,
    outcome,
  };
}

export function parseFotMob(html: string, league: League): SourceMatch[] {
  const data = /<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(
    html,
  );
  if (!data) throw new Error("Thiếu dữ liệu lịch thi đấu.");
  const rows: unknown = JSON.parse(data[1])?.props?.pageProps?.fixtures
    ?.allMatches;
  if (!Array.isArray(rows)) throw new Error("Nguồn đã đổi định dạng lịch.");
  const fixtures = rows
    .map((raw: FeedMatch) => readMatch(raw, league))
    .filter((row): row is SourceMatch => row !== null);
  if (rows.length && !fixtures.length)
    throw new Error("Nguồn chưa có giờ và đội thi đấu hợp lệ.");
  return fixtures;
}

async function primaryLeague(league: League, now: number) {
  if (league === "nba") return fetchNBA(now);
  const url = "https://www.fotmob.com/leagues/" + leagues[league].path;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6500),
    headers: { Accept: "text/html", "Accept-Language": "en" },
  });
  if (!response.ok)
    throw new Error("Nguồn lịch trả về HTTP " + response.status);
  return parseFotMob(await response.text(), league);
}

type ScoreSide = {
  homeAway?: string;
  team?: {
    id?: string;
    displayName?: string;
    logo?: string;
    logos?: { href?: string }[];
  };
  score?: string;
};
type ScoreEvent = {
  id?: string;
  date?: string;
  competitions?: {
    competitors?: ScoreSide[];
    status?: {
      type?: {
        state?: string;
        name?: string;
        detail?: string;
        completed?: boolean;
      };
    };
  }[];
};
async function backupLeague(
  league: League,
  now: number,
): Promise<SourceMatch[]> {
  const compact = (ms: number) =>
    new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
  const path =
    league === "nba" ? "basketball/nba" : "soccer/" + leagues[league].espn;
  const url =
    "https://site.api.espn.com/apis/site/v2/sports/" +
    path +
    "/scoreboard?limit=200&dates=" +
    compact(now - 5 * 86400000) +
    "-" +
    compact(now + 3 * 86400000);
  const r = await fetch(url, {
    signal: AbortSignal.timeout(7000),
    headers: { Accept: "application/json" },
  });
  if (!r.ok) throw Error("Nguồn lịch tạm thời gián đoạn.");
  const data = (await r.json()) as { events?: ScoreEvent[] };
  if (!Array.isArray(data.events))
    throw Error("Nguồn lịch chưa trả về trận đấu.");
  return data.events.flatMap((event) => {
    const c = event.competitions?.[0],
      st = c?.status?.type;
    const h = c?.competitors?.find((t) => t.homeAway === "home"),
      a = c?.competitors?.find((t) => t.homeAway === "away");
    const kickoff = Date.parse(event.date ?? "");
    if (
      !event.id ||
      !h?.team?.displayName ||
      !a?.team?.displayName ||
      !Number.isFinite(kickoff)
    )
      return [];
    const reason = (st?.name ?? "") + " " + (st?.detail ?? "");
    const status: MatchStatus = /cancel|abandon/i.test(reason)
      ? "cancelled"
      : /postpon|suspend/i.test(reason)
        ? "postponed"
        : st?.completed
          ? "final"
          : st?.state === "in"
            ? "live"
            : "scheduled";
    const asScore = (value: string | undefined) =>
      value !== undefined && /^\d+$/.test(value) ? Number(value) : null;
    const homeScore =
        status === "final" || status === "live" ? asScore(h.score) : null,
      awayScore =
        status === "final" || status === "live" ? asScore(a.score) : null;
    const outcome: Side | null =
      status !== "final" || homeScore === null || awayScore === null
        ? null
        : league !== "nba" && /penalt|extra time|\bAET\b/i.test(reason)
          ? "draw"
          : homeScore === awayScore
            ? "draw"
            : homeScore > awayScore
              ? "home"
              : "away";
    return [
      {
        id: league + "-espn-" + event.id,
        league,
        kickoff,
        home: h.team.displayName,
        away: a.team.displayName,
        status,
        outcome,
        homeScore,
        awayScore,
        homeId: h.team.id ?? "",
        awayId: a.team.id ?? "",
        homeLogo: h.team.logo ?? h.team.logos?.[0]?.href ?? null,
        awayLogo: a.team.logo ?? a.team.logos?.[0]?.href ?? null,
      },
    ];
  });
}
export async function fetchLeague(league: League, now: number) {
  try {
    return await primaryLeague(league, now);
  } catch {
    return backupLeague(league, now);
  }
}
