import { collections, type CollectionKey } from "./catalog";

// Each goal uses the season and serial count, even after the season ends.
export function albumRewards(series: CollectionKey) {
  const size = collections[series].cards.length;
  const goals = Array.from({ length: Math.floor((size - 1) / 10) }, (_, i) => ({
    target: (i + 1) * 10,
    buns: (i + 1) * 100,
  }));
  goals.push({
    target: size,
    buns:
      series === "nba-2627"
        ? Math.ceil(size / 10) * 100
        : series === "epl-2627" || series === "laliga-2627"
          ? 3000
          : series === "ucl-2627"
            ? 1000
            : 500,
  });
  return goals.map((g) => ({ ...g, key: "album/" + series + "/" + g.target }));
}
