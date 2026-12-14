CREATE TABLE players (id TEXT PRIMARY KEY, joined TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE visits (player TEXT NOT NULL, day TEXT NOT NULL, streak INTEGER NOT NULL, buns INTEGER NOT NULL, PRIMARY KEY(player, day));
--> statement-breakpoint
CREATE TABLE rounds (id TEXT PRIMARY KEY, player TEXT NOT NULL, guess TEXT NOT NULL, dice TEXT, correct INTEGER);
--> statement-breakpoint
CREATE UNIQUE INDEX pending_round ON rounds(player) WHERE dice IS NULL;
--> statement-breakpoint
CREATE INDEX player_results ON rounds(player, correct);
