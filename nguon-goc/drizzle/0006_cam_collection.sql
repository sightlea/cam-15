CREATE TABLE cam_members (
 player TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, joined TEXT NOT NULL,
 nickname TEXT, nickname_key TEXT UNIQUE, favorite TEXT NOT NULL DEFAULT '',
 opening_hundredths INTEGER NOT NULL, legacy INTEGER NOT NULL DEFAULT 0,
 visible INTEGER NOT NULL DEFAULT 0, pins TEXT NOT NULL DEFAULT '[]', starter INTEGER NOT NULL DEFAULT 0);
--> statement-breakpoint
CREATE TABLE cam_release (id TEXT PRIMARY KEY, opened INTEGER NOT NULL, existing_accounts INTEGER NOT NULL, matching_balances INTEGER NOT NULL, CHECK(existing_accounts=matching_balances));
--> statement-breakpoint
CREATE TABLE cam_entries (player TEXT NOT NULL, entry TEXT NOT NULL, day TEXT NOT NULL, stamp INTEGER NOT NULL, delta INTEGER NOT NULL, xp INTEGER NOT NULL, PRIMARY KEY(player,entry));
--> statement-breakpoint
CREATE INDEX cam_entry_days ON cam_entries(day,player);
--> statement-breakpoint
CREATE VIEW cam_balances AS SELECT m.player,m.opening_hundredths+COALESCE((SELECT SUM(e.delta) FROM cam_entries e WHERE e.player=m.player),0) AS hundredths FROM cam_members m;
--> statement-breakpoint
CREATE TABLE cam_attendance (player TEXT NOT NULL, day TEXT NOT NULL, ordinal INTEGER NOT NULL, base INTEGER NOT NULL, bonus INTEGER NOT NULL, PRIMARY KEY(player,day));
--> statement-breakpoint
CREATE TABLE cam_activity (player TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,day,kind,ref));
--> statement-breakpoint
CREATE TABLE cam_items (player TEXT NOT NULL, item TEXT NOT NULL, kind TEXT NOT NULL, club TEXT, source TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,item));
--> statement-breakpoint
CREATE INDEX cam_item_date ON cam_items(stamp,player);
--> statement-breakpoint
CREATE TABLE cam_equipped (player TEXT NOT NULL, slot TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY(player,slot));
--> statement-breakpoint
CREATE TABLE cam_quizzes (player TEXT NOT NULL, question TEXT NOT NULL, club TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,question));
--> statement-breakpoint
CREATE TABLE cam_tickets (player TEXT NOT NULL, day TEXT NOT NULL, issued INTEGER NOT NULL CHECK(issued BETWEEN 0 AND 5), PRIMARY KEY(player,day));
--> statement-breakpoint
CREATE TABLE cam_matches (id TEXT PRIMARY KEY, league TEXT NOT NULL, kickoff INTEGER NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL, status TEXT NOT NULL, outcome TEXT, home_score INTEGER, away_score INTEGER);
--> statement-breakpoint
CREATE INDEX cam_match_times ON cam_matches(league,kickoff);
--> statement-breakpoint
CREATE TABLE cam_feed (league TEXT PRIMARY KEY, attempt INTEGER NOT NULL, refreshed INTEGER NOT NULL DEFAULT 0, error TEXT);
--> statement-breakpoint
CREATE TABLE cam_picks (player TEXT NOT NULL, fixture TEXT NOT NULL REFERENCES cam_matches(id), choice TEXT NOT NULL CHECK(choice IN ('home','away','draw')), day TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,fixture));
--> statement-breakpoint
CREATE INDEX cam_pick_days ON cam_picks(player,day);
--> statement-breakpoint
CREATE TABLE cam_redemptions (player TEXT NOT NULL, code TEXT NOT NULL, stamp INTEGER NOT NULL, day TEXT NOT NULL, tickets INTEGER NOT NULL, nonce TEXT NOT NULL UNIQUE, PRIMARY KEY(player,code));
--> statement-breakpoint
CREATE INDEX cam_code_uses ON cam_redemptions(code);
--> statement-breakpoint
CREATE TABLE cam_squads (player TEXT NOT NULL, slot INTEGER NOT NULL, title TEXT NOT NULL, formation TEXT NOT NULL, cards TEXT NOT NULL, captain TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(player,slot));
--> statement-breakpoint
CREATE TABLE cam_social (player TEXT NOT NULL, target TEXT NOT NULL, kind TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,target,kind));
--> statement-breakpoint
CREATE INDEX cam_social_target ON cam_social(target,kind);
