CREATE TABLE room_timing (
  id INTEGER PRIMARY KEY CHECK(id=1),
  first_minute INTEGER NOT NULL,
  first_minute_slot INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE bun_predictions (
  player TEXT NOT NULL,
  slot INTEGER NOT NULL,
  guess TEXT NOT NULL,
  amount INTEGER NOT NULL CHECK(amount>0),
  hit INTEGER CHECK(hit IN (0,1)),
  PRIMARY KEY(player,slot)
);
--> statement-breakpoint
CREATE INDEX unsettled_bun_predictions ON bun_predictions(player,slot) WHERE hit IS NULL;
--> statement-breakpoint
CREATE TABLE room_names (
  player TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  name_key TEXT NOT NULL UNIQUE
);
--> statement-breakpoint
CREATE VIEW bun_wallets AS
SELECT players.id AS player,
  5000
  + 10 * COALESCE((SELECT SUM(buns) FROM visits WHERE player=players.id AND day<>players.joined),0)
  + 10 * COALESCE((SELECT SUM(base+bonus) FROM daily_claims WHERE player=players.id),0)
  + COALESCE((SELECT SUM(amount*(19*COALESCE(hit,0)-10)) FROM bun_predictions WHERE player=players.id),0)
  AS tenths
FROM players;
