export type GearSlot = "shirt" | "scarf" | "frame" | "room" | "wall" | "head";
export type Good = {
  id: string;
  name: string;
  slot: GearSlot;
  price: number;
  tone: string;
  shape: string;
};
export const slotNames: Record<GearSlot, string> = {
  shirt: "Áo",
  scarf: "Phụ kiện",
  frame: "Khung hồ sơ",
  room: "Phòng",
  wall: "Trang trí",
  head: "Mũ",
};
export const goods: Good[] = [
  {
    id: "shirt-basic",
    name: "Áo khán đài",
    slot: "shirt",
    price: 0,
    tone: "#253953",
    shape: "shirt",
  },
  {
    id: "shirt-away",
    name: "Áo sân khách",
    slot: "shirt",
    price: 500,
    tone: "#f2dfb4",
    shape: "shirt",
  },
  {
    id: "shirt-coral",
    name: "Áo số 12",
    slot: "shirt",
    price: 1200,
    tone: "#e35336",
    shape: "shirt",
  },
  {
    id: "scarf-red",
    name: "Khăn cổ động đỏ",
    slot: "scarf",
    price: 800,
    tone: "#b9283e",
    shape: "scarf",
  },
  {
    id: "scarf-blue",
    name: "Khăn khán đài xanh",
    slot: "scarf",
    price: 800,
    tone: "#258ed0",
    shape: "scarf",
  },
  {
    id: "cap-navy",
    name: "Mũ sân cỏ",
    slot: "head",
    price: 600,
    tone: "#445b80",
    shape: "cap",
  },
  {
    id: "frame-launch",
    name: "Khung Khai mạc",
    slot: "frame",
    price: 1500,
    tone: "#ff653c",
    shape: "frame",
  },
  {
    id: "frame-foil",
    name: "Khung ép bạc",
    slot: "frame",
    price: 2500,
    tone: "#7f91aa",
    shape: "frame",
  },
  {
    id: "room-night",
    name: "Phòng Đêm cúp",
    slot: "room",
    price: 3500,
    tone: "#283963",
    shape: "room",
  },
  {
    id: "wall-pennant",
    name: "Cờ tam giác",
    slot: "wall",
    price: 700,
    tone: "#c0563f",
    shape: "flag",
  },
  {
    id: "wall-poster",
    name: "Poster ngày đấu",
    slot: "wall",
    price: 1000,
    tone: "#39937c",
    shape: "poster",
  },
];
export const formations: Record<string, number[]> = {
  "4-3-3": [1, 4, 3, 3],
  "4-2-3-1": [1, 4, 2, 3, 1],
  "4-4-2": [1, 4, 4, 2],
  "3-5-2": [1, 3, 5, 2],
  "3-4-3": [1, 3, 4, 3],
  "4-1-2-1-2": [1, 4, 1, 2, 1, 2],
};
export const dailyTasks = [
  { id: "login", label: "Ghé Cảm. hôm nay", buns: 100, xp: 10 },
  { id: "match", label: "Tham gia một trận Cảm", buns: 100, xp: 20 },
  { id: "quiz", label: "Trả lời đúng một câu hỏi thể thao", buns: 100, xp: 20 },
  { id: "discover", label: "Đọc hồ sơ một cầu thủ", buns: 100, xp: 10 },
  { id: "all", label: "Hoàn thành cả bốn nhiệm vụ", buns: 200, xp: 50 },
];
export const weeklyTasks = [
  { id: "visits", label: "Ghé Cảm. trong 5 ngày", goal: 5, buns: 500, xp: 50 },
  {
    id: "tasks",
    label: "Nhận thưởng 20 nhiệm vụ ngày",
    goal: 20,
    buns: 1000,
    xp: 100,
  },
  {
    id: "quizzes",
    label: "Hoàn thành 5 lượt đố vui",
    goal: 5,
    buns: 500,
    xp: 50,
  },
  { id: "clubs", label: "Khám phá thẻ của 3 CLB", goal: 3, buns: 500, xp: 50 },
  {
    id: "journey",
    label: "Hoàn thành một chặng hành trình CLB",
    goal: 1,
    buns: 500,
    xp: 50,
  },
];
export const fanTitle = (xp: number) => {
  const lv = Math.min(100, 1 + Math.floor(xp / 100));
  return {
    level: lv,
    name: [
      "Tân binh",
      "Cổ động viên",
      "Fan nhiệt thành",
      "Fan cứng",
      "Nhà sưu tập",
      "Chuyên gia thể thao",
      "Bậc thầy sưu tập",
      "Đại sứ thể thao",
      "Huyền thoại khán đài",
      "Biểu tượng",
      "The Ultimate Fan",
    ][Math.floor(lv / 10)],
  };
};
