export const leagues = {
  epl: {
    name: "Premier League",
    path: "47/fixtures/premier-league",
    espn: "eng.1",
  },
  c1: {
    name: "Champions League",
    path: "42/fixtures/champions-league",
    espn: "uefa.champions",
  },
  fa: { name: "FA Cup", path: "132/fixtures/fa-cup", espn: "eng.fa" },
  c2: {
    name: "Europa League",
    path: "73/fixtures/europa-league",
    espn: "uefa.europa",
  },
  laliga: { name: "La Liga", path: "87/fixtures/laliga", espn: "esp.1" },
  bundesliga: {
    name: "Bundesliga",
    path: "54/fixtures/bundesliga",
    espn: "ger.1",
  },
  seriea: { name: "Serie A", path: "55/fixtures/serie-a", espn: "ita.1" },
  ligue1: { name: "Ligue 1", path: "53/fixtures/ligue-1", espn: "fra.1" },
  vl: { name: "V.League 1", path: "9088/fixtures/v-league", espn: "vie.1" },
  nba: { name: "NBA", path: "", espn: "nba" },
} as const;
export type League = keyof typeof leagues;
export const leagueIds = Object.keys(leagues) as League[];
export type Side = "home" | "away" | "draw";
export type MatchStatus =
  | "scheduled"
  | "live"
  | "final"
  | "postponed"
  | "cancelled";
export const next48h = 48 * 3600000;
export type Fixture = {
  id: string;
  league: League;
  kickoff: number;
  home: string;
  away: string;
  homeLogo: string | null;
  awayLogo: string | null;
  status: MatchStatus;
  outcome: Side | null;
  homeScore: number | null;
  awayScore: number | null;
};
