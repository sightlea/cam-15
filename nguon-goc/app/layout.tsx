import type { Metadata } from "next";
import "./globals.css";
import "./albums.css";
import "./portrait.css";
import "./packs.css";
import "./binder.css";
import "./field.css";
import "./premier.css";
import "./nba.css";
import "./card-shop.css";
import "./stand.css";
import "./fan.css";
export const metadata: Metadata = {
  title: "Cảm. | Album thẻ thể thao",
  description:
    "Sưu tầm thẻ cầu thủ, khám phá câu chuyện của từng CLB và xây dựng đội hình yêu thích.",
  icons: { icon: "/favicon.svg" },
  openGraph: {
    title: "Cảm. | Album thẻ thể thao",
    description:
      "Khám phá 525 thẻ NBA 2026/27 của 30 đội, xếp đội hình bóng rổ 5 người và sưu tầm thẻ Premier League, Champions League.",
    images: ["/fan/room.webp"],
  },
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="vi">
      <body>{children}</body>
    </html>
  );
}
