import { collections, type Card, type CollectionKey } from "./catalog";
export const release = {
  version: "1.6",
  day: "15/12/2026",
} as const;
// The launch gift remains one per account across subsequent releases.
export const welcome = {
  version: "1.1",
  code: "welcome-1.1",
  series: "ucl-2627",
} as const;
// Stable receipt keys, independent of the version of the release popup.
export const premierGift = {
  series: "epl-2627",
  codes: ["epl-2627-gift-1", "epl-2627-gift-2", "epl-2627-gift-3"],
} as const;
export const nbaGift = {
  series: "nba-2627",
  code: "nba-2627-welcome",
} as const;
export const laligaGift = {
  series: "laliga-2627",
  code: "laliga-2627-welcome",
} as const;
export type Pack = {
  code: string;
  series: CollectionKey;
  received: number;
  opened: number | null;
  card: string | null;
  buns: number | null;
  duplicate: number;
};
export function packName(id: CollectionKey) {
  return "Pack " + collections[id].short + " " + collections[id].season;
}
export function serial(c: Card) {
  return String(
    collections[c.collection].cards.findIndex((v) => v.id === c.id) + 1,
  ).padStart(3, "0");
}
const majorClubs = new Set([
  "man-city",
  "arsenal",
  "liverpool",
  "barcelona",
  "man-utd",
  "chelsea",
  "real-madrid",
  "bayern-munchen",
  "paris",
  "inter",
  "atleti",
  "b-dortmund",
  "tottenham",
]);
const headliners = new Set([
  "Kylian Mbappé",
  "Lamine Yamal",
  "Erling Haaland",
  "Bukayo Saka",
  "Mohamed Salah",
  "Harry Kane",
  "Phil Foden",
  "Vinícius Júnior",
  "Jude Bellingham",
  "Ousmane Dembélé",
  "Viktor Gyökeres",
  "Bruno Fernandes",
  "Cole Palmer",
  "Son Heung-min",
  "Rodri",
  "Florian Wirtz",
  "Virgil van Dijk",
  "Pedri",
  "Raphinha",
  "Julián Álvarez",
  "Antony",
  "Isco",
  "Nico Williams",
  "Antoine Griezmann",
  "Dani Olmo",
]);
export function cardWeight(c: Card) {
  if (c.edition === "Club Heroes") return 1;
  if (majorClubs.has(c.club)) {
    if (headliners.has(c.name) || (c.stats?.rating ?? 0) >= 7.6) return 2;
    return (c.stats?.rating ?? 0) >= 7.2 ? 4 : 6;
  }
  return 8;
}

// Both the public percentages and the server use this same immutable catalogue.
export function totalWeight(series: CollectionKey) {
  return collections[series].cards.reduce((sum, c) => sum + cardWeight(c), 0);
}
export function cardForIndex(series: CollectionKey, index: number) {
  if (!Number.isInteger(index) || index < 0) throw RangeError("Invalid index");
  for (const c of collections[series].cards) {
    index -= cardWeight(c);
    if (index < 0) return c;
  }
  throw RangeError("Invalid index");
}
export const packPercentage = (c: Card) =>
  ((cardWeight(c) * 100) / totalWeight(c.collection))
    .toFixed(3)
    .replace(".", ",") + "%";
