CREATE TABLE cam_chests (
 player TEXT NOT NULL REFERENCES cam_members(player),code TEXT NOT NULL,box INTEGER NOT NULL CHECK(box BETWEEN 0 AND 7),
 item TEXT NOT NULL,received INTEGER NOT NULL,opened INTEGER,receipt TEXT UNIQUE,
 duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),
 PRIMARY KEY(player,code), CHECK((opened IS NULL)=(receipt IS NULL))
);
--> statement-breakpoint
CREATE INDEX cam_chests_items ON cam_chests(player,item,duplicate);
--> statement-breakpoint
CREATE TABLE cam_studios (
 player TEXT NOT NULL REFERENCES cam_members(player), slot TEXT NOT NULL, layout TEXT NOT NULL CHECK(json_valid(layout)), revision INTEGER NOT NULL DEFAULT 1, last_write TEXT NOT NULL, PRIMARY KEY(player,slot)
);
--> statement-breakpoint
CREATE TABLE cam_decor_stock (
 starts INTEGER NOT NULL, item TEXT NOT NULL,position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),buyer TEXT REFERENCES cam_members(player),
 receipt TEXT UNIQUE, sold_at INTEGER, duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),
 leader TEXT REFERENCES cam_members(player),price INTEGER NOT NULL DEFAULT 0,bid_at INTEGER,closes INTEGER,bid_token TEXT,
 PRIMARY KEY(starts,item), UNIQUE(starts,position),
 CHECK((buyer IS NULL AND receipt IS NULL AND sold_at IS NULL AND duplicate=0)
    OR (buyer IS NOT NULL AND receipt IS NOT NULL AND sold_at>=starts AND sold_at<starts+21600000))
);
--> statement-breakpoint
CREATE INDEX cam_decor_due ON cam_decor_stock(closes) WHERE buyer IS NULL AND leader IS NOT NULL;
--> statement-breakpoint
CREATE INDEX cam_decor_held ON cam_decor_stock(leader) WHERE buyer IS NULL;
--> statement-breakpoint
CREATE INDEX cam_decor_buyer ON cam_decor_stock(buyer,item,duplicate);
--> statement-breakpoint
CREATE TABLE cam_decor_bids (
 starts INTEGER NOT NULL,item TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=1500 AND price%50=0),
 player TEXT NOT NULL REFERENCES cam_members(player),placed INTEGER NOT NULL,
 PRIMARY KEY(starts,item,price), FOREIGN KEY(starts,item) REFERENCES cam_decor_stock(starts,item)
);
--> statement-breakpoint
CREATE INDEX cam_decor_bidder ON cam_decor_bids(player,starts DESC,item);
--> statement-breakpoint
CREATE VIEW cam_funds AS
 SELECT player,hundredths-decor AS hundredths,held+decor AS held FROM (
 SELECT b.player,b.hundredths,b.held,100*COALESCE((SELECT SUM(s.price) FROM cam_decor_stock s WHERE s.leader=b.player AND s.buyer IS NULL),0) AS decor FROM cam_spendable b
 );
