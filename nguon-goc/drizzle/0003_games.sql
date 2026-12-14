ALTER TABLE bun_predictions ADD COLUMN rate INTEGER NOT NULL DEFAULT 190;
--> statement-breakpoint
CREATE INDEX pending_dice_slots ON bun_predictions(slot) WHERE hit IS NULL;
--> statement-breakpoint
CREATE TABLE football_fixtures (
  id TEXT PRIMARY KEY,
  league TEXT NOT NULL,
  kickoff INTEGER NOT NULL,
  home TEXT NOT NULL,
  away TEXT NOT NULL,
  home_logo TEXT,
  away_logo TEXT,
  status TEXT NOT NULL CHECK(status IN ('scheduled','live','final','postponed','cancelled')),
  outcome TEXT CHECK(outcome IN ('home','draw','away')),
  home_score INTEGER,
  away_score INTEGER,
  home_rate INTEGER NOT NULL,
  draw_rate INTEGER NOT NULL,
  away_rate INTEGER NOT NULL
);
--> statement-breakpoint
CREATE INDEX football_kickoff ON football_fixtures(league,kickoff);
--> statement-breakpoint
CREATE TABLE football_picks (
  player TEXT NOT NULL,
  fixture TEXT NOT NULL REFERENCES football_fixtures(id),
  choice TEXT NOT NULL CHECK(choice IN ('home','draw','away')),
  amount INTEGER NOT NULL CHECK(amount>0),
  rate INTEGER NOT NULL,
  placed INTEGER NOT NULL,
  PRIMARY KEY(player,fixture)
);
--> statement-breakpoint
CREATE INDEX football_pick_fixture ON football_picks(fixture);
--> statement-breakpoint
CREATE TABLE football_sync (
  league TEXT PRIMARY KEY,
  attempt INTEGER NOT NULL,
  refreshed INTEGER NOT NULL DEFAULT 0,
  error TEXT
);
--> statement-breakpoint
CREATE VIEW football_pick_results AS
SELECT p.*, CASE WHEN f.status<>'final' THEN NULL
    WHEN p.choice=f.outcome THEN 1
    ELSE 0 END AS hit
FROM football_picks p JOIN football_fixtures f ON f.id=p.fixture;
--> statement-breakpoint
CREATE VIEW game_wallets AS
SELECT b.player, b.tenths*10
  + COALESCE((SELECT SUM(amount*(rate-190)) FROM bun_predictions WHERE player=b.player AND hit=1),0)
  + COALESCE((SELECT SUM(amount*(rate*COALESCE(hit,0)-100)) FROM football_pick_results WHERE player=b.player),0)
  AS hundredths
FROM bun_wallets b;
--> statement-breakpoint
CREATE VIEW game_winnings AS
SELECT player, SUM(won) AS total
FROM (
  SELECT player, amount*(rate-100) AS won FROM bun_predictions WHERE hit=1
  UNION ALL
  SELECT player, amount*(rate-100) AS won FROM football_pick_results WHERE hit=1
)
GROUP BY player;
