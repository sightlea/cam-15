import type { Card, Club } from "./catalog";

// League phase, Matchday 6. UEFA squad identities and kit numbers, FotMob season 47760 for performance.
// Excludes qualifying rounds. Card IDs stay fixed when a new statistics snapshot is published.
export const uclDate = "12/12/2026";
export const uclMatchday = 6;
export const uclStandings =
  "https://www.uefa.com/uefachampionsleague/standings/";
export const uclStatsSource =
  "https://www.fotmob.com/leagues/42/stats/champions-league";
export interface PlayerStats {
  matches: number;
  minutes: number;
  goals: number;
  assists: number;
  rating: number;
  saves?: number;
  cleanSheets?: number;
}
type Entry = Omit<
  Card,
  "collection" | "season" | "club" | "edition" | "rarity"
> & { stats: PlayerStats; portrait: string };
type Team = Omit<Club, "story"> & {
  rank: number;
  points: number;
  squad: string;
  players: [Entry, Entry, Entry];
};
export const uclTeams: Team[] = [
  {
    id: "real-madrid",
    name: "Real Madrid",
    short: "RMA",
    color: "#363978",
    secondary: "#f9c369",
    rank: 1,
    points: 18,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50051--real-madrid/squad/",
    players: [
      {
        id: "ucl-2627-real-madrid-kylian-mbappe",
        name: "Kylian Mbappé",
        short: "Mbappé",
        country: "Pháp",
        position: "FW",
        number: 10,
        fact: "Mbappé góp dấu giày vào 10 trong 22 bàn của Real Madrid. Anh còn tạo ra 5 cơ hội lớn cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250076574--kylian-mbappe/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076574.jpg",
        stats: {
          matches: 6,
          minutes: 537,
          goals: 8,
          assists: 2,
          rating: 8.68,
        },
      },
      {
        id: "ucl-2627-real-madrid-jude-bellingham",
        name: "Jude Bellingham",
        short: "Bellingham",
        country: "Anh",
        position: "MF",
        number: 5,
        fact: "Ngoài 3 lần tự mình lập công, Bellingham còn tạo 8 cơ hội từ tuyến giữa.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250128377--jude-bellingham/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250128377.jpg",
        stats: {
          matches: 6,
          minutes: 489,
          goals: 3,
          assists: 1,
          rating: 8.02,
        },
      },
      {
        id: "ucl-2627-real-madrid-vinicius-junior",
        name: "Vinícius Júnior",
        short: "Vini Jr.",
        country: "Brazil",
        position: "FW",
        number: 7,
        fact: "Vinícius có 4 đường chuyền tạo cơ hội trong 387 phút thi đấu, trong đó có một cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250121533--vinicius-junior/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250121533.jpg",
        stats: {
          matches: 5,
          minutes: 387,
          goals: 1,
          assists: 0,
          rating: 7.1,
        },
      },
    ],
  },
  {
    id: "barcelona",
    name: "Barcelona",
    short: "BAR",
    color: "#233e97",
    secondary: "#bd1944",
    rank: 2,
    points: 15,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50080--barcelona/squad/",
    players: [
      {
        id: "ucl-2627-barcelona-lamine-yamal",
        name: "Lamine Yamal",
        short: "Yamal",
        country: "Tây Ban Nha",
        position: "FW",
        number: 10,
        fact: "Yamal góp công vào 7 bàn sau 4 lần ra sân. Trung bình mỗi 90 phút, anh qua người thành công 4 lần.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250176450--lamine-yamal/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250176450.jpg",
        stats: {
          matches: 4,
          minutes: 360,
          goals: 3,
          assists: 4,
          rating: 8.73,
        },
      },
      {
        id: "ucl-2627-barcelona-raphinha",
        name: "Raphinha",
        short: "Raphinha",
        country: "Brazil",
        position: "FW",
        number: 11,
        fact: "Cứ 61 phút trên sân, Raphinha lại có một bàn thắng. Anh cũng tạo 10 cơ hội cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250112880--raphinha/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250112880.jpg",
        stats: {
          matches: 5,
          minutes: 305,
          goals: 5,
          assists: 0,
          rating: 7.99,
        },
      },
      {
        id: "ucl-2627-barcelona-pedri",
        name: "Pedri",
        short: "Pedri",
        country: "Tây Ban Nha",
        position: "MF",
        number: 8,
        fact: "Pedri tạo 10 cơ hội sau 5 trận. Một nửa trong số đó là cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250143693--pedri/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250143693.jpg",
        stats: {
          matches: 5,
          minutes: 310,
          goals: 0,
          assists: 1,
          rating: 7.25,
        },
      },
    ],
  },
  {
    id: "paris",
    name: "Paris Saint-Germain",
    short: "PSG",
    color: "#112351",
    secondary: "#db2741",
    rank: 3,
    points: 14,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52747--paris/squad/",
    players: [
      {
        id: "ucl-2627-paris-ousmane-dembele",
        name: "Ousmane Dembélé",
        short: "Dembélé",
        country: "Pháp",
        position: "FW",
        number: 10,
        fact: "Chỉ cần 265 phút, Dembélé đã trực tiếp ghi hoặc kiến tạo 7 bàn cho PSG.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250066886--ousmane-dembele/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250066886.jpg",
        stats: {
          matches: 5,
          minutes: 265,
          goals: 4,
          assists: 3,
          rating: 7.87,
        },
      },
      {
        id: "ucl-2627-paris-vitinha",
        name: "Vitinha",
        short: "Vitinha",
        country: "Bồ Đào Nha",
        position: "MF",
        number: 17,
        fact: "Vitinha hoàn thành trung bình 82,8 đường chuyền mỗi 90 phút. Anh còn tạo ra 9 cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250101444--vitinha/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250101444.jpg",
        stats: {
          matches: 6,
          minutes: 524,
          goals: 2,
          assists: 2,
          rating: 7.96,
        },
      },
      {
        id: "ucl-2627-paris-desire-doue",
        name: "Désiré Doué",
        short: "Doué",
        country: "Pháp",
        position: "FW",
        number: 14,
        fact: "Doué góp dấu giày vào 5 bàn chỉ trong 218 phút thi đấu. Anh tạo 3 cơ hội lớn cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250162177--desire-doue/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250162177.jpg",
        stats: {
          matches: 3,
          minutes: 218,
          goals: 3,
          assists: 2,
          rating: 8.77,
        },
      },
    ],
  },
  {
    id: "como",
    name: "Como",
    short: "COM",
    color: "#1640ae",
    secondary: "#ded2ad",
    rank: 4,
    points: 13,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/79946--como/squad/",
    players: [
      {
        id: "ucl-2627-como-nico-paz",
        name: "Nico Paz",
        short: "Nico Paz",
        country: "Argentina",
        position: "MF",
        number: 10,
        fact: "Paz tạo 11 cơ hội và có 5 kiến tạo. Tính thêm 3 bàn tự ghi, anh góp công vào 8 trong 20 bàn của Como.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250153621--nico-paz/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250153621.jpg",
        stats: {
          matches: 6,
          minutes: 498,
          goals: 3,
          assists: 5,
          rating: 8.37,
        },
      },
      {
        id: "ucl-2627-como-tasos-douvikas",
        name: "Tasos Douvikas",
        short: "Douvikas",
        country: "Hy Lạp",
        position: "FW",
        number: 9,
        fact: "Trung phong người Hy Lạp ghi 6 bàn trong 366 phút, trung bình 61 phút cho một bàn thắng.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250116683--tasos-douvikas/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250116683.jpg",
        stats: {
          matches: 6,
          minutes: 366,
          goals: 6,
          assists: 1,
          rating: 7.36,
        },
      },
      {
        id: "ucl-2627-como-martin-baturina",
        name: "Martin Baturina",
        short: "Baturina",
        country: "Croatia",
        position: "MF",
        number: 20,
        fact: "Baturina vừa có 2 bàn vừa có 2 kiến tạo. Anh tạo thêm dấu ấn ở tuyến giữa với 9 lần mở ra cơ hội dứt điểm.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250140940--martin-baturina/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250140940.jpg",
        stats: {
          matches: 6,
          minutes: 341,
          goals: 2,
          assists: 2,
          rating: 7.56,
        },
      },
    ],
  },
  {
    id: "real-betis",
    name: "Real Betis",
    short: "BET",
    color: "#088243",
    secondary: "#d3e1cb",
    rank: 5,
    points: 13,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52265--real-betis/squad/",
    players: [
      {
        id: "ucl-2627-real-betis-isco",
        name: "Isco",
        short: "Isco",
        country: "Tây Ban Nha",
        position: "MF",
        number: 22,
        fact: "Isco tạo ra 18 cơ hội, trong đó có 4 cơ hội lớn. Anh cũng trực tiếp góp công vào 4 bàn của Betis.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/150711837--isco/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/150711837.jpg",
        stats: {
          matches: 6,
          minutes: 409,
          goals: 2,
          assists: 2,
          rating: 7.72,
        },
      },
      {
        id: "ucl-2627-real-betis-antony",
        name: "Antony",
        short: "Antony",
        country: "Brazil",
        position: "FW",
        number: 7,
        fact: "Antony có 15 đường chuyền tạo cơ hội trong 429 phút trên sân. Ba trong số đó là cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250144211--antony/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250144211.jpg",
        stats: {
          matches: 6,
          minutes: 429,
          goals: 0,
          assists: 1,
          rating: 7.36,
        },
      },
      {
        id: "ucl-2627-real-betis-marc-bartra",
        name: "Marc Bartra",
        short: "Bartra",
        country: "Tây Ban Nha",
        position: "DF",
        number: 5,
        fact: "Trung vệ Bartra ghi 2 bàn cho Betis chỉ trong 3 lần ra sân, mỗi trận anh chơi đủ 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250010245--marc-bartra/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250010245.jpg",
        stats: {
          matches: 3,
          minutes: 270,
          goals: 2,
          assists: 0,
          rating: 7.92,
        },
      },
    ],
  },
  {
    id: "b-dortmund",
    name: "Borussia Dortmund",
    short: "BVB",
    color: "#efb51b",
    secondary: "#0d1013",
    rank: 6,
    points: 13,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52758--b-dortmund/squad/",
    players: [
      {
        id: "ucl-2627-b-dortmund-serhou-guirassy",
        name: "Serhou Guirassy",
        short: "Guirassy",
        country: "Guinea",
        position: "FW",
        number: 9,
        fact: "Guirassy ghi một nửa số bàn của Dortmund sau 6 lượt đấu. Anh cần trung bình 72 phút cho mỗi bàn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250080553--serhou-guirassy/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250080553.jpg",
        stats: {
          matches: 6,
          minutes: 360,
          goals: 5,
          assists: 0,
          rating: 7.32,
        },
      },
      {
        id: "ucl-2627-b-dortmund-fabio-silva",
        name: "Fábio Silva",
        short: "Fábio Silva",
        country: "Bồ Đào Nha",
        position: "FW",
        number: 21,
        fact: "Fábio Silva có 3 đường kiến tạo trong 347 phút thi đấu. Anh còn tự mình ghi một bàn cho Dortmund.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250113350--fabio-silva/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250113350.jpg",
        stats: {
          matches: 6,
          minutes: 347,
          goals: 1,
          assists: 3,
          rating: 7.16,
        },
      },
      {
        id: "ucl-2627-b-dortmund-gregor-kobel",
        name: "Gregor Kobel",
        short: "Kobel",
        country: "Thụy Sĩ",
        position: "GK",
        number: 1,
        fact: "Kobel bắt chính trọn 540 phút và cản phá thành công 18 cú sút, trung bình 3 lần mỗi trận.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250069832--gregor-kobel/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250069832.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.05,
          saves: 18,
          cleanSheets: 0,
        },
      },
    ],
  },
  {
    id: "liverpool",
    name: "Liverpool",
    short: "LIV",
    color: "#a71935",
    secondary: "#f0cc85",
    rank: 7,
    points: 12,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/7889--liverpool/squad/",
    players: [
      {
        id: "ucl-2627-liverpool-florian-wirtz",
        name: "Florian Wirtz",
        short: "Wirtz",
        country: "Đức",
        position: "MF",
        number: 7,
        fact: "Wirtz có 14 đường chuyền tạo cơ hội trong 6 trận. Anh trực tiếp góp công vào 4 bàn của Liverpool.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250139445--florian-wirtz/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250139445.jpg",
        stats: {
          matches: 6,
          minutes: 429,
          goals: 3,
          assists: 1,
          rating: 8.03,
        },
      },
      {
        id: "ucl-2627-liverpool-alexander-isak",
        name: "Alexander Isak",
        short: "Isak",
        country: "Thụy Điển",
        position: "FW",
        number: 9,
        fact: "Trong 247 phút, Isak ghi 3 bàn và kiến tạo một bàn. Trung bình cứ gần 62 phút anh lại góp công vào một bàn thắng.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250089868--alexander-isak/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250089868.jpg",
        stats: {
          matches: 5,
          minutes: 247,
          goals: 3,
          assists: 1,
          rating: 7.21,
        },
      },
      {
        id: "ucl-2627-liverpool-alisson-becker",
        name: "Alisson Becker",
        short: "Alisson",
        country: "Brazil",
        position: "GK",
        number: 1,
        fact: "Bên cạnh 15 lần cứu thua, Alisson còn trực tiếp kiến tạo một bàn cho Liverpool.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250099867--alisson-becker/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250099867.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 1,
          rating: 6.61,
          saves: 15,
          cleanSheets: 1,
        },
      },
    ],
  },
  {
    id: "sporting-cp",
    name: "Sporting CP",
    short: "SCP",
    color: "#00855a",
    secondary: "#fff4dc",
    rank: 8,
    points: 11,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50149--sporting-cp/squad/",
    players: [
      {
        id: "ucl-2627-sporting-cp-luis-suarez",
        name: "Luis Suárez",
        short: "Suárez",
        country: "Colombia",
        position: "FW",
        number: 97,
        fact: "Tiền đạo người Colombia ghi 6 trong 10 bàn của Sporting CP. Anh cũng tạo ra 2 cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250147458--luis-suarez/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250147458.jpg",
        stats: {
          matches: 6,
          minutes: 510,
          goals: 6,
          assists: 0,
          rating: 7.85,
        },
      },
      {
        id: "ucl-2627-sporting-cp-goncalo-inacio",
        name: "Gonçalo Inácio",
        short: "Inácio",
        country: "Bồ Đào Nha",
        position: "DF",
        number: 25,
        fact: "Inácio chơi đủ 540 phút ở hàng thủ và hoàn thành trung bình 52,8 đường chuyền mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250136464--goncalo-inacio/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250136464.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.01,
        },
      },
      {
        id: "ucl-2627-sporting-cp-geny-catamo",
        name: "Geny Catamo",
        short: "Catamo",
        country: "Mozambique",
        position: "FW",
        number: 10,
        fact: "Catamo tạo 6 cơ hội và có trung bình 2,2 pha qua người thành công mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250145845--geny-catamo/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250145845.jpg",
        stats: {
          matches: 6,
          minutes: 401,
          goals: 1,
          assists: 0,
          rating: 7.16,
        },
      },
    ],
  },
  {
    id: "arsenal",
    name: "Arsenal",
    short: "ARS",
    color: "#c52a39",
    secondary: "#f2c8aa",
    rank: 9,
    points: 11,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52280--arsenal/squad/",
    players: [
      {
        id: "ucl-2627-arsenal-viktor-gyokeres",
        name: "Viktor Gyökeres",
        short: "Gyökeres",
        country: "Thụy Điển",
        position: "FW",
        number: 14,
        fact: "Gyökeres ghi hoặc kiến tạo 5 trong 11 bàn của Arsenal. Anh còn tạo 8 cơ hội cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250105927--viktor-gyokeres/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250105927.jpg",
        stats: {
          matches: 6,
          minutes: 415,
          goals: 3,
          assists: 2,
          rating: 7.36,
        },
      },
      {
        id: "ucl-2627-arsenal-bukayo-saka",
        name: "Bukayo Saka",
        short: "Saka",
        country: "Anh",
        position: "FW",
        number: 7,
        fact: "Sau 108 phút trên sân, Saka đã có cả bàn thắng lẫn kiến tạo. Anh qua người thành công 3,3 lần mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250106939--bukayo-saka/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250106939.jpg",
        stats: {
          matches: 3,
          minutes: 108,
          goals: 1,
          assists: 1,
          rating: 7.31,
        },
      },
      {
        id: "ucl-2627-arsenal-declan-rice",
        name: "Declan Rice",
        short: "Rice",
        country: "Anh",
        position: "MF",
        number: 41,
        fact: "Rice chơi trọn 6 trận. Anh hoàn thành trung bình 75,5 đường chuyền mỗi 90 phút và tạo 7 cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250083732--declan-rice/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250083732.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 1,
          rating: 7.83,
        },
      },
    ],
  },
  {
    id: "aston-villa",
    name: "Aston Villa",
    short: "AVL",
    color: "#7b2441",
    secondary: "#90cafa",
    rank: 10,
    points: 10,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52683--aston-villa/squad/",
    players: [
      {
        id: "ucl-2627-aston-villa-nicolas-jackson",
        name: "Nicolas Jackson",
        short: "Jackson",
        country: "Senegal",
        position: "FW",
        number: 11,
        fact: "Jackson tự ghi 3 bàn và tạo 9 cơ hội cho đồng đội. Trong số đó có 3 cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250163689--nicolas-jackson/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250163689.jpg",
        stats: {
          matches: 6,
          minutes: 486,
          goals: 3,
          assists: 0,
          rating: 7.36,
        },
      },
      {
        id: "ucl-2627-aston-villa-john-mcginn",
        name: "John McGinn",
        short: "McGinn",
        country: "Scotland",
        position: "MF",
        number: 7,
        fact: "McGinn tạo 9 cơ hội qua 6 trận, trong đó có 2 cơ hội lớn. Anh cũng có một bàn cho Aston Villa.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250058958--john-mcginn/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250058958.jpg",
        stats: {
          matches: 6,
          minutes: 494,
          goals: 1,
          assists: 0,
          rating: 7.27,
        },
      },
      {
        id: "ucl-2627-aston-villa-zion-suzuki",
        name: "Zion Suzuki",
        short: "Suzuki",
        country: "Nhật Bản",
        position: "GK",
        number: 1,
        fact: "Suzuki có 17 lần cứu thua và một trận giữ sạch lưới. Từ khung thành, anh còn tạo được 2 cơ hội cho tuyến trên.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250218560--zion-suzuki/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250218560.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.03,
          saves: 17,
          cleanSheets: 1,
        },
      },
    ],
  },
  {
    id: "man-city",
    name: "Manchester City",
    short: "MCI",
    color: "#68b2d5",
    secondary: "#143556",
    rank: 11,
    points: 10,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52919--man-city/squad/",
    players: [
      {
        id: "ucl-2627-man-city-erling-haaland",
        name: "Erling Haaland",
        short: "Haaland",
        country: "Na Uy",
        position: "FW",
        number: 9,
        fact: "Haaland có 6 bàn trong 450 phút thi đấu, trung bình cứ 75 phút lại ghi một bàn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250103758--erling-haaland/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250103758.jpg",
        stats: {
          matches: 5,
          minutes: 450,
          goals: 6,
          assists: 0,
          rating: 7.99,
        },
      },
      {
        id: "ucl-2627-man-city-phil-foden",
        name: "Phil Foden",
        short: "Foden",
        country: "Anh",
        position: "MF",
        number: 47,
        fact: "Foden góp công vào 4 bàn chỉ trong 229 phút. Anh cũng có 5 đường chuyền tạo cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250101534--phil-foden/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250101534.jpg",
        stats: {
          matches: 3,
          minutes: 229,
          goals: 3,
          assists: 1,
          rating: 7.72,
        },
      },
      {
        id: "ucl-2627-man-city-enzo-fernandez",
        name: "Enzo Fernández",
        short: "Enzo",
        country: "Argentina",
        position: "MF",
        number: 17,
        fact: "Enzo tạo 13 cơ hội từ tuyến giữa, trong đó có 2 cơ hội lớn. Anh có cả bàn thắng lẫn kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250174838--enzo-fernandez/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250174838.jpg",
        stats: {
          matches: 6,
          minutes: 463,
          goals: 1,
          assists: 1,
          rating: 7.37,
        },
      },
    ],
  },
  {
    id: "galatasaray",
    name: "Galatasaray",
    short: "GAL",
    color: "#c0232f",
    secondary: "#f5aa00",
    rank: 12,
    points: 10,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50067--galatasaray/squad/",
    players: [
      {
        id: "ucl-2627-galatasaray-victor-osimhen",
        name: "Victor Osimhen",
        short: "Osimhen",
        country: "Nigeria",
        position: "FW",
        number: 45,
        fact: "Osimhen thi đấu 264 trong 270 phút tối đa ở 3 lần ra sân và ghi một bàn cho Galatasaray.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250132987--victor-osimhen/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250132987.jpg",
        stats: {
          matches: 3,
          minutes: 264,
          goals: 1,
          assists: 0,
          rating: 6.95,
        },
      },
      {
        id: "ucl-2627-galatasaray-aleksei-batrakov",
        name: "Aleksei Batrakov",
        short: "Batrakov",
        country: "Nga",
        position: "MF",
        number: 83,
        fact: "Batrakov có 4 bàn và 2 kiến tạo trong 436 phút thi đấu. Anh cũng tạo ra 9 cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250224345--aleksei-batrakov/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250224345.jpg",
        stats: {
          matches: 6,
          minutes: 436,
          goals: 4,
          assists: 2,
          rating: 7.83,
        },
      },
      {
        id: "ucl-2627-galatasaray-baris-alper-yilmaz",
        name: "Barış Alper Yılmaz",
        short: "Yılmaz",
        country: "Thổ Nhĩ Kỳ",
        position: "FW",
        number: 53,
        fact: "Yılmaz ghi 2 bàn, kiến tạo một lần và tạo 6 cơ hội trong 6 lượt đấu.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250158929--baris-alper-yilmaz/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250158929.jpg",
        stats: {
          matches: 6,
          minutes: 479,
          goals: 2,
          assists: 1,
          rating: 6.97,
        },
      },
    ],
  },
  {
    id: "inter",
    name: "Inter",
    short: "INT",
    color: "#193a8d",
    secondary: "#0b1222",
    rank: 13,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50138--inter/squad/",
    players: [
      {
        id: "ucl-2627-inter-lautaro-martinez",
        name: "Lautaro Martínez",
        short: "Lautaro",
        country: "Argentina",
        position: "FW",
        number: 10,
        fact: "Lautaro ghi hoặc kiến tạo 5 bàn trong 291 phút trên sân. Anh sút trúng đích trung bình 2,2 lần mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250118281--lautaro-martinez/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250118281.jpg",
        stats: {
          matches: 4,
          minutes: 291,
          goals: 3,
          assists: 2,
          rating: 7.8,
        },
      },
      {
        id: "ucl-2627-inter-federico-dimarco",
        name: "Federico Dimarco",
        short: "Dimarco",
        country: "Ý",
        position: "DF",
        number: 32,
        fact: "Từ hành lang trái, Dimarco tạo ra 11 cơ hội, trong đó có 3 cơ hội lớn. Anh trực tiếp góp công vào 3 bàn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250056189--federico-dimarco/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250056189.jpg",
        stats: {
          matches: 5,
          minutes: 365,
          goals: 1,
          assists: 2,
          rating: 7.49,
        },
      },
      {
        id: "ucl-2627-inter-nicolo-barella",
        name: "Nicolò Barella",
        short: "Barella",
        country: "Ý",
        position: "MF",
        number: 23,
        fact: "Barella tạo 16 cơ hội trong 6 trận. Anh có một đường kiến tạo sau 481 phút thi đấu.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250066739--nicolo-barella/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250066739.jpg",
        stats: {
          matches: 6,
          minutes: 481,
          goals: 0,
          assists: 1,
          rating: 7.43,
        },
      },
    ],
  },
  {
    id: "porto",
    name: "FC Porto",
    short: "POR",
    color: "#1845ab",
    secondary: "#ffe3c2",
    rank: 14,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50064--porto/squad/",
    players: [
      {
        id: "ucl-2627-porto-gabriel-veiga",
        name: "Gabriel Veiga",
        short: "Veiga",
        country: "Tây Ban Nha",
        position: "FW",
        number: 10,
        fact: "Veiga trực tiếp góp công vào 3 bàn của Porto. Anh tạo 9 cơ hội trong 445 phút thi đấu.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250153874--gabriel-veiga/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250153874.jpg",
        stats: {
          matches: 6,
          minutes: 445,
          goals: 2,
          assists: 1,
          rating: 7.45,
        },
      },
      {
        id: "ucl-2627-porto-pepe",
        name: "Pepê",
        short: "Pepê",
        country: "Brazil",
        position: "FW",
        number: 11,
        fact: "Pepê có một bàn và một đường kiến tạo. Anh hiện diện trên sân 518 trong 540 phút của Porto.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250159919--pepe/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250159919.jpg",
        stats: {
          matches: 6,
          minutes: 518,
          goals: 1,
          assists: 1,
          rating: 6.96,
        },
      },
      {
        id: "ucl-2627-porto-diogo-costa",
        name: "Diogo Costa",
        short: "Diogo Costa",
        country: "Bồ Đào Nha",
        position: "GK",
        number: 99,
        fact: "Diogo Costa thực hiện 31 pha cứu thua trong 6 trận, trung bình hơn 5 lần mỗi trận.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250076675--diogo-costa/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076675.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.58,
          saves: 31,
          cleanSheets: 1,
        },
      },
    ],
  },
  {
    id: "club-brugge",
    name: "Club Brugge",
    short: "BRU",
    color: "#0886cb",
    secondary: "#141720",
    rank: 15,
    points: 9,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50043--club-brugge/squad/",
    players: [
      {
        id: "ucl-2627-club-brugge-nicolo-tresoldi",
        name: "Nicolò Tresoldi",
        short: "Tresoldi",
        country: "Đức",
        position: "FW",
        number: 7,
        fact: "Tresoldi ghi 6 trong 12 bàn của Club Brugge sau 6 lượt. Anh mất trung bình 86 phút cho mỗi bàn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250181849--nicolo-tresoldi/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250181849.jpg",
        stats: {
          matches: 6,
          minutes: 516,
          goals: 6,
          assists: 0,
          rating: 7.76,
        },
      },
      {
        id: "ucl-2627-club-brugge-carlos-forbs",
        name: "Carlos Forbs",
        short: "Forbs",
        country: "Bồ Đào Nha",
        position: "FW",
        number: 9,
        fact: "Forbs tạo ra 14 cơ hội và có 3 kiến tạo. Anh cũng tự ghi 2 bàn cho Club Brugge.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250138957--carlos-forbs/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250138957.jpg",
        stats: {
          matches: 6,
          minutes: 529,
          goals: 2,
          assists: 3,
          rating: 7.91,
        },
      },
      {
        id: "ucl-2627-club-brugge-hans-vanaken",
        name: "Hans Vanaken",
        short: "Vanaken",
        country: "Bỉ",
        position: "MF",
        number: 20,
        fact: "Vanaken hoàn thành trung bình 64,4 đường chuyền mỗi 90 phút và tạo 11 cơ hội cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250064188--hans-vanaken/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250064188.jpg",
        stats: {
          matches: 6,
          minutes: 527,
          goals: 1,
          assists: 0,
          rating: 7.43,
        },
      },
    ],
  },
  {
    id: "villarreal",
    name: "Villarreal",
    short: "VIL",
    color: "#f3d734",
    secondary: "#122153",
    rank: 16,
    points: 9,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/70691--villarreal/squad/",
    players: [
      {
        id: "ucl-2627-villarreal-georges-mikautadze",
        name: "Georges Mikautadze",
        short: "Mikautadze",
        country: "Georgia",
        position: "FW",
        number: 9,
        fact: "Mikautadze góp công vào 5 bàn sau 282 phút. Trung bình chỉ hơn 56 phút anh lại ghi bàn hoặc kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250155025--georges-mikautadze/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250155025.jpg",
        stats: {
          matches: 6,
          minutes: 282,
          goals: 3,
          assists: 2,
          rating: 7.17,
        },
      },
      {
        id: "ucl-2627-villarreal-ayoze-perez",
        name: "Ayoze Pérez",
        short: "Ayoze",
        country: "Tây Ban Nha",
        position: "FW",
        number: 22,
        fact: "Ayoze tạo 10 cơ hội chỉ trong 238 phút. Một nửa số đó là cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250075625--ayoze-perez/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250075625.jpg",
        stats: {
          matches: 5,
          minutes: 238,
          goals: 2,
          assists: 3,
          rating: 7.56,
        },
      },
      {
        id: "ucl-2627-villarreal-santiago-mourino",
        name: "Santiago Mouriño",
        short: "Mouriño",
        country: "Uruguay",
        position: "DF",
        number: 15,
        fact: "Từ hàng thủ, Mouriño ghi 2 bàn cho Villarreal và có thêm 3 đường chuyền tạo cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250188006--santiago-mourino/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250188006.jpg",
        stats: {
          matches: 6,
          minutes: 452,
          goals: 2,
          assists: 0,
          rating: 6.76,
        },
      },
    ],
  },
  {
    id: "fenerbahce",
    name: "Fenerbahçe",
    short: "FEN",
    color: "#123559",
    secondary: "#ffe13a",
    rank: 17,
    points: 9,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52692--fenerbahce/squad/",
    players: [
      {
        id: "ucl-2627-fenerbahce-archie-brown",
        name: "Archie Brown",
        short: "Brown",
        country: "Anh",
        position: "DF",
        number: 3,
        fact: "Brown thi đấu đủ 540 phút ở vòng phân hạng. Hậu vệ người Anh trực tiếp góp công vào 4 bàn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250135831--archie-brown/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250135831.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 2,
          assists: 2,
          rating: 7.14,
        },
      },
      {
        id: "ucl-2627-fenerbahce-mason-greenwood",
        name: "Mason Greenwood",
        short: "Greenwood",
        country: "Anh",
        position: "FW",
        number: 11,
        fact: "Greenwood tự ghi 3 bàn và có một kiến tạo. Anh còn tạo ra 10 cơ hội ở vòng phân hạng.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250116767--mason-greenwood/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250116767.jpg",
        stats: {
          matches: 6,
          minutes: 495,
          goals: 3,
          assists: 1,
          rating: 7.6,
        },
      },
      {
        id: "ucl-2627-fenerbahce-n-golo-kante",
        name: "N'Golo Kanté",
        short: "Kanté",
        country: "Pháp",
        position: "MF",
        number: 91,
        fact: "Kanté chơi đủ 90 phút trong cả 5 lần ra sân và hoàn thành trung bình 32,6 đường chuyền mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250097248--n-golo-kante/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250097248.jpg",
        stats: {
          matches: 5,
          minutes: 450,
          goals: 0,
          assists: 0,
          rating: 7.36,
        },
      },
    ],
  },
  {
    id: "bayern-munchen",
    name: "Bayern München",
    short: "BAY",
    color: "#ca233e",
    secondary: "#eadb8a",
    rank: 18,
    points: 8,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50037--bayern-munchen/squad/",
    players: [
      {
        id: "ucl-2627-bayern-munchen-harry-kane",
        name: "Harry Kane",
        short: "Kane",
        country: "Anh",
        position: "FW",
        number: 9,
        fact: "Kane góp công vào 7 bàn trong 4 lần ra sân, gồm 4 bàn tự ghi và 3 kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250016833--harry-kane/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250016833.jpg",
        stats: {
          matches: 4,
          minutes: 360,
          goals: 4,
          assists: 3,
          rating: 8.47,
        },
      },
      {
        id: "ucl-2627-bayern-munchen-michael-olise",
        name: "Michael Olise",
        short: "Olise",
        country: "Pháp",
        position: "MF",
        number: 17,
        fact: "Olise có 20 đường chuyền tạo cơ hội chỉ trong 4 trận. Anh còn qua người thành công 5,5 lần mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250171184--michael-olise/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250171184.jpg",
        stats: {
          matches: 4,
          minutes: 343,
          goals: 3,
          assists: 1,
          rating: 8.41,
        },
      },
      {
        id: "ucl-2627-bayern-munchen-joshua-kimmich",
        name: "Joshua Kimmich",
        short: "Kimmich",
        country: "Đức",
        position: "MF",
        number: 6,
        fact: "Kimmich hoàn thành trung bình 93,5 đường chuyền mỗi 90 phút. Anh tạo 14 cơ hội và có 2 kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250070417--joshua-kimmich/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250070417.jpg",
        stats: {
          matches: 5,
          minutes: 440,
          goals: 0,
          assists: 2,
          rating: 7.9,
        },
      },
    ],
  },
  {
    id: "atleti",
    name: "Atlético Madrid",
    short: "ATM",
    color: "#992442",
    secondary: "#173691",
    rank: 19,
    points: 8,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50124--atleti/squad/",
    players: [
      {
        id: "ucl-2627-atleti-julian-alvarez",
        name: "Julián Álvarez",
        short: "Álvarez",
        country: "Argentina",
        position: "FW",
        number: 19,
        fact: "Álvarez góp công vào 3 bàn của Atlético và tạo thêm 8 cơ hội dứt điểm cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250172668--julian-alvarez/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250172668.jpg",
        stats: {
          matches: 6,
          minutes: 461,
          goals: 2,
          assists: 1,
          rating: 7.09,
        },
      },
      {
        id: "ucl-2627-atleti-marcos-llorente",
        name: "Marcos Llorente",
        short: "Llorente",
        country: "Tây Ban Nha",
        position: "MF",
        number: 14,
        fact: "Llorente chơi đủ 540 phút, ghi một bàn và tạo 3 cơ hội cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250079670--marcos-llorente/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250079670.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 7.42,
        },
      },
      {
        id: "ucl-2627-atleti-jan-oblak",
        name: "Jan Oblak",
        short: "Oblak",
        country: "Slovenia",
        position: "GK",
        number: 13,
        fact: "Oblak giữ sạch lưới 2 trận và có 17 pha cứu thua. Anh chỉ phải vào lưới nhặt bóng 6 lần.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250012069--jan-oblak/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250012069.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 6.87,
          saves: 17,
          cleanSheets: 2,
        },
      },
    ],
  },
  {
    id: "man-utd",
    name: "Manchester United",
    short: "MUN",
    color: "#a6242c",
    secondary: "#f4c36b",
    rank: 20,
    points: 8,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/52682--man-utd/squad/",
    players: [
      {
        id: "ucl-2627-man-utd-bruno-fernandes",
        name: "Bruno Fernandes",
        short: "Bruno",
        country: "Bồ Đào Nha",
        position: "MF",
        number: 8,
        fact: "Bruno trực tiếp góp công vào 5 bàn của United. Anh có 15 đường chuyền tạo cơ hội, trong đó có 3 cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250078886--bruno-fernandes/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250078886.jpg",
        stats: {
          matches: 6,
          minutes: 504,
          goals: 4,
          assists: 1,
          rating: 7.86,
        },
      },
      {
        id: "ucl-2627-man-utd-matheus-cunha",
        name: "Matheus Cunha",
        short: "Cunha",
        country: "Brazil",
        position: "FW",
        number: 10,
        fact: "Cunha ghi 3 bàn trong 310 phút. Trung bình mỗi 90 phút anh có 2 cú sút trúng đích.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250110943--matheus-cunha/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250110943.jpg",
        stats: {
          matches: 5,
          minutes: 310,
          goals: 3,
          assists: 0,
          rating: 7.29,
        },
      },
      {
        id: "ucl-2627-man-utd-bryan-mbeumo",
        name: "Bryan Mbeumo",
        short: "Mbeumo",
        country: "Cameroon",
        position: "FW",
        number: 19,
        fact: "Mbeumo có mặt trên sân 517 trong 540 phút của United. Anh tạo 4 cơ hội và có một kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250137260--bryan-mbeumo/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250137260.jpg",
        stats: {
          matches: 6,
          minutes: 517,
          goals: 0,
          assists: 1,
          rating: 6.93,
        },
      },
    ],
  },
  {
    id: "napoli",
    name: "Napoli",
    short: "NAP",
    color: "#2389db",
    secondary: "#ceefff",
    rank: 25,
    points: 7,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/50136--napoli/squad/",
    players: [
      {
        id: "ucl-2627-napoli-scott-mctominay",
        name: "Scott McTominay",
        short: "McTominay",
        country: "Scotland",
        position: "MF",
        number: 8,
        fact: "McTominay ghi 3 bàn từ tuyến giữa sau 5 trận và có thêm 9 đường chuyền tạo cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250088240--scott-mctominay/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250088240.jpg",
        stats: {
          matches: 5,
          minutes: 420,
          goals: 3,
          assists: 0,
          rating: 7.5,
        },
      },
      {
        id: "ucl-2627-napoli-kevin-de-bruyne",
        name: "Kevin De Bruyne",
        short: "De Bruyne",
        country: "Bỉ",
        position: "MF",
        number: 11,
        fact: "De Bruyne tạo 15 cơ hội, trong đó có 3 cơ hội lớn. Anh cũng trực tiếp góp công vào 2 bàn của Napoli.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250008901--kevin-de-bruyne/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250008901.jpg",
        stats: {
          matches: 6,
          minutes: 524,
          goals: 1,
          assists: 1,
          rating: 7.26,
        },
      },
      {
        id: "ucl-2627-napoli-rasmus-hojlund",
        name: "Rasmus Højlund",
        short: "Højlund",
        country: "Đan Mạch",
        position: "FW",
        number: 19,
        fact: "Højlund chơi 509 phút trong 6 trận. Anh ghi 2 bàn và có thêm 3 đường chuyền tạo cơ hội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250130221--rasmus-hojlund/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250130221.jpg",
        stats: {
          matches: 6,
          minutes: 509,
          goals: 2,
          assists: 0,
          rating: 6.91,
        },
      },
    ],
  },
  {
    id: "leipzig",
    name: "RB Leipzig",
    short: "RBL",
    color: "#d01c47",
    secondary: "#121f4c",
    rank: 26,
    points: 7,
    squad:
      "https://www.uefa.com/uefachampionsleague/clubs/2603790--leipzig/squad/",
    players: [
      {
        id: "ucl-2627-leipzig-antonio-nusa",
        name: "Antonio Nusa",
        short: "Nusa",
        country: "Na Uy",
        position: "MF",
        number: 7,
        fact: "Nusa tạo 11 cơ hội, ghi 3 bàn và có trung bình 2,3 pha qua người thành công mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250163400--antonio-nusa/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250163400.jpg",
        stats: {
          matches: 6,
          minutes: 506,
          goals: 3,
          assists: 0,
          rating: 7.67,
        },
      },
      {
        id: "ucl-2627-leipzig-christopher-nkunku",
        name: "Christopher Nkunku",
        short: "Nkunku",
        country: "Pháp",
        position: "MF",
        number: 28,
        fact: "Nkunku có 3 kiến tạo trong 296 phút. Anh cũng tạo ra 3 cơ hội lớn cho đồng đội.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250076654--christopher-nkunku/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076654.jpg",
        stats: {
          matches: 6,
          minutes: 296,
          goals: 0,
          assists: 3,
          rating: 6.75,
        },
      },
      {
        id: "ucl-2627-leipzig-david-raum",
        name: "David Raum",
        short: "Raum",
        country: "Đức",
        position: "DF",
        number: 22,
        fact: "Raum có 18 đường chuyền tạo cơ hội từ hàng thủ, trong đó 5 lần đặt đồng đội vào cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250110361--david-raum/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250110361.jpg",
        stats: {
          matches: 6,
          minutes: 523,
          goals: 1,
          assists: 0,
          rating: 7.21,
        },
      },
    ],
  },
  {
    id: "roma",
    name: "Roma",
    short: "ROM",
    color: "#862637",
    secondary: "#f4a433",
    rank: 29,
    points: 6,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50137--roma/squad/",
    players: [
      {
        id: "ucl-2627-roma-donyell-malen",
        name: "Donyell Malen",
        short: "Malen",
        country: "Hà Lan",
        position: "FW",
        number: 14,
        fact: "Malen góp công vào 7 bàn sau 427 phút. Cứ 61 phút anh lại ghi bàn hoặc kiến tạo.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250081555--donyell-malen/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250081555.jpg",
        stats: {
          matches: 6,
          minutes: 427,
          goals: 5,
          assists: 2,
          rating: 7.7,
        },
      },
      {
        id: "ucl-2627-roma-matias-soule",
        name: "Matías Soulé",
        short: "Soulé",
        country: "Argentina",
        position: "FW",
        number: 18,
        fact: "Soulé có 3 kiến tạo từ 9 đường chuyền tạo cơ hội. Anh cũng tự ghi một bàn cho Roma.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250140929--matias-soule/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250140929.jpg",
        stats: {
          matches: 6,
          minutes: 439,
          goals: 1,
          assists: 3,
          rating: 7.42,
        },
      },
      {
        id: "ucl-2627-roma-mario-hermoso",
        name: "Mario Hermoso",
        short: "Hermoso",
        country: "Tây Ban Nha",
        position: "DF",
        number: 22,
        fact: "Trung vệ Hermoso ghi 2 bàn sau 6 trận. Anh hoàn thành trung bình 57,3 đường chuyền mỗi 90 phút.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250063940--mario-hermoso/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250063940.jpg",
        stats: {
          matches: 6,
          minutes: 504,
          goals: 2,
          assists: 0,
          rating: 7.81,
        },
      },
    ],
  },
  {
    id: "psv",
    name: "PSV Eindhoven",
    short: "PSV",
    color: "#ed263c",
    secondary: "#ffe2bd",
    rank: 31,
    points: 5,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50062--psv/squad/",
    players: [
      {
        id: "ucl-2627-psv-sergino-dest",
        name: "Sergiño Dest",
        short: "Dest",
        country: "Mỹ",
        position: "DF",
        number: 8,
        fact: "Dest chơi trọn 6 trận ở hàng thủ. Anh ghi một bàn và có 6 đường chuyền tạo cơ hội cho PSV.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250112998--sergino-dest/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250112998.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 7.0,
        },
      },
      {
        id: "ucl-2627-psv-guus-til",
        name: "Guus Til",
        short: "Til",
        country: "Hà Lan",
        position: "MF",
        number: 20,
        fact: "Til tạo 6 cơ hội, trong đó có một cơ hội lớn. Anh đá đủ 540 phút ở tuyến giữa PSV.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/250099671--guus-til/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250099671.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 6.78,
        },
      },
      {
        id: "ucl-2627-psv-ivan-perisic",
        name: "Ivan Perišić",
        short: "Perišić",
        country: "Croatia",
        position: "FW",
        number: 5,
        fact: "Perišić có 12 đường chuyền tạo cơ hội qua 6 trận. Ba trong số đó là cơ hội lớn.",
        source:
          "https://www.uefa.com/uefachampionsleague/clubs/players/103310--ivan-perisic/",
        portrait:
          "https://img.uefa.com/imgml/TP/players/1/2027/324x324/103310.jpg",
        stats: {
          matches: 6,
          minutes: 480,
          goals: 1,
          assists: 0,
          rating: 7.05,
        },
      },
    ],
  },
];
