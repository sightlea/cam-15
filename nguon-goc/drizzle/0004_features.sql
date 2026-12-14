ALTER TABLE players ADD COLUMN starting_buns INTEGER NOT NULL DEFAULT 1000;
--> statement-breakpoint
UPDATE players SET starting_buns=500;
--> statement-breakpoint
CREATE TABLE promo_codes(code TEXT PRIMARY KEY, amount INTEGER NOT NULL);
--> statement-breakpoint
INSERT INTO promo_codes VALUES ('HAIDANGDEPTRAI',100),('BANMOI100',100),('CHAMBIMAYMAN',100),('MANCHESTERCITY',100);
--> statement-breakpoint
CREATE TABLE promo_claims(player TEXT NOT NULL, code TEXT NOT NULL, PRIMARY KEY(player,code));
--> statement-breakpoint
DROP VIEW game_wallets;
--> statement-breakpoint
DROP VIEW bun_wallets;
--> statement-breakpoint
CREATE VIEW bun_wallets AS SELECT players.id AS player,
  players.starting_buns*10
  + 10*COALESCE((SELECT SUM(buns) FROM visits WHERE player=players.id AND day<>players.joined),0)
  + 10*COALESCE((SELECT SUM(base+bonus) FROM daily_claims WHERE player=players.id),0)
  + COALESCE((SELECT SUM(amount*(19*COALESCE(hit,0)-10)) FROM bun_predictions WHERE player=players.id),0) AS tenths FROM players;
--> statement-breakpoint
CREATE VIEW game_wallets AS SELECT b.player,b.tenths*10
  + COALESCE((SELECT SUM(amount*(rate-190)) FROM bun_predictions WHERE player=b.player AND hit=1),0)
  + COALESCE((SELECT SUM(amount*(rate*COALESCE(hit,0)-100)) FROM football_pick_results WHERE player=b.player),0)
  + 100*COALESCE((SELECT SUM(c.amount) FROM promo_claims pc JOIN promo_codes c ON c.code=pc.code WHERE pc.player=b.player),0)
  AS hundredths FROM bun_wallets b;
--> statement-breakpoint
CREATE TABLE fixture_finished(id TEXT PRIMARY KEY, finished_at INTEGER NOT NULL);
