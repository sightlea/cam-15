export const shopSeries = [
  "epl-2627",
  "ucl-2627",
  "nba-2627",
  "laliga-2627",
] as const;
export const shopPrice = 1500;
export const bidStep = 50;
export const holdWindow = 3 * 60_000;
export const lockWindow = 30 * 60_000;
export const shopLaunch = Date.parse("2026-12-13T00:00:00+07:00");
export const shopSpan = 6 * 3600_000;
export function shopStart(now: number) {
  return (
    shopLaunch +
    Math.max(0, Math.floor((now - shopLaunch) / shopSpan)) * shopSpan
  );
}
export type ShopLot = {
  item: string;
  sold: boolean;
  mine: boolean;
  leading: boolean;
  price: number;
  next: number;
  last: number;
  closes: number;
};
export type ShopWindow = {
  now: number;
  starts: number;
  ends: number;
  stock: ShopLot[];
  balance: number | null;
  held: number;
  history: {
    starts: number;
    item: string;
    price: number;
    won: boolean;
    closed: boolean;
    leading: boolean;
  }[];
};
