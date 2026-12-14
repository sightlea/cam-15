CREATE TABLE cam_shop_stock (
  starts INTEGER NOT NULL,
  item TEXT NOT NULL,
  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),
  buyer TEXT REFERENCES cam_members(player),
  receipt TEXT UNIQUE,
  sold_at INTEGER,
  duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),
  PRIMARY KEY(starts,item),
  UNIQUE(starts,position),
  CHECK((buyer IS NULL AND receipt IS NULL AND sold_at IS NULL AND duplicate=0)
    OR (buyer IS NOT NULL AND receipt IS NOT NULL AND sold_at>=starts AND sold_at<starts+21600000))
);
--> statement-breakpoint
CREATE INDEX cam_shop_buyer ON cam_shop_stock(buyer,item,duplicate);
