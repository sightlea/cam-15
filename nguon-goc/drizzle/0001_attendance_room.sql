CREATE TABLE daily_claims (player TEXT NOT NULL, day TEXT NOT NULL, ordinal INTEGER NOT NULL, base INTEGER NOT NULL, bonus INTEGER NOT NULL, PRIMARY KEY(player, day));
--> statement-breakpoint
CREATE TABLE dice_room (id INTEGER PRIMARY KEY CHECK(id=1), first_slot INTEGER NOT NULL, secret TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE predictions (player TEXT NOT NULL, slot INTEGER NOT NULL, guess TEXT NOT NULL, hit INTEGER, PRIMARY KEY(player, slot));
--> statement-breakpoint
CREATE TABLE room_messages (id INTEGER PRIMARY KEY AUTOINCREMENT, player TEXT NOT NULL, sent INTEGER NOT NULL, message TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX message_rate ON room_messages(player, sent);
