CREATE TABLE cam_avatars (
 player TEXT PRIMARY KEY REFERENCES cam_members(player),
 version TEXT NOT NULL,
 photo BLOB NOT NULL CHECK(length(photo) <= 150000)
);
--> statement-breakpoint
CREATE TABLE cam_packs (
 player TEXT NOT NULL REFERENCES cam_members(player),
 code TEXT NOT NULL, series TEXT NOT NULL, received INTEGER NOT NULL,
 opened INTEGER, receipt TEXT UNIQUE, card TEXT,
 buns INTEGER, tickets INTEGER, duplicate INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(player,code),
 CHECK((opened IS NULL AND card IS NULL AND receipt IS NULL AND buns IS NULL AND tickets IS NULL)
    OR (opened IS NOT NULL AND receipt IS NOT NULL AND card IS NOT NULL AND buns IS NOT NULL AND buns BETWEEN 100 AND 200 AND tickets IS NOT NULL AND tickets BETWEEN 1 AND 2))
);
