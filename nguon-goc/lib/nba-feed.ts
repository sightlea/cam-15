import type {SourceMatch} from "./football-feed";
import type {MatchStatus} from "./football";

type ScoreTeam = {id:number; full_name:string; logos?:{large?:string}};
type ScoreGame = {
  id:number;
  game_date:string;
  event_status:string;
  home_team?:ScoreTeam;
  away_team?:ScoreTeam;
  box_score?:{score?:{home?:{score:number}; away?:{score:number}}};
};
const DAY = 24*3600000;
const states:Partial<Record<string,MatchStatus>> = {
  pre_game:"scheduled",
  in_progress:"live",
  final:"final",
  postponed:"postponed",
  cancelled:"cancelled",
  canceled:"cancelled",
};

function readGame(game:ScoreGame):SourceMatch|null {
  const {home_team:home,away_team:away} = game;
  const kickoff = Date.parse(game.game_date);
  const status = states[game.event_status];
  if (!status || !Number.isSafeInteger(game.id) || !Number.isFinite(kickoff) ||
      !home?.id || !away?.id || !home.full_name || !away.full_name || home.id===away.id) return null;

  const scores = game.box_score?.score;
  const homeScore = status==="final" ? scores?.home?.score : null;
  const awayScore = status==="final" ? scores?.away?.score : null;
  if (status==="final" && (!Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore===awayScore)) return null;
  const outcome = homeScore==null || awayScore==null ? null : homeScore>awayScore ? "home" : "away";
  return {
    id:"nba-score-"+game.id,league:"nba",kickoff,home:home.full_name,away:away.full_name,
    homeId:"nba-score-"+home.id,awayId:"nba-score-"+away.id,
    homeLogo:home.logos?.large??null,awayLogo:away.logos?.large??null,
    status,outcome,homeScore:homeScore??null,awayScore:awayScore??null,
  };
}

export function parseNBA(data:unknown):SourceMatch[] {
  if (!Array.isArray(data)) throw new Error("Nguồn theScore đã đổi định dạng lịch NBA.");
  const matches = data.map(readGame).filter((match):match is SourceMatch=>match!==null);
  if (data.length && !matches.length) throw new Error("Nguồn theScore chưa có lịch NBA hợp lệ.");
  return matches;
}

export async function fetchNBA(now:number):Promise<SourceMatch[]> {
  const day = Math.floor(now/DAY)*DAY;
  const dateRange = [day-7*DAY,day+4*DAY].map(time=>new Date(time).toISOString()).join(",");
  const url = new URL("https://api.thescore.com/nba/events");
  url.searchParams.set("game_date.in",dateRange);
  const response = await fetch(url,{signal:AbortSignal.timeout(9500),headers:{Accept:"application/json"}});
  if (!response.ok) throw new Error("Nguồn theScore trả về HTTP "+response.status);
  return parseNBA(await response.json());
}
