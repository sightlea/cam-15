import type { SavedSquad } from "./account";

export const badges = {
  rookie: ["🌱", "Tân binh", "Có sẵn khi tham gia"],
  collector: ["🎴", "Nhà sưu tầm", "Sở hữu 30 thẻ khác nhau"],
  elite: ["💎", "Đại gia thẻ", "Sở hữu 100 thẻ khác nhau"],
  king: ["👑", "Ông vua sưu tầm", "Sở hữu 300 thẻ khác nhau"],
  basketball: ["🏀", "NBA Fan", "Sở hữu 20 thẻ NBA khác nhau"],
  champions: ["🏆", "Champions", "Sưu tầm trọn một mùa thẻ"],
  loyal: ["🔥", "Fan cứng", "Điểm danh đủ 30 ngày"],
  founder: ["⭐", "Nhà sáng lập", "Chủ sở hữu Cảm."],
} as const;
export type Badge = keyof typeof badges;
export const badgeKeys = Object.keys(badges) as Badge[];
export const emojis = ["❤️", "😂", "🔥", "😭", "🐐"];
export const reportReasons = [
  "Spam hoặc quảng cáo",
  "Quấy rối, xúc phạm",
  "Lộ thông tin cá nhân",
  "Nội dung không phù hợp",
];
export type ChatPerson = {
  id: string;
  name: string;
  visible: boolean;
  avatar: string | null;
  equipped: { frame: string };
  title: Badge;
  level: number;
  admin: boolean;
};
export type ChatMessage = {
  id: number;
  sent: number;
  author: ChatPerson;
  body: string;
  card: string | null;
  squad: SavedSquad | null;
  parent: { id: number; name: string; body: string } | null;
  reactions: { emoji: string; total: number; mine: boolean }[];
  pinned: boolean;
};
export type StandFeed = {
  messages: ChatMessage[];
  pinned: ChatMessage | null;
  unread: number;
  older: boolean;
  admin: boolean;
  muted: boolean;
  latest: number;
};
export type StandPreferences = {
  title: Badge;
  unlocked: Badge[];
  photo: boolean;
  admin: boolean;
  blocked: { id: string; name: string }[];
};
export type StandModeration = {
  reports: {
    id: number;
    name: string;
    reason: string;
    text: string;
    stamp: number;
    author: string;
  }[];
  muted: { id: string; name: string; until: number }[];
};
export const clipChat = (v: string, len = 72) =>
  Array.from(v).length > len ? Array.from(v).slice(0, len).join("") + "…" : v;
export const chatText = (m: Pick<ChatMessage, "body" | "card" | "squad">) =>
  m.body ||
  (m.card
    ? "Đã chia sẻ thẻ cầu thủ"
    : m.squad
      ? "Đội hình · " + m.squad.title
      : "");
