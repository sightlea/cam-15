import { cards, type Card } from "./catalog";

export const baseDays = 3;
export const heroDays = 6;
export const unlockDays = (card: Card) =>
  card.edition === "Base" ? baseDays : heroDays;
export const requiredBase = (card: Card) =>
  card.edition === "Base"
    ? []
    : cards
        .filter(
          (c) =>
            c.collection === card.collection &&
            c.club === card.club &&
            c.edition === "Base",
        )
        .map((c) => c.id);
