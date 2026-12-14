CREATE TABLE cam_chat_profiles (
 player TEXT PRIMARY KEY REFERENCES cam_members(player),
 title TEXT NOT NULL DEFAULT '',
 show_photo INTEGER NOT NULL DEFAULT 0 CHECK(show_photo IN (0,1)),
 muted_until INTEGER NOT NULL DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE cam_chat_messages (
 id INTEGER PRIMARY KEY AUTOINCREMENT,
 player TEXT NOT NULL REFERENCES cam_members(player),
 sent INTEGER NOT NULL,
 receipt TEXT NOT NULL,
 body TEXT NOT NULL CHECK(length(body)<=250),
 reply INTEGER REFERENCES cam_chat_messages(id),
 card TEXT,
 squad TEXT,
 removed INTEGER NOT NULL DEFAULT 0,
 pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),
 UNIQUE(player,receipt),
 CHECK(card IS NULL OR squad IS NULL),
 CHECK(length(body)>0 OR card IS NOT NULL OR squad IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX cam_chat_rate ON cam_chat_messages(player,sent);
--> statement-breakpoint
CREATE INDEX cam_chat_feed ON cam_chat_messages(removed,id);
--> statement-breakpoint
CREATE UNIQUE INDEX cam_chat_pin ON cam_chat_messages(pinned) WHERE pinned=1;
--> statement-breakpoint
CREATE TABLE cam_chat_reactions (
 message INTEGER NOT NULL REFERENCES cam_chat_messages(id),
 player TEXT NOT NULL REFERENCES cam_members(player),
 emoji TEXT NOT NULL,
 PRIMARY KEY(message,player)
);
--> statement-breakpoint
CREATE TABLE cam_chat_blocks (
 player TEXT NOT NULL REFERENCES cam_members(player),
 target TEXT NOT NULL REFERENCES cam_members(player),
 PRIMARY KEY(player,target), CHECK(player<>target)
);
--> statement-breakpoint
CREATE TABLE cam_chat_reports (
 message INTEGER NOT NULL REFERENCES cam_chat_messages(id),
 player TEXT NOT NULL REFERENCES cam_members(player),
 reason TEXT NOT NULL,
 stamp INTEGER NOT NULL,
 resolved INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(message,player)
);
--> statement-breakpoint
CREATE INDEX cam_chat_review ON cam_chat_reports(resolved,stamp);
