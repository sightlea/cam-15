import { uclTeams, type PlayerStats } from "./ucl-2026";
import { laligaCards, laligaTeams } from "./laliga-2026";

import {
  nbaCards,
  nbaTeams,
  type HoopsPosition,
  type HoopsStats,
} from "./nba-2026";
import { premierCards, premierTeams } from "./epl-2026";

export type CollectionKey =
  | "epl-2324"
  | "ucl-2627"
  | "epl-2627"
  | "laliga-2627"
  | "nba-2627";
export type Position = "GK" | "DF" | "MF" | "FW" | HoopsPosition;

export interface Club {
  id: string;
  name: string;
  short: string;
  color: string;
  secondary: string;
  story: string;
}

export interface Card {
  collection: CollectionKey;
  portrait?: string;
  flag?: string;
  stats?: PlayerStats;
  id: string;
  club: string;
  name: string;
  short: string;
  position: Position;
  number: number | string;
  hoops?: HoopsStats;
  season: string;
  edition: string;
  rarity: string;
  country: string;
  fact: string;
  source: string;
}

export interface Question {
  id: string;
  club: string;
  prompt: string;
  options: string[];
  title: string;
}

export const eplClubs: Club[] = [
  {
    id: "arsenal",
    name: "Arsenal",
    short: "ARS",
    color: "#C52A39",
    secondary: "#F2C8AA",
    story:
      "Từ pha đánh đầu ở Luton đến những trận giữ sạch lưới của Raya, khám phá cuộc đua vô địch của Arsenal mùa 2023/24.",
  },
  {
    id: "man-city",
    name: "Manchester City",
    short: "MCI",
    color: "#68B2D5",
    secondary: "#143556",
    story:
      "Mùa 2023/24 khép lại ở Etihad khi Foden và Rodri ghi bàn đưa City đến chức vô địch Premier League thứ tư liên tiếp.",
  },
  {
    id: "liverpool",
    name: "Liverpool",
    short: "LIV",
    color: "#A71935",
    secondary: "#F0CC85",
    story:
      "Mùa cuối của Jürgen Klopp có bàn thắng thứ 200 của Salah, cú sút xa ở Anfield và chiếc cúp Van Dijk nâng tại Wembley.",
  },
  {
    id: "chelsea",
    name: "Chelsea",
    short: "CHE",
    color: "#2454AF",
    secondary: "#A6CCEF",
    story:
      "Chiếc áo số 20 của Palmer xuất hiện trong hai trận đáng nhớ tại Stamford Bridge vào tháng 4 năm 2024.",
  },
  {
    id: "man-utd",
    name: "Manchester United",
    short: "MUN",
    color: "#A6242C",
    secondary: "#F4C36B",
    story:
      "Từ cú ngả bàn đèn ở Goodison Park đến trận chung kết FA Cup tại Wembley, Garnacho để lại dấu ấn ở cả hai đầu mùa giải.",
  },
  {
    id: "tottenham",
    name: "Tottenham Hotspur",
    short: "TOT",
    color: "#263653",
    secondary: "#B4C5DC",
    story:
      "Son nhận băng đội trưởng mùa hè 2023. Maddison và Romero làm đội phó trong mùa đầu của Ange Postecoglou tại Spurs.",
  },
];

// Historic editions keep their shirt number and club even after a player moves.
const season = "2023/24";
type CardInput = Pick<
  Card,
  | "id"
  | "name"
  | "short"
  | "position"
  | "number"
  | "country"
  | "fact"
  | "source"
>;

function makeClubCards(
  club: string,
  roster: CardInput[],
  hero: { player: string; fact: string; source: string },
): Card[] {
  const base = roster.map((row) => ({
    ...row,
    id: club + "-" + row.id,
    club,
    season,
    collection: "epl-2324" as const,
    edition: "Base",
    rarity: "Base",
  }));
  const featured = base.find((row) => row.id === club + "-" + hero.player);
  if (!featured) throw new Error("Missing featured card for " + club);
  return [
    ...base,
    {
      ...featured,
      id: featured.id + "-heroes",
      edition: "Club Heroes",
      rarity: "Rare",
      fact: hero.fact,
      source: hero.source,
    },
  ];
}

const mostMinutes =
  "https://www.premierleague.com/en/news/4025786/202324-rankings-who-played-the-most-minutes";
const cityFinalDay = "https://www.premierleague.com/en/news/4017087";
const cupFinal =
  "https://www.thefa.com/news/2024/may/25/manchester-united-manchester-city-fa-cup-final-20240525";
const spursCaptains =
  "https://www.tottenhamhotspur.com/news/988109/sonny-named-club-captain";

export const eplCards: Card[] = [
  ...makeClubCards(
    "arsenal",
    [
      {
        id: "saka",
        name: "Bukayo Saka",
        short: "Saka",
        position: "FW",
        number: 7,
        country: "Anh",
        fact: "Saka ghi 16 bàn ở Premier League 2023/24. Anh và Saliba cùng có tên trong danh sách đề cử Cầu thủ trẻ hay nhất mùa.",
        source: "https://www.premierleague.com/en/news/3997092",
      },
      {
        id: "saliba",
        name: "William Saliba",
        short: "Saliba",
        position: "DF",
        number: 2,
        country: "Pháp",
        fact: "Saliba chơi đủ từng phút ở cả 38 trận Premier League. Chỉ một cầu thủ ngoài vị trí thủ môn khác làm được điều đó trong mùa 2023/24.",
        source: mostMinutes,
      },
      {
        id: "raya",
        name: "David Raya",
        short: "Raya",
        position: "GK",
        number: 22,
        country: "Tây Ban Nha",
        fact: "Trong mùa đầu khoác áo Arsenal, Raya giữ sạch lưới 16 trận ở Premier League và giành Găng tay vàng.",
        source: "https://www.premierleague.com/en/news/4049944",
      },
      {
        id: "odegaard",
        name: "Martin Ødegaard",
        short: "Ødegaard",
        position: "MF",
        number: 8,
        country: "Na Uy",
        fact: "Với 102 cơ hội tạo ra ở Premier League 2023/24, đội trưởng Arsenal xếp thứ ba toàn giải về chỉ số này.",
        source: "https://www.premierleague.com/en/news/4025756",
      },
      {
        id: "rice",
        name: "Declan Rice",
        short: "Rice",
        position: "MF",
        number: 41,
        country: "Anh",
        fact: "Khi trận đấu trên sân Luton bước sang phút bù giờ thứ thứ bảy, Rice đánh đầu ấn định chiến thắng 4–3 cho Arsenal.",
        source: "https://www.premierleague.com/en/news/3808753",
      },
    ],
    {
      player: "saka",
      fact: "Phút 12 trận tứ kết lượt đi Champions League gặp Bayern, Saka mở tỷ số bằng cú cứa lòng chân trái. Trận đấu tại Emirates kết thúc 2–2.",
      source:
        "https://www.uefa.com/uefachampionsleague/news/028c-1a9d3cf22106-146814ceec63-1000--report-arsenal-halt-bayern-turnaround/",
    },
  ),

  ...makeClubCards(
    "man-city",
    [
      {
        id: "haaland",
        name: "Erling Haaland",
        short: "Haaland",
        position: "FW",
        number: 9,
        country: "Na Uy",
        fact: "Với 27 bàn ở Premier League 2023/24, Haaland giành Chiếc giày vàng năm thứ hai liên tiếp.",
        source: "https://www.premierleague.com/en/news/4021187",
      },
      {
        id: "dias",
        name: "Rúben Dias",
        short: "Dias",
        position: "DF",
        number: 3,
        country: "Bồ Đào Nha",
        fact: "Chức vô địch năm 2024 là danh hiệu Premier League thứ tư của Dias trong bốn mùa đầu anh chơi bóng tại Anh.",
        source:
          "https://www.mancity.com/news/mens/ruben-dias-season-overview-63854045",
      },
      {
        id: "ederson",
        name: "Ederson",
        short: "Ederson",
        position: "GK",
        number: 31,
        country: "Brazil",
        fact: "Mùa 2023/24 mang về chức vô địch Anh thứ sáu trong bảy mùa cho thủ môn người Brazil mang áo số 31.",
        source:
          "https://www.mancity.com/news/mens/ederson-season-overview-63853884",
      },
      {
        id: "rodri",
        name: "Rodri",
        short: "Rodri",
        position: "MF",
        number: 16,
        country: "Tây Ban Nha",
        fact: "Rodri ghi bàn ấn định tỷ số 3–1 trước West Ham ở vòng cuối, giúp City bảo vệ chức vô địch Premier League.",
        source: cityFinalDay,
      },
      {
        id: "foden",
        name: "Phil Foden",
        short: "Foden",
        position: "MF",
        number: 47,
        country: "Anh",
        fact: "Từ cánh vào trung lộ, Foden chơi ở nhiều vị trí và được bầu là Cầu thủ hay nhất Premier League mùa 2023/24.",
        source:
          "https://www.mancity.com/news/mens/phil-foden-premier-league-player-of-the-season-2023-24-63851619",
      },
    ],
    {
      player: "foden",
      fact: "Trong trận quyết định với West Ham tại Etihad, Foden ghi cả hai bàn đầu tiên ngay trong hiệp một.",
      source: cityFinalDay,
    },
  ),

  ...makeClubCards(
    "liverpool",
    [
      {
        id: "salah",
        name: "Mohamed Salah",
        short: "Salah",
        position: "FW",
        number: 11,
        country: "Ai Cập",
        fact: "Pha lập công trên sân Crystal Palace tháng 12 năm 2023 đưa Salah chạm mốc 200 bàn trên mọi đấu trường cho Liverpool.",
        source:
          "https://www.liverpoolfc.com/news/mohamed-salah-scores-200th-goal-liverpool-0",
      },
      {
        id: "van-dijk",
        name: "Virgil van Dijk",
        short: "Van Dijk",
        position: "DF",
        number: 4,
        country: "Hà Lan",
        fact: "Sau khi Jordan Henderson rời Liverpool năm 2023, Van Dijk tiếp quản băng đội trưởng.",
        source: "https://www.premierleague.com/en/news/4288287",
      },
      {
        id: "alisson",
        name: "Alisson Becker",
        short: "Alisson",
        position: "GK",
        number: 1,
        country: "Brazil",
        fact: "Alisson bắt chính trong trận khai màn Premier League 2023/24 của Liverpool. Hai đội hòa 1–1 tại Stamford Bridge.",
        source: "https://www.premierleague.com/en/match/2367546",
      },
      {
        id: "mac-allister",
        name: "Alexis Mac Allister",
        short: "Mac Allister",
        position: "MF",
        number: 10,
        country: "Argentina",
        fact: "Khi Liverpool hòa Sheffield United 1–1 ở Anfield, Mac Allister tung cú sút xa đưa đội nhà vượt lên. Liverpool thắng 3–1.",
        source: "https://www.premierleague.com/en/news/3949233",
      },
      {
        id: "alexander-arnold",
        name: "Trent Alexander-Arnold",
        short: "Alexander-Arnold",
        position: "DF",
        number: 66,
        country: "Anh",
        fact: "Nhận bóng từ Salah, Alexander-Arnold sút chéo góc gỡ hòa 1–1 trên sân Manchester City tháng 11 năm 2023.",
        source:
          "https://www.liverpoolfc.com/news/watch-every-angle-trent-alexander-arnolds-leveller-man-city",
      },
    ],
    {
      player: "van-dijk",
      fact: "Ở phút 118 trận chung kết Cúp Liên đoàn 2024, Van Dijk đánh đầu từ quả phạt góc của Tsimikas, mang cúp về Liverpool.",
      source:
        "https://www.efl.com/news/2024/february/25/carabao-cup--all-the-post-match-stats/",
    },
  ),

  ...makeClubCards(
    "chelsea",
    [
      {
        id: "palmer",
        name: "Cole Palmer",
        short: "Palmer",
        position: "MF",
        number: 20,
        country: "Anh",
        fact: "Trong trận thắng Manchester United 4–3 tháng 4 năm 2024, Palmer hoàn tất cú hat-trick bằng bàn quyết định ở phút bù giờ thứ 11.",
        source:
          "https://www.chelseafc.com/en/news/article/match-report-chelsea-4-3-man-united",
      },
      {
        id: "sterling",
        name: "Raheem Sterling",
        short: "Sterling",
        position: "FW",
        number: 7,
        country: "Anh",
        fact: "Sau khi mặc số 17 ở mùa đầu tại Chelsea, Sterling đổi sang số 7 trước chiến dịch 2023/24.",
        source:
          "https://www.chelseafc.com/en/news/article/chelsea-squad-numbers-23-24-confirmed",
      },
      {
        id: "petrovic",
        name: "Đorđe Petrović",
        short: "Petrović",
        position: "GK",
        number: 28,
        country: "Serbia",
        fact: "Petrović cản cú sút quyết định của Newcastle trong loạt luân lưu, đưa Chelsea vào bán kết Cúp Liên đoàn mùa 2023/24.",
        source:
          "https://www.chelseafc.com/en/news/article/match-report-chelsea-1-1-newcastle-4-2-on-pens",
      },
      {
        id: "gallagher",
        name: "Conor Gallagher",
        short: "Gallagher",
        position: "MF",
        number: 23,
        country: "Anh",
        fact: "Gallagher lập cú đúp trên sân Selhurst Park trong trận Chelsea thắng ngược Crystal Palace 3–1.",
        source:
          "https://www.chelseafc.com/en/news/article/match-report-crystal-palace-1-3-chelsea",
      },
      {
        id: "thiago-silva",
        name: "Thiago Silva",
        short: "Thiago Silva",
        position: "DF",
        number: 6,
        country: "Brazil",
        fact: "Sau bốn mùa khoác áo Chelsea, trung vệ người Brazil chia tay Stamford Bridge và trở lại Fluminense năm 2024.",
        source:
          "https://www.chelseafc.com/en/news/article/thiago-silva-to-join-fluminense",
      },
    ],
    {
      player: "palmer",
      fact: "Palmer ghi bốn bàn vào lưới Everton ở Stamford Bridge tháng 4 năm 2024. Chelsea thắng 6–0.",
      source:
        "https://www.chelseafc.com/en/news/article/report-chelsea-6-0-everton",
    },
  ),

  ...makeClubCards(
    "man-utd",
    [
      {
        id: "fernandes",
        name: "Bruno Fernandes",
        short: "Fernandes",
        position: "MF",
        number: 8,
        country: "Bồ Đào Nha",
        fact: "Đội trưởng Fernandes kiến tạo cho Kobbie Mainoo nâng tỷ số lên 2–0 trước Manchester City trong chung kết FA Cup 2024.",
        source: cupFinal,
      },
      {
        id: "dalot",
        name: "Diogo Dalot",
        short: "Dalot",
        position: "DF",
        number: 20,
        country: "Bồ Đào Nha",
        fact: "Có thể chơi hậu vệ ở cả hai cánh, Dalot được đồng đội bình chọn là Cầu thủ hay nhất Manchester United mùa 2023/24.",
        source:
          "https://www.manutd.com/en/news/every-winner-of-man-utd-players-player-of-the-year-award",
      },
      {
        id: "onana",
        name: "André Onana",
        short: "Onana",
        position: "GK",
        number: 24,
        country: "Cameroon",
        fact: "Onana cản phạt đền ở phút bù giờ để bảo toàn chiến thắng 1–0 của United trước FC Copenhagen tại Old Trafford.",
        source:
          "https://www.manutd.com/en/news/match-report-man-utd-v-fc-copenhagen-champions-league-24-october-2023",
      },
      {
        id: "rashford",
        name: "Marcus Rashford",
        short: "Rashford",
        position: "FW",
        number: 10,
        country: "Anh",
        fact: "Tháng 3 năm 2024, cú sút xa mở tỷ số của Rashford trên sân Etihad được đề cử Bàn thắng tháng ở Premier League.",
        source:
          "https://www.manutd.com/en/news/marcus-rashford-nominated-for-premier-league-goal-of-the-month-march-2024",
      },
      {
        id: "garnacho",
        name: "Alejandro Garnacho",
        short: "Garnacho",
        position: "FW",
        number: 17,
        country: "Argentina",
        fact: "Garnacho mở tỷ số ở Wembley trước khi Mainoo ghi bàn thứ hai trong trận chung kết FA Cup 2024.",
        source: cupFinal,
      },
    ],
    {
      player: "garnacho",
      fact: "Cú ngả bàn đèn trên sân Everton tháng 11 năm 2023 giúp Garnacho giành giải Bàn thắng đẹp nhất mùa của Manchester United.",
      source:
        "https://www.manutd.com/en/news/alejandro-garnacho-wins-man-utd-goal-of-the-season-award-2023-24",
    },
  ),

  ...makeClubCards(
    "tottenham",
    [
      {
        id: "son",
        name: "Son Heung-min",
        short: "Son",
        position: "FW",
        number: 7,
        country: "Hàn Quốc",
        fact: "Spurs trao băng đội trưởng cho Son vào tháng 8 năm 2023, ngay trước vòng khai mạc Premier League.",
        source: spursCaptains,
      },
      {
        id: "romero",
        name: "Cristian Romero",
        short: "Romero",
        position: "DF",
        number: 17,
        country: "Argentina",
        fact: "Mùa 2023/24, Romero cùng James Maddison giữ vai trò đội phó, hỗ trợ đội trưởng Son Heung-min.",
        source: spursCaptains,
      },
      {
        id: "vicario",
        name: "Guglielmo Vicario",
        short: "Vicario",
        position: "GK",
        number: 13,
        country: "Ý",
        fact: "Ngay mùa đầu chơi ở Anh, Vicario bắt trọn từng phút của 38 trận Premier League cho Tottenham.",
        source: mostMinutes,
      },
      {
        id: "maddison",
        name: "James Maddison",
        short: "Maddison",
        position: "MF",
        number: 10,
        country: "Anh",
        fact: "Maddison lần đầu khoác áo số 10 cho Spurs mùa 2023/24. Cùng đợt công bố số áo, Vicario nhận số 13.",
        source:
          "https://www.tottenhamhotspur.com/news/988283/202324-premier-league-squad-numbers-confirmed",
      },
      {
        id: "porro",
        name: "Pedro Porro",
        short: "Porro",
        position: "DF",
        number: 23,
        country: "Tây Ban Nha",
        fact: "Cú sút xa hạ Burnley ở FA Cup mang về cho Porro giải Bàn thắng tháng 1 năm 2024 của Tottenham.",
        source:
          "https://www.tottenhamhotspur.com/news/986991/porro-claims-clubs-goal-of-the-month-title-for-january",
      },
    ],
    {
      player: "son",
      fact: "Trong chiến thắng 5–2 tại sân Burnley, Son lập hat-trick còn hai đội phó Romero và Maddison mỗi người ghi một bàn.",
      source:
        "https://www.tottenhamhotspur.com/news/987845/sonny-on-romero-maddison-and-why-the-collective-is-everything",
    },
  ),
];

// EPL IDs and their original order are permanent. The same player can have a new card in any series.
export const uclCards: Card[] = uclTeams.flatMap((team) =>
  team.players.map((player) => ({
    ...player,
    club: team.id,
    season: "2026/27",
    collection: "ucl-2627" as const,
    edition: "Base",
    rarity: "Base",
  })),
);
export const cards = [
  ...eplCards,
  ...uclCards,
  ...premierCards,
  ...laligaCards,
  ...nbaCards,
];
const knownClubs = new Map(eplClubs.map((club) => [club.id, club]));
export const uclClubs: Club[] = uclTeams.map(
  ({ id, name, short, color, secondary }) =>
    knownClubs.get(id) ?? { id, name, short, color, secondary, story: "" },
);
for (const team of [
  ...uclClubs,
  ...premierTeams,
  ...laligaTeams,
  ...nbaTeams,
]) {
  if (!knownClubs.has(team.id)) knownClubs.set(team.id, team);
}
export const clubs = Array.from(knownClubs.values());
export const collections = {
  "nba-2627": {
    id: "nba-2627",
    league: "NBA",
    short: "NBA",
    season: "2026/27",
    cards: nbaCards,
    clubs: nbaTeams,
  },
  "epl-2627": {
    id: "epl-2627",
    league: "Premier League",
    short: "EPL",
    season: "2026/27",
    cards: premierCards,
    clubs: premierTeams.map((team) => knownClubs.get(team.id)!),
  },
  "laliga-2627": {
    id: "laliga-2627",
    league: "La Liga",
    short: "LALIGA",
    season: "2026/27",
    cards: laligaCards,
    clubs: laligaTeams.map((team) => knownClubs.get(team.id)!),
  },
  "ucl-2627": {
    id: "ucl-2627",
    league: "UEFA Champions League",
    short: "C1",
    season: "2026/27",
    cards: uclCards,
    clubs: uclClubs,
  },
  "epl-2324": {
    id: "epl-2324",
    league: "Premier League",
    short: "EPL",
    season: "2023/24",
    cards: eplCards,
    clubs: eplClubs,
  },
} as const;
export const collectionList = Object.values(collections);
export const isStarter = (card: Card) =>
  card.collection === "epl-2324" && card.edition === "Base";
export const cardLabel = (card: Card) =>
  collections[card.collection].short +
  " " +
  card.season +
  (card.edition === "Base" ? "" : " · " + card.edition);

export const questions: Question[] = [
  {
    id: "arsenal-1",
    club: "arsenal",
    prompt:
      "David Raya giữ sạch lưới bao nhiêu trận khi đoạt Găng tay vàng Premier League 2023/24?",
    options: ["12 trận", "16 trận", "20 trận"],
    title: "Găng tay vàng",
  },
  {
    id: "arsenal-2",
    club: "arsenal",
    prompt:
      "Rice ấn định chiến thắng 4–3 ở Luton tháng 12 năm 2023 bằng cách nào?",
    options: ["Sút phạt trực tiếp", "Vô-lê chân trái", "Đánh đầu"],
    title: "Phút bù giờ ở Luton",
  },
  {
    id: "arsenal-3",
    club: "arsenal",
    prompt:
      "Saka mở tỷ số trận tứ kết lượt đi Champions League tháng 4 năm 2024 trước đối thủ nào?",
    options: ["Bayern München", "Porto", "Dortmund"],
    title: "Tứ kết Champions League",
  },
  {
    id: "man-city-1",
    club: "man-city",
    prompt:
      "Haaland ghi bao nhiêu bàn khi giành Chiếc giày vàng Premier League 2023/24?",
    options: ["27 bàn", "31 bàn", "36 bàn"],
    title: "Chiếc giày vàng",
  },
  {
    id: "man-city-2",
    club: "man-city",
    prompt: "Ai được bầu là Cầu thủ hay nhất Premier League mùa 2023/24?",
    options: ["Erling Haaland", "Phil Foden", "Rúben Dias"],
    title: "Cầu thủ của mùa giải",
  },
  {
    id: "man-city-3",
    club: "man-city",
    prompt:
      "Sau cú đúp của Foden, ai ấn định tỷ số 3–1 trước West Ham ở vòng cuối mùa 2023/24?",
    options: ["Kevin De Bruyne", "Bernardo Silva", "Rodri"],
    title: "Ngày nâng cúp",
  },
  {
    id: "liverpool-1",
    club: "liverpool",
    prompt:
      "Salah cán mốc 200 bàn cho Liverpool vào tháng 12 năm 2023 ngay trên sân đội nào?",
    options: ["Chelsea", "Crystal Palace", "West Ham United"],
    title: "Cột mốc 200 bàn",
  },
  {
    id: "liverpool-2",
    club: "liverpool",
    prompt:
      "Ai chuyền bóng cho Alexander-Arnold gỡ hòa ở Etihad tháng 11 năm 2023?",
    options: ["Mohamed Salah", "Luis Díaz", "Cody Gakpo"],
    title: "Bàn gỡ ở Etihad",
  },
  {
    id: "liverpool-3",
    club: "liverpool",
    prompt:
      "Trong chung kết Cúp Liên đoàn 2024, Van Dijk đánh đầu ghi bàn từ pha bóng nào?",
    options: [
      "Quả tạt trong một pha phản công",
      "Đường phất dài từ thủ môn",
      "Quả phạt góc của Tsimikas",
    ],
    title: "Đêm chung kết Wembley",
  },
  {
    id: "chelsea-1",
    club: "chelsea",
    prompt:
      "Sterling đổi từ số áo 17 sang số nào tại Chelsea vào đầu mùa 2023/24?",
    options: ["Số 11", "Số 20", "Số 7"],
    title: "Số áo mới",
  },
  {
    id: "chelsea-2",
    club: "chelsea",
    prompt:
      "Thiago Silva trở về câu lạc bộ Brazil nào sau khi rời Chelsea năm 2024?",
    options: ["Fluminense", "Santos", "Palmeiras"],
    title: "Ngày trở về Brazil",
  },
  {
    id: "chelsea-3",
    club: "chelsea",
    prompt:
      "Trong trận Chelsea thắng Everton 6–0 tháng 4 năm 2024, Palmer ghi bao nhiêu bàn?",
    options: ["Ba bàn", "Bốn bàn", "Năm bàn"],
    title: "Màn trình diễn của Palmer",
  },
  {
    id: "man-utd-1",
    club: "man-utd",
    prompt:
      "Ai được chính các đồng đội bầu là Cầu thủ hay nhất Manchester United mùa 2023/24?",
    options: ["Diogo Dalot", "Marcus Rashford", "Bruno Fernandes"],
    title: "Lá phiếu của đồng đội",
  },
  {
    id: "man-utd-2",
    club: "man-utd",
    prompt:
      "Ai ghi bàn còn lại cho United sau pha mở tỷ số của Garnacho ở chung kết FA Cup 2024?",
    options: ["Scott McTominay", "Marcus Rashford", "Kobbie Mainoo"],
    title: "Chung kết FA Cup",
  },
  {
    id: "man-utd-3",
    club: "man-utd",
    prompt:
      "Garnacho thực hiện cú ngả bàn đèn đoạt giải Bàn thắng mùa của United trên sân đội nào?",
    options: ["Fulham", "Everton", "Brentford"],
    title: "Cú ngả bàn đèn",
  },
  {
    id: "tottenham-1",
    club: "tottenham",
    prompt:
      "Son nhận băng đội trưởng mùa hè 2023. Cặp cầu thủ nào được chọn làm đội phó?",
    options: ["Vicario và Porro", "Romero và Maddison", "Porro và Udogie"],
    title: "Ban cán sự mới",
  },
  {
    id: "tottenham-2",
    club: "tottenham",
    prompt:
      "Pha sút xa của Pedro Porro hạ Burnley tháng 1 năm 2024 diễn ra ở giải nào?",
    options: ["Premier League", "Cúp Liên đoàn", "FA Cup"],
    title: "Cú sút xa của Porro",
  },
  {
    id: "tottenham-3",
    club: "tottenham",
    prompt:
      "Son đóng góp bao nhiêu bàn trong chiến thắng 5–2 của Spurs tại Burnley mùa 2023/24?",
    options: ["Ba bàn", "Một bàn", "Hai bàn"],
    title: "Cơn mưa bàn thắng ở Burnley",
  },
];
