-- Archive the former ticket-bearing packs in place. A new receipt has no ticket field.
CREATE TABLE cam_album_packs (
 player TEXT NOT NULL REFERENCES cam_members(player),
 code TEXT NOT NULL,
 series TEXT NOT NULL,
 received INTEGER NOT NULL,
 opened INTEGER,
 receipt TEXT UNIQUE,
 card TEXT,
 buns INTEGER,
 duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),
 PRIMARY KEY(player,code),
 CHECK((opened IS NULL AND receipt IS NULL AND card IS NULL AND buns IS NULL)
    OR (opened IS NOT NULL AND receipt IS NOT NULL AND card IS NOT NULL AND buns IS NOT NULL AND buns BETWEEN 100 AND 200))
);
--> statement-breakpoint
CREATE TABLE cam_ticket_exchange (
 player TEXT PRIMARY KEY REFERENCES cam_members(player),
 from_packs INTEGER NOT NULL CHECK(from_packs>=0),
 from_codes INTEGER NOT NULL CHECK(from_codes>=0),
 credit INTEGER NOT NULL CHECK(credit=100*(from_packs+from_codes)),
 stamp INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE cam_picks ADD COLUMN pack_series TEXT;
--> statement-breakpoint
CREATE INDEX cam_match_awards ON cam_picks(fixture,choice,player) WHERE pack_series IS NOT NULL;
--> statement-breakpoint
ALTER TABLE cam_shop_stock ADD COLUMN leader TEXT REFERENCES cam_members(player);
--> statement-breakpoint
ALTER TABLE cam_shop_stock ADD COLUMN price INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE cam_shop_stock ADD COLUMN bid_at INTEGER;
--> statement-breakpoint
ALTER TABLE cam_shop_stock ADD COLUMN closes INTEGER;
--> statement-breakpoint
ALTER TABLE cam_shop_stock ADD COLUMN bid_token TEXT;
--> statement-breakpoint
CREATE INDEX cam_shop_end ON cam_shop_stock(closes) WHERE buyer IS NULL AND leader IS NOT NULL;
--> statement-breakpoint
CREATE INDEX cam_shop_holds ON cam_shop_stock(leader) WHERE buyer IS NULL;
--> statement-breakpoint
CREATE TABLE cam_card_bids (
 starts INTEGER NOT NULL,
 item TEXT NOT NULL,
 price INTEGER NOT NULL CHECK(price>=1500 AND price%50=0),
 player TEXT NOT NULL REFERENCES cam_members(player),
 placed INTEGER NOT NULL,
 PRIMARY KEY(starts,item,price),
 FOREIGN KEY(starts,item) REFERENCES cam_shop_stock(starts,item)
);
--> statement-breakpoint
CREATE INDEX cam_card_bids_player ON cam_card_bids(player,starts DESC,item);
--> statement-breakpoint
CREATE VIEW cam_spendable AS
 SELECT player, hundredths-held AS hundredths, held FROM (
   SELECT b.player,b.hundredths,100*COALESCE((SELECT SUM(s.price) FROM cam_shop_stock s WHERE s.leader=b.player AND s.buyer IS NULL),0) AS held
   FROM cam_balances b
 );
