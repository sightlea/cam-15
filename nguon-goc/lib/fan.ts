import data from "./fan-teams.json";
import {
  faceNames,
  hairNames,
  hatNames,
  accessoryNames,
  trophyNames,
  floorNames,
} from "./fan-names";
import { goods } from "./goods";
export type Team = {
  name: string;
  short: string;
  badge: string;
  league: string;
  shirt: string;
  shorts: string;
  socks: string;
  pattern: string;
  trim: string;
};
export const teams: Team[] = data;
export const leagues: Record<string, string> = {
  epl: "Premier League",
  laliga: "La Liga",
  seriea: "Serie A",
  bundesliga: "Bundesliga",
  ligue1: "Ligue 1",
  nba: "NBA",
};
export const rarities = ["Common", "Rare", "Epic", "Legendary", "Founder"];
export const metals = ["#a8b7ca", "#2587ff", "#aa54fa", "#ffb127", "#f14a38"];
export const boxNames = [
  "Locker Box",
  "Sneaker Box",
  "Style Box",
  "Fan Room Box",
  "Trophy Case",
  "Stadium Chest",
  "Event Chest",
  "Welcome Box",
];
export const boxDetails = [
  "Áo, quần và tất sân nhà",
  "Giày sân cỏ và bóng rổ",
  "Khuôn mặt, tóc, mũ và phụ kiện",
  "Huy hiệu, đồ sàn và đèn LED",
  "Kỷ vật trên kệ",
  "Sân vận động và thảm đội bóng",
  "Cờ của 5 mùa thẻ",
  "Trang phục và đồ trang trí",
];
export const boxColors = [
  "#247cba",
  "#d84927",
  "#8354bd",
  "#246f60",
  "#b17c28",
  "#244ba4",
  "#ae335c",
  "#ec5733",
];
export const labels = {
  face: "Khuôn mặt",
  hair: "Kiểu tóc",
  hat: "Mũ & băng đô",
  eyes: "Kính",
  mask: "Khẩu trang & mặt nạ",
  shirt: "Áo",
  shorts: "Quần",
  socks: "Tất",
  shoe: "Giày",
  badge: "Logo CLB",
  flag: "Cờ mùa thẻ",
  art: "Tranh & đèn LED",
  rug: "Thảm",
  ground: "Sân vận động",
  floor: "Đồ đặt sàn",
  trophy: "Kệ thành tích",
};
export type Kind = keyof typeof labels;
export const wear: Kind[] = [
  "face",
  "hair",
  "hat",
  "eyes",
  "mask",
  "shirt",
  "shorts",
  "socks",
  "shoe",
];
export const slotGroups: Record<string, string[]> = {
  wall: ["wall1", "wall2", "wall3", "wall4", "wall5", "wall6"],
  trophy: ["trophy1", "trophy2", "trophy3", "trophy4"],
  floor: ["floor1", "floor2", "floor3"],
  rug: ["rug"],
  ground: ["ground"],
  card: ["card1", "card2", "card3", "card4", "card5"],
};
export const interior = Object.values(slotGroups).flat();
export const area = (slot: string) => slot.replace(/\d+$/, "");
export function slotGroup(k: Kind) {
  return ["badge", "flag", "art"].includes(k) ? "wall" : k;
}
export type Look = Record<string, string>;
export type Design = {
  base: string;
  name: string;
  tag: string;
  kind: Kind;
  idx: number;
  team?: Team;
  box: number;
};
export type Piece = Design & { id: string; tier: number };
export const shoes = [
  "Sân cỏ · Than chì",
  "Sân cỏ · Tuyết trắng",
  "Tia chớp cam",
  "Bạc ánh kim",
  "Cỏ non",
  "Hồng đào",
  "Biển sâu",
  "Xanh bạc hà",
  "Đỏ tốc độ",
  "Đinh vàng",
  "Cổ cao · Hoàng gia",
  "Cổ cao · Chicago",
  "Cổ cao · San hô",
  "Cổ cao · Sóng xanh",
  "Cổ cao · Tím khói",
  "Sân gỗ · Trắng kem",
  "Sân gỗ · Hổ phách",
  "Sân gỗ · Xanh rêu",
  "Sân gỗ · Đêm đen",
  "Sân gỗ · Băng giá",
];
export const grounds = [
  "Emirates",
  "Etihad",
  "Old Trafford",
  "Anfield",
  "Santiago Bernabéu",
  "Camp Nou",
  "Allianz Arena",
  "San Siro",
  "Parc des Princes",
  "Wembley",
  "Crypto.com Arena",
  "Madison Square Garden",
];
export const flags = [
  "EPL 2023/24",
  "C1 2026/27",
  "EPL 2026/27",
  "NBA 2026/27",
  "La Liga 2026/27",
];
const arrays: Partial<Record<Kind, string[]>> = {
  face: faceNames,
  hair: hairNames,
  hat: hatNames,
  eyes: accessoryNames.slice(0, 8),
  mask: accessoryNames.slice(8),
  shoe: shoes,
  flag: flags,
  art: [
    "Chữ ký LED",
    "Số áo neon",
    "Bảng tên LED",
    "Tranh sân cỏ",
    "Bảng chiến thuật",
    "Áo treo tường",
  ],
  ground: grounds,
  trophy: trophyNames,
  floor: floorNames,
};
const categories: Record<Kind, number> = {
  shirt: 0,
  shorts: 0,
  socks: 0,
  shoe: 1,
  face: 2,
  hair: 2,
  hat: 2,
  eyes: 2,
  mask: 2,
  badge: 3,
  art: 3,
  floor: 3,
  trophy: 4,
  ground: 5,
  rug: 5,
  flag: 6,
};
const english: Record<string, string> = {
  shirt: "Shirt",
  shorts: "Short",
  socks: "Socks",
  badge: "Logo",
  rug: "Rug",
};
export const designs: Design[] = [];
for (const t of teams) {
  for (const kind of ["shirt", "shorts", "socks", "badge", "rug"] as const) {
    const home = wear.includes(kind);
    designs.push({
      base: kind + "-" + t.badge,
      name: labels[kind] + " " + t.name,
      kind,
      team: t,
      idx: 0,
      box: categories[kind],
      tag: english[kind] + " / " + t.name + " 26-27" + (home ? " / Home" : ""),
    });
  }
}
for (const [key, items] of Object.entries(arrays)) {
  const kind = key as Kind;
  items.forEach((name, i) =>
    designs.push({
      base: key + "-" + i,
      name,
      idx: key === "mask" ? i + 8 : i,
      kind,
      box: categories[kind],
      tag: labels[kind] + " / " + name,
    }),
  );
}
export const edition = (d: Design, tier: number): Piece => ({
  ...d,
  id: "fr-" + d.base + "-" + tier,
  tier,
});
const pieces = new Map<string, Piece>();
for (const d of designs)
  for (let i = 0; i < 5; i++) {
    const p = edition(d, i);
    pieces.set(p.id, p);
  }
export const piece = (id?: string) => (id ? pieces.get(id) : undefined);
export const boxHas = (d: Design, box: number) =>
  box === 7 ? [0, 1, 2, 3, 5].includes(d.box) : d.box === box;
export const pool = (b: number) => designs.filter((d) => boxHas(d, b));
export function popularity(t?: Team) {
  return !t
    ? 0
    : /^(Arsenal|Barcelona|Real Madrid|Liverpool|Manchester United|Manchester City|Bayern München|Paris Saint-Germain|Los Angeles Lakers|Boston Celtics|Golden State Warriors|Juventus|Inter|Milan|Chelsea)$/.test(
          t.name,
        )
      ? 2
      : /^(Tottenham Hotspur|Borussia Dortmund|Atlético Madrid|Marseille|Roma|Napoli|Chicago Bulls|Denver Nuggets|New York Knicks|San Antonio Spurs|Oklahoma City Thunder|Philadelphia 76ers|Miami Heat)$/.test(
            t.name,
          )
        ? 1
        : 0;
}
// Counts per 10,000 free chest openings, ordered like rarities.
export const chestRates = [9000, 800, 170, 28, 2] as const;
export const printable = (s: string) =>
  s.normalize("NFC").trim().replace(/\s+/g, " ");
export const searchKey = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/[^a-z0-9]/g, "");
export type Chest = {
  code: string;
  box: number;
  item: string | null;
  assigned: number;
  received: number;
  opened: number | null;
};
export type Studio = {
  look: Look;
  presets: Record<string, Look>;
  chests: Chest[];
  revision: number;
};
export const kitKey = ["print", "number", "pose"];
export const homeKey = ["sign", "neon", "season"];
export const allKeys = [...wear, ...interior, ...kitKey, ...homeKey, "scarf"];
export const defaults: Look = {
  number: "10",
  pose: "0",
  print: "CẢM",
  sign: "Cảm.",
  neon: "#ffbd67",
  season: "0",
};
export const presetKeys = (slot: string) =>
  slot.startsWith("kit")
    ? [...wear, ...kitKey, "scarf"]
    : [...interior, ...homeKey];
export const pinLook = (ids: string[]) =>
  Object.fromEntries(ids.slice(0, 5).map((id, i) => ["card" + (i + 1), id]));
export const legacySlots: Record<string, string> = {
  shirt: "shirt",
  head: "hat",
  room: "ground",
  wall: "wall1",
  scarf: "scarf",
};
export function startingLook(equip: Look, pins: string[]) {
  const look: Look = { ...defaults, ...pinLook(pins) };
  for (const [k, v] of Object.entries(equip))
    if (legacySlots[k] && goods.some((g) => g.id === v))
      look[legacySlots[k]] = v;
  return look;
}
export function place(look: Look, p: Piece, where?: string): Look {
  const group = slotGroup(p.kind),
    places = slotGroups[group] || [group];
  const key =
    where && places.includes(where)
      ? where
      : (places.find((k) => look[k] === p.id) ??
        places.find((k) => !look[k]) ??
        places[0]);
  const next = { ...look };
  const old = places.find((k) => look[k] === p.id);
  if (old && old !== key) {
    if (look[key]) next[old] = look[key];
    else delete next[old];
  }
  next[key] = p.id;
  return next;
}
export const demoLook = (): Look => ({
  ...defaults,
  face: "fr-face-0-0",
  hair: "fr-hair-0-1",
  shirt: "fr-shirt-9825-3",
  shorts: "fr-shorts-9825-1",
  socks: "fr-socks-9825-1",
  shoe: "fr-shoe-8-2",
  wall1: "fr-flag-2-3",
  wall2: "fr-art-0-3",
  wall3: "fr-badge-9825-2",
  wall4: "fr-art-4-1",
  wall5: "fr-art-3-2",
  wall6: "fr-art-5-1",
  floor1: "fr-floor-0-0",
  floor2: "fr-floor-8-0",
  floor3: "fr-floor-3-1",
  trophy1: "fr-trophy-1-2",
  trophy2: "fr-trophy-2-1",
  trophy3: "fr-trophy-11-2",
  trophy4: "fr-trophy-8-4",
  ground: "fr-ground-0-2",
  rug: "fr-rug-9825-1",
  sign: "Gunners",
  number: "7",
});
