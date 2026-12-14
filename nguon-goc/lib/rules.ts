export const milestones = [7, 14, 21, 28] as const;
export const milestoneBonus = (n: number) =>
  [7, 14, 21, 28].includes(n) ? (n / 7) * 500 : 0;
export const baseReward = (day: string) =>
  new Date(day + "T00:00:00Z").getUTCDay() === 0 ? 500 : 100;
export const vietnamDay = (now = Date.now()) =>
  new Date(now + 7 * 3600000).toISOString().slice(0, 10);
export const formatNum = (n: number) =>
  n.toLocaleString("vi-VN", { maximumFractionDigits: 2 });
export const dayStart = (day: string) => Date.parse(day + "T00:00:00+07:00");
export function weekDay(day: string) {
  const start = dayStart(day);
  return vietnamDay(
    start - ((new Date(day + "T12:00:00Z").getUTCDay() + 6) % 7) * 86400000,
  );
}
