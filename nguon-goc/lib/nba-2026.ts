import type { Card, Club } from "./catalog";
import data from "./nba-2026-data.json";

// Season print run. The array order is the serial sequence, never sort it in place.
// Cross-checked against all 30 nba.com/team/{id}/{slug}/roster pages on 2026-12-12.
// Aidoo, Castro and Ukomadu use the team game notes. Poole uses the latest index.
export const nbaDate = "12/12/2026";
export const nbaIndex = "https://www.nba.com/players";
export const nbaRoles = {
  G: "Hậu vệ",
  F: "Tiền phong",
  C: "Trung phong",
  "F-G": "Tiền phong / Hậu vệ",
  "G-F": "Hậu vệ / Tiền phong",
  "C-F": "Trung phong / Tiền phong",
  "F-C": "Tiền phong / Trung phong",
};
export type HoopsPosition = keyof typeof nbaRoles;
export type HoopsStats = {
  cm: number;
  twoWay: boolean;
  pts: number | null;
  reb: number | null;
  ast: number | null;
  roster: string;
  photoSource: string;
  changed: boolean;
};
export const nbaSeries = "nba-2627";
export const five = "NBA 5";
export const courtRoles = ["PG", "SG", "SF", "PF", "C"];
export const courtLabels = [
  "Hậu vệ dẫn bóng",
  "Hậu vệ ghi điểm",
  "Tiền phong phụ",
  "Tiền phong chính",
  "Trung phong",
];
export const rosterUrl = (team: (typeof data)[number]) =>
  "https://www.nba.com/team/" + team.team + "/" + team.slug + "/roster";
export const nbaTeams: Club[] = data.map((t) => ({
  id: "nba-" + t.abbr.toLowerCase(),
  name: t.name,
  short: t.abbr,
  color: t.color,
  secondary: t.trim,
  story: t.east ? "Miền Đông" : "Miền Tây",
}));
const espn: Record<number, number> = {
  1643022: 4683730,
  1643563: 5105462,
  1643539: 5105571,
};
const notes: Record<number, string> = {
  1642578: "wizards",
  1643265: "jazz",
  1643572: "hawks",
};
const media = "https://www.nba.com/gamenotes/";
export const nbaCards: Card[] = data.flatMap((t, i) =>
  t.roster.map((p): Card => {
    const id = p.id,
      name = p.first + " " + p.last;
    const changed = id === 1629008 || id === 1629611;
    const fact = [
      name +
        " thi đấu cho " +
        t.name +
        " ở " +
        nbaTeams[i].story.toLowerCase() +
        (p.twoWay ? " theo hợp đồng hai chiều." : "."),
      changed
        ? "Số áo theo danh bạ NBA tại ngày chốt, có thể thay đổi sau khi chuyển đội."
        : "",
    ]
      .join(" ")
      .trim();
    return {
      collection: nbaSeries,
      id: nbaSeries + "-" + id,
      club: nbaTeams[i].id,
      name,
      short: p.last,
      number: p.shirt,
      position: p.pos as HoopsPosition,
      season: "2026/27",
      edition: "Base",
      rarity: "Base",
      country: p.country,
      fact,
      source: "https://www.nba.com/player/" + id + "/" + p.slug,
      portrait: espn[id]
        ? "https://a.espncdn.com/i/headshots/nba/players/full/" +
          espn[id] +
          ".png"
        : id === 1642578
          ? media + "wizards.pdf#page=39"
          : "https://cdn.nba.com/headshots/nba/latest/1040x760/" + id + ".png",
      hoops: {
        cm: p.cm,
        twoWay: p.twoWay,
        pts: p.pts,
        reb: p.reb,
        ast: p.ast,
        changed,
        roster: notes[id] ? media + notes[id] + ".pdf" : rosterUrl(t),
        photoSource: espn[id]
          ? "ESPN"
          : id === 1642578
            ? "Washington Wizards"
            : "NBA.com",
      },
    };
  }),
);
export const nbaById = (id: number) =>
  nbaCards.find((c) => c.id === nbaSeries + "-" + id)!;
export const nbaStars = [1629029, 1641705, 1630162].map(nbaById);
export const sampleFive = [1629029, 1630162, 1628369, 203507, 1641705].map(
  (x) => nbaById(x).id,
);
