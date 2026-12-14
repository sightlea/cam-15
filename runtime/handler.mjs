var __defProp = Object.defineProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};

// server/store.mjs
import { get, put, BlobPreconditionFailedError } from "@vercel/blob";
function blobStore(prefix, sdk = { get, put }) {
  return {
    async getWithMetadata(key) {
      const r = await sdk.get(prefix + key, {
        access: "private",
        useCache: false
      });
      if (!r) return null;
      if (r.statusCode !== 200 || !r.blob.etag)
        throw Error("Unable to read revision");
      return {
        data: await new Response(r.stream).arrayBuffer(),
        etag: r.blob.etag
      };
    },
    async set(key, bytes, rule) {
      if (!rule.onlyIfNew && !rule.onlyIfMatch)
        throw Error("Revision required");
      const path = prefix + key;
      try {
        const r = await sdk.put(path, Buffer.from(bytes), {
          access: "private",
          contentType: "application/octet-stream",
          addRandomSuffix: false,
          allowOverwrite: !rule.onlyIfNew,
          ...rule.onlyIfMatch ? { ifMatch: rule.onlyIfMatch } : {}
        });
        return { modified: true, etag: r.etag };
      } catch (e) {
        if (e instanceof BlobPreconditionFailedError)
          return { modified: false };
        if (rule.onlyIfNew) {
          const winner = await sdk.get(path, {
            access: "private",
            useCache: false
          });
          if (winner?.statusCode === 200) {
            await winner.stream.cancel();
            return { modified: false };
          }
        }
        throw e;
      }
    }
  };
}

// server/auth.mjs
import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual
} from "node:crypto";
import { promisify } from "node:util";
var derive = promisify(scrypt);
var hash = (s) => createHash("sha256").update(s).digest("hex");
var token = () => randomBytes(32).toString("hex");
var ttl = 30 * 24 * 60 * 60;
var cookieName = "__Host-cam";
var fromCookie = (req) => req.headers.get("cookie")?.match(/(?:^|;\s*)__Host-cam=([a-f0-9]{64})(?:;|$)/)?.[1];
function sessionUser(db, req) {
  const t = fromCookie(req);
  if (!t) return null;
  return db.prepare("SELECT member FROM web_sessions WHERE digest=? AND expires>?").get(hash(t), Date.now())?.member || null;
}
var counts = /* @__PURE__ */ new Map();
function tooMany(key) {
  const now = Date.now();
  if (counts.size > 4096) counts.delete(counts.keys().next().value);
  const bucket = counts.get(key);
  if (!bucket || now > bucket.end) {
    counts.set(key, { end: now + 6e4, n: 1 });
    return false;
  }
  return ++bucket.n > 16;
}
async function auth(db, req, body, reply4) {
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return reply4({}, 400);
  }
  const { action, username, password, recovery } = payload || {};
  const old = fromCookie(req);
  function issue(t2 = "", backup2) {
    if (old)
      db.prepare("DELETE FROM web_sessions WHERE digest=?").run(hash(old));
    db.prepare("DELETE FROM web_sessions WHERE expires<=?").run(Date.now());
    const response = reply4({ ok: true, backup: backup2 });
    response.headers.set(
      "Set-Cookie",
      cookieName + "=" + t2 + "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" + (t2 ? ttl : 0)
    );
    return response;
  }
  if (action === "leave") return issue();
  if (!["signup", "login", "recover"].includes(action)) return reply4({}, 400);
  if (typeof username !== "string" || !/^[A-Za-z0-9_.-]{3,32}$/.test(username.trim()) || typeof password !== "string" || password.length < 10 || password.length > 128)
    return reply4(
      {
        message: "T\xEAn \u0111\u0103ng nh\u1EADp c\u1EA7n 3\u201332 k\xFD t\u1EF1 g\u1ED3m ch\u1EEF kh\xF4ng d\u1EA5u, s\u1ED1, d\u1EA5u ch\u1EA5m, g\u1EA1ch ngang ho\u1EB7c g\u1EA1ch d\u01B0\u1EDBi. M\u1EADt kh\u1EA9u c\u1EA7n 10\u2013128 k\xFD t\u1EF1."
      },
      400
    );
  const login = hash(username.trim().toLowerCase());
  if (tooMany(login)) return reply4({ message: "Th\u1EED l\u1EA1i sau m\u1ED9t ph\xFAt." }, 429);
  const account = db.prepare("SELECT * FROM web_accounts WHERE login=?").get(login);
  const salt = action === "login" && account ? account.salt : token();
  const digest = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024
  });
  const id = account?.id || randomUUID();
  const bad = () => reply4(
    { message: "T\xEAn \u0111\u0103ng nh\u1EADp, m\u1EADt kh\u1EA9u ho\u1EB7c m\xE3 kh\xF4i ph\u1EE5c ch\u01B0a \u0111\xFAng." },
    401
  );
  let backup;
  if (action === "login") {
    if (!account || !timingSafeEqual(account.secret, digest)) return bad();
  } else {
    backup = randomBytes(16).toString("hex");
    if (action === "signup") {
      if (account)
        return reply4(
          { message: "T\xEAn \u0111\u0103ng nh\u1EADp \u0111\xE3 c\xF3 ng\u01B0\u1EDDi d\xF9ng. H\xE3y ch\u1ECDn t\xEAn kh\xE1c." },
          409
        );
      db.prepare(
        "INSERT INTO web_accounts(id,login,salt,secret,recovery) VALUES(?,?,?,?,?)"
      ).run(id, login, salt, digest, hash(backup));
    } else {
      if (!account || typeof recovery !== "string" || !timingSafeEqual(
        Buffer.from(account.recovery),
        Buffer.from(hash(recovery.trim().toLowerCase()))
      ))
        return bad();
      db.prepare(
        "UPDATE web_accounts SET salt=?,secret=?,recovery=? WHERE id=?"
      ).run(salt, digest, hash(backup), id);
      db.prepare("DELETE FROM web_sessions WHERE member=?").run(id);
    }
  }
  const t = token();
  db.prepare(
    "INSERT INTO web_sessions(digest,member,expires) VALUES(?,?,?)"
  ).run(hash(t), id, Date.now() + ttl * 1e3);
  return issue(t, backup);
}

// server/bindings.mjs
import { AsyncLocalStorage } from "node:async_hooks";
var storage = new AsyncLocalStorage();
var env = {
  DB: {
    withSession() {
      return storage.getStore().db;
    }
  },
  get CAM_FOUNDER_ID() {
    return storage.getStore().founder;
  }
};
var scoped = (db, founder, run) => storage.run({ db, founder }, run);

// server/database.mjs
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { gzipSync, gunzipSync } from "node:zlib";

// .cam-build/schema.mjs
var schema = "CREATE TABLE daily_claims(player TEXT NOT NULL,day TEXT NOT NULL,ordinal INTEGER NOT NULL,base INTEGER NOT NULL,bonus INTEGER NOT NULL,PRIMARY KEY(player,day));\nCREATE TABLE cam_members (\n player TEXT PRIMARY KEY, public_id TEXT NOT NULL UNIQUE, joined TEXT NOT NULL,\n nickname TEXT, nickname_key TEXT UNIQUE, favorite TEXT NOT NULL DEFAULT '',\n opening_hundredths INTEGER NOT NULL, legacy INTEGER NOT NULL DEFAULT 0,\n visible INTEGER NOT NULL DEFAULT 0, pins TEXT NOT NULL DEFAULT '[]', starter INTEGER NOT NULL DEFAULT 0);\n--> statement-breakpoint\nCREATE TABLE cam_release (id TEXT PRIMARY KEY, opened INTEGER NOT NULL, existing_accounts INTEGER NOT NULL, matching_balances INTEGER NOT NULL, CHECK(existing_accounts=matching_balances));\n--> statement-breakpoint\nCREATE TABLE cam_entries (player TEXT NOT NULL, entry TEXT NOT NULL, day TEXT NOT NULL, stamp INTEGER NOT NULL, delta INTEGER NOT NULL, xp INTEGER NOT NULL, PRIMARY KEY(player,entry));\n--> statement-breakpoint\nCREATE INDEX cam_entry_days ON cam_entries(day,player);\n--> statement-breakpoint\nCREATE VIEW cam_balances AS SELECT m.player,m.opening_hundredths+COALESCE((SELECT SUM(e.delta) FROM cam_entries e WHERE e.player=m.player),0) AS hundredths FROM cam_members m;\n--> statement-breakpoint\nCREATE TABLE cam_attendance (player TEXT NOT NULL, day TEXT NOT NULL, ordinal INTEGER NOT NULL, base INTEGER NOT NULL, bonus INTEGER NOT NULL, PRIMARY KEY(player,day));\n--> statement-breakpoint\nCREATE TABLE cam_activity (player TEXT NOT NULL, day TEXT NOT NULL, kind TEXT NOT NULL, ref TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,day,kind,ref));\n--> statement-breakpoint\nCREATE TABLE cam_items (player TEXT NOT NULL, item TEXT NOT NULL, kind TEXT NOT NULL, club TEXT, source TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,item));\n--> statement-breakpoint\nCREATE INDEX cam_item_date ON cam_items(stamp,player);\n--> statement-breakpoint\nCREATE TABLE cam_equipped (player TEXT NOT NULL, slot TEXT NOT NULL, item TEXT NOT NULL, PRIMARY KEY(player,slot));\n--> statement-breakpoint\nCREATE TABLE cam_quizzes (player TEXT NOT NULL, question TEXT NOT NULL, club TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,question));\n--> statement-breakpoint\nCREATE TABLE cam_tickets (player TEXT NOT NULL, day TEXT NOT NULL, issued INTEGER NOT NULL CHECK(issued BETWEEN 0 AND 5), PRIMARY KEY(player,day));\n--> statement-breakpoint\nCREATE TABLE cam_matches (id TEXT PRIMARY KEY, league TEXT NOT NULL, kickoff INTEGER NOT NULL, home TEXT NOT NULL, away TEXT NOT NULL, status TEXT NOT NULL, outcome TEXT, home_score INTEGER, away_score INTEGER);\n--> statement-breakpoint\nCREATE INDEX cam_match_times ON cam_matches(league,kickoff);\n--> statement-breakpoint\nCREATE TABLE cam_feed (league TEXT PRIMARY KEY, attempt INTEGER NOT NULL, refreshed INTEGER NOT NULL DEFAULT 0, error TEXT);\n--> statement-breakpoint\nCREATE TABLE cam_picks (player TEXT NOT NULL, fixture TEXT NOT NULL REFERENCES cam_matches(id), choice TEXT NOT NULL CHECK(choice IN ('home','away','draw')), day TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,fixture));\n--> statement-breakpoint\nCREATE INDEX cam_pick_days ON cam_picks(player,day);\n--> statement-breakpoint\nCREATE TABLE cam_redemptions (player TEXT NOT NULL, code TEXT NOT NULL, stamp INTEGER NOT NULL, day TEXT NOT NULL, tickets INTEGER NOT NULL, nonce TEXT NOT NULL UNIQUE, PRIMARY KEY(player,code));\n--> statement-breakpoint\nCREATE INDEX cam_code_uses ON cam_redemptions(code);\n--> statement-breakpoint\nCREATE TABLE cam_squads (player TEXT NOT NULL, slot INTEGER NOT NULL, title TEXT NOT NULL, formation TEXT NOT NULL, cards TEXT NOT NULL, captain TEXT NOT NULL, updated INTEGER NOT NULL, PRIMARY KEY(player,slot));\n--> statement-breakpoint\nCREATE TABLE cam_social (player TEXT NOT NULL, target TEXT NOT NULL, kind TEXT NOT NULL, stamp INTEGER NOT NULL, PRIMARY KEY(player,target,kind));\n--> statement-breakpoint\nCREATE INDEX cam_social_target ON cam_social(target,kind);\n\nALTER TABLE cam_matches ADD COLUMN home_logo TEXT;\n--> statement-breakpoint\nALTER TABLE cam_matches ADD COLUMN away_logo TEXT;\n--> statement-breakpoint\nALTER TABLE cam_items ADD COLUMN collection_days INTEGER NOT NULL DEFAULT 0 CHECK(collection_days >= 0);\n\nCREATE TABLE cam_avatars (\n player TEXT PRIMARY KEY REFERENCES cam_members(player),\n version TEXT NOT NULL,\n photo BLOB NOT NULL CHECK(length(photo) <= 150000)\n);\n--> statement-breakpoint\nCREATE TABLE cam_packs (\n player TEXT NOT NULL REFERENCES cam_members(player),\n code TEXT NOT NULL, series TEXT NOT NULL, received INTEGER NOT NULL,\n opened INTEGER, receipt TEXT UNIQUE, card TEXT,\n buns INTEGER, tickets INTEGER, duplicate INTEGER NOT NULL DEFAULT 0,\n PRIMARY KEY(player,code),\n CHECK((opened IS NULL AND card IS NULL AND receipt IS NULL AND buns IS NULL AND tickets IS NULL)\n    OR (opened IS NOT NULL AND receipt IS NOT NULL AND card IS NOT NULL AND buns IS NOT NULL AND buns BETWEEN 100 AND 200 AND tickets IS NOT NULL AND tickets BETWEEN 1 AND 2))\n);\n\nCREATE TABLE cam_shop_stock (\n  starts INTEGER NOT NULL,\n  item TEXT NOT NULL,\n  position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),\n  buyer TEXT REFERENCES cam_members(player),\n  receipt TEXT UNIQUE,\n  sold_at INTEGER,\n  duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),\n  PRIMARY KEY(starts,item),\n  UNIQUE(starts,position),\n  CHECK((buyer IS NULL AND receipt IS NULL AND sold_at IS NULL AND duplicate=0)\n    OR (buyer IS NOT NULL AND receipt IS NOT NULL AND sold_at>=starts AND sold_at<starts+21600000))\n);\n--> statement-breakpoint\nCREATE INDEX cam_shop_buyer ON cam_shop_stock(buyer,item,duplicate);\n\nCREATE TABLE cam_chat_profiles (\n player TEXT PRIMARY KEY REFERENCES cam_members(player),\n title TEXT NOT NULL DEFAULT '',\n show_photo INTEGER NOT NULL DEFAULT 0 CHECK(show_photo IN (0,1)),\n muted_until INTEGER NOT NULL DEFAULT 0\n);\n--> statement-breakpoint\nCREATE TABLE cam_chat_messages (\n id INTEGER PRIMARY KEY AUTOINCREMENT,\n player TEXT NOT NULL REFERENCES cam_members(player),\n sent INTEGER NOT NULL,\n receipt TEXT NOT NULL,\n body TEXT NOT NULL CHECK(length(body)<=250),\n reply INTEGER REFERENCES cam_chat_messages(id),\n card TEXT,\n squad TEXT,\n removed INTEGER NOT NULL DEFAULT 0,\n pinned INTEGER NOT NULL DEFAULT 0 CHECK(pinned IN (0,1)),\n UNIQUE(player,receipt),\n CHECK(card IS NULL OR squad IS NULL),\n CHECK(length(body)>0 OR card IS NOT NULL OR squad IS NOT NULL)\n);\n--> statement-breakpoint\nCREATE INDEX cam_chat_rate ON cam_chat_messages(player,sent);\n--> statement-breakpoint\nCREATE INDEX cam_chat_feed ON cam_chat_messages(removed,id);\n--> statement-breakpoint\nCREATE UNIQUE INDEX cam_chat_pin ON cam_chat_messages(pinned) WHERE pinned=1;\n--> statement-breakpoint\nCREATE TABLE cam_chat_reactions (\n message INTEGER NOT NULL REFERENCES cam_chat_messages(id),\n player TEXT NOT NULL REFERENCES cam_members(player),\n emoji TEXT NOT NULL,\n PRIMARY KEY(message,player)\n);\n--> statement-breakpoint\nCREATE TABLE cam_chat_blocks (\n player TEXT NOT NULL REFERENCES cam_members(player),\n target TEXT NOT NULL REFERENCES cam_members(player),\n PRIMARY KEY(player,target), CHECK(player<>target)\n);\n--> statement-breakpoint\nCREATE TABLE cam_chat_reports (\n message INTEGER NOT NULL REFERENCES cam_chat_messages(id),\n player TEXT NOT NULL REFERENCES cam_members(player),\n reason TEXT NOT NULL,\n stamp INTEGER NOT NULL,\n resolved INTEGER NOT NULL DEFAULT 0,\n PRIMARY KEY(message,player)\n);\n--> statement-breakpoint\nCREATE INDEX cam_chat_review ON cam_chat_reports(resolved,stamp);\n\n-- Archive the former ticket-bearing packs in place. A new receipt has no ticket field.\nCREATE TABLE cam_album_packs (\n player TEXT NOT NULL REFERENCES cam_members(player),\n code TEXT NOT NULL,\n series TEXT NOT NULL,\n received INTEGER NOT NULL,\n opened INTEGER,\n receipt TEXT UNIQUE,\n card TEXT,\n buns INTEGER,\n duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),\n PRIMARY KEY(player,code),\n CHECK((opened IS NULL AND receipt IS NULL AND card IS NULL AND buns IS NULL)\n    OR (opened IS NOT NULL AND receipt IS NOT NULL AND card IS NOT NULL AND buns IS NOT NULL AND buns BETWEEN 100 AND 200))\n);\n--> statement-breakpoint\nCREATE TABLE cam_ticket_exchange (\n player TEXT PRIMARY KEY REFERENCES cam_members(player),\n from_packs INTEGER NOT NULL CHECK(from_packs>=0),\n from_codes INTEGER NOT NULL CHECK(from_codes>=0),\n credit INTEGER NOT NULL CHECK(credit=100*(from_packs+from_codes)),\n stamp INTEGER NOT NULL\n);\n--> statement-breakpoint\nALTER TABLE cam_picks ADD COLUMN pack_series TEXT;\n--> statement-breakpoint\nCREATE INDEX cam_match_awards ON cam_picks(fixture,choice,player) WHERE pack_series IS NOT NULL;\n--> statement-breakpoint\nALTER TABLE cam_shop_stock ADD COLUMN leader TEXT REFERENCES cam_members(player);\n--> statement-breakpoint\nALTER TABLE cam_shop_stock ADD COLUMN price INTEGER NOT NULL DEFAULT 0;\n--> statement-breakpoint\nALTER TABLE cam_shop_stock ADD COLUMN bid_at INTEGER;\n--> statement-breakpoint\nALTER TABLE cam_shop_stock ADD COLUMN closes INTEGER;\n--> statement-breakpoint\nALTER TABLE cam_shop_stock ADD COLUMN bid_token TEXT;\n--> statement-breakpoint\nCREATE INDEX cam_shop_end ON cam_shop_stock(closes) WHERE buyer IS NULL AND leader IS NOT NULL;\n--> statement-breakpoint\nCREATE INDEX cam_shop_holds ON cam_shop_stock(leader) WHERE buyer IS NULL;\n--> statement-breakpoint\nCREATE TABLE cam_card_bids (\n starts INTEGER NOT NULL,\n item TEXT NOT NULL,\n price INTEGER NOT NULL CHECK(price>=1500 AND price%50=0),\n player TEXT NOT NULL REFERENCES cam_members(player),\n placed INTEGER NOT NULL,\n PRIMARY KEY(starts,item,price),\n FOREIGN KEY(starts,item) REFERENCES cam_shop_stock(starts,item)\n);\n--> statement-breakpoint\nCREATE INDEX cam_card_bids_player ON cam_card_bids(player,starts DESC,item);\n--> statement-breakpoint\nCREATE VIEW cam_spendable AS\n SELECT player, hundredths-held AS hundredths, held FROM (\n   SELECT b.player,b.hundredths,100*COALESCE((SELECT SUM(s.price) FROM cam_shop_stock s WHERE s.leader=b.player AND s.buyer IS NULL),0) AS held\n   FROM cam_balances b\n );\n\nCREATE TABLE cam_chests (\n player TEXT NOT NULL REFERENCES cam_members(player),code TEXT NOT NULL,box INTEGER NOT NULL CHECK(box BETWEEN 0 AND 7),\n item TEXT NOT NULL,received INTEGER NOT NULL,opened INTEGER,receipt TEXT UNIQUE,\n duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),\n PRIMARY KEY(player,code), CHECK((opened IS NULL)=(receipt IS NULL))\n);\n--> statement-breakpoint\nCREATE INDEX cam_chests_items ON cam_chests(player,item,duplicate);\n--> statement-breakpoint\nCREATE TABLE cam_studios (\n player TEXT NOT NULL REFERENCES cam_members(player), slot TEXT NOT NULL, layout TEXT NOT NULL CHECK(json_valid(layout)), revision INTEGER NOT NULL DEFAULT 1, last_write TEXT NOT NULL, PRIMARY KEY(player,slot)\n);\n--> statement-breakpoint\nCREATE TABLE cam_decor_stock (\n starts INTEGER NOT NULL, item TEXT NOT NULL,position INTEGER NOT NULL CHECK(position BETWEEN 0 AND 8),buyer TEXT REFERENCES cam_members(player),\n receipt TEXT UNIQUE, sold_at INTEGER, duplicate INTEGER NOT NULL DEFAULT 0 CHECK(duplicate IN (0,1)),\n leader TEXT REFERENCES cam_members(player),price INTEGER NOT NULL DEFAULT 0,bid_at INTEGER,closes INTEGER,bid_token TEXT,\n PRIMARY KEY(starts,item), UNIQUE(starts,position),\n CHECK((buyer IS NULL AND receipt IS NULL AND sold_at IS NULL AND duplicate=0)\n    OR (buyer IS NOT NULL AND receipt IS NOT NULL AND sold_at>=starts AND sold_at<starts+21600000))\n);\n--> statement-breakpoint\nCREATE INDEX cam_decor_due ON cam_decor_stock(closes) WHERE buyer IS NULL AND leader IS NOT NULL;\n--> statement-breakpoint\nCREATE INDEX cam_decor_held ON cam_decor_stock(leader) WHERE buyer IS NULL;\n--> statement-breakpoint\nCREATE INDEX cam_decor_buyer ON cam_decor_stock(buyer,item,duplicate);\n--> statement-breakpoint\nCREATE TABLE cam_decor_bids (\n starts INTEGER NOT NULL,item TEXT NOT NULL,price INTEGER NOT NULL CHECK(price>=1500 AND price%50=0),\n player TEXT NOT NULL REFERENCES cam_members(player),placed INTEGER NOT NULL,\n PRIMARY KEY(starts,item,price), FOREIGN KEY(starts,item) REFERENCES cam_decor_stock(starts,item)\n);\n--> statement-breakpoint\nCREATE INDEX cam_decor_bidder ON cam_decor_bids(player,starts DESC,item);\n--> statement-breakpoint\nCREATE VIEW cam_funds AS\n SELECT player,hundredths-decor AS hundredths,held+decor AS held FROM (\n SELECT b.player,b.hundredths,b.held,100*COALESCE((SELECT SUM(s.price) FROM cam_decor_stock s WHERE s.leader=b.player AND s.buyer IS NULL),0) AS decor FROM cam_spendable b\n );\n\nCREATE TABLE web_accounts(id TEXT PRIMARY KEY,login TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,secret BLOB NOT NULL,recovery TEXT NOT NULL);\nCREATE TABLE web_sessions(digest TEXT PRIMARY KEY,member TEXT NOT NULL REFERENCES web_accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);\nCREATE INDEX web_sessions_expires ON web_sessions(expires);\nPRAGMA user_version=15;";

// server/database.mjs
var currentKey = "world-v1.cam";
var Query = class _Query {
  constructor(db, sql, values = []) {
    this.db = db;
    this.sql = sql;
    this.values = values;
  }
  bind(...values) {
    return new _Query(this.db, this.sql, values);
  }
  execute() {
    let count = 0;
    const params = [];
    const text = this.sql.replace(
      /'(?:''|[^'])*'|"(?:""|[^"])*"|--[^\n]*|\/\*[\s\S]*?\*\/|\?(\d*)/g,
      (part, index) => {
        if (part[0] !== "?") return part;
        const idx = index ? Number(index) : count + 1;
        count = Math.max(count, idx);
        params.push(this.values[idx - 1]);
        return "?";
      }
    );
    if (count !== this.values.length || params.includes(void 0))
      throw Error("Parameter count mismatch");
    const sql = this.db.prepare(text);
    if (sql.columns().length)
      return {
        results: sql.all(...params),
        success: true,
        meta: { changes: 0 }
      };
    const r = sql.run(...params);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(r.changes),
        last_row_id: Number(r.lastInsertRowid)
      }
    };
  }
  async first(field) {
    const row = this.execute().results[0];
    return (field ? row?.[field] : row) ?? null;
  }
  async all() {
    return this.execute();
  }
  async run() {
    return this.execute();
  }
};
function session(db) {
  return {
    prepare(sql) {
      return new Query(db, sql);
    },
    async batch(queries) {
      db.exec("SAVEPOINT cam_batch");
      try {
        const rows = queries.map((q) => q.execute());
        db.exec("RELEASE cam_batch");
        return rows;
      } catch (e) {
        db.exec("ROLLBACK TO cam_batch; RELEASE cam_batch;");
        throw e;
      }
    }
  };
}
async function transact({ store }, run) {
  for (let n = 0; n < 7; n++) {
    const saved = await store.getWithMetadata(currentKey, {
      type: "arrayBuffer",
      consistency: "strong"
    });
    if (saved && !saved.etag) throw Error("Version missing");
    const folder = mkdtempSync(join(tmpdir(), "cam-"));
    const path = join(folder, "app.sqlite");
    let db;
    try {
      if (saved)
        writeFileSync(
          path,
          gunzipSync(Buffer.from(saved.data), {
            maxOutputLength: 256 * 1024 * 1024
          }),
          { mode: 384 }
        );
      db = new DatabaseSync(path, {
        enableForeignKeyConstraints: true,
        enableDoubleQuotedStringLiterals: false
      });
      db.exec(
        "PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA journal_mode=DELETE;"
      );
      if (!saved) {
        db.exec(schema);
        for (const id of ["cam-collection-v1", "cam-free-picks"])
          db.prepare("INSERT INTO cam_release VALUES(?,?,0,0)").run(
            id,
            Date.now()
          );
      }
      if (db.prepare("PRAGMA user_version").get().user_version !== 15)
        throw Error("Schema mismatch");
      db.exec("BEGIN IMMEDIATE;");
      const response = await run(db, session(db));
      const delta = db.prepare("SELECT total_changes() n").get().n;
      if (response instanceof Response && response.status >= 400) {
        db.exec("ROLLBACK");
        return response;
      }
      db.exec("COMMIT");
      db.close();
      db = null;
      if (saved && !delta) return response;
      const compressed = gzipSync(readFileSync(path), { level: 3 });
      const result = await store.set(
        currentKey,
        Uint8Array.from(compressed).buffer,
        saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true }
      );
      if (result.modified) return response;
    } finally {
      try {
        db?.close();
      } finally {
        rmSync(folder, { force: true, recursive: true });
      }
    }
    await delay((12 + Math.random() * 20) * 2 ** n);
  }
  throw Error("Write contention");
}

// server/handler.mjs
import { createHash as createHash2 } from "node:crypto";

// nguon-goc/app/api/cam/route.ts
var route_exports = {};
__export(route_exports, {
  GET: () => GET,
  POST: () => POST,
  dynamic: () => dynamic
});

// nguon-goc/lib/fan-teams.json
var fan_teams_default = [
  { league: "epl", name: "AFC Bournemouth", badge: "8678", short: "BOU", shirt: "#dd173c", trim: "#12121a", shorts: "#12121a", socks: "#12121a", pattern: "stripes" },
  { league: "epl", name: "Arsenal", badge: "9825", short: "ARS", shirt: "#ef132d", trim: "#ffffff", shorts: "#ffffff", socks: "#ef132d", pattern: "sleeves" },
  { league: "epl", name: "Aston Villa", badge: "10252", short: "AVL", shirt: "#700e29", trim: "#aed5f2", shorts: "#bbd5f2", socks: "#bbd5f2", pattern: "sleeves" },
  { league: "epl", name: "Brentford", badge: "9937", short: "BRE", shirt: "#f5f5f5", trim: "#e21d36", shorts: "#11151a", socks: "#11151a", pattern: "stripes" },
  { league: "epl", name: "Brighton & Hove Albion", badge: "10204", short: "BHA", shirt: "#1657c8", trim: "#ffffff", shorts: "#1657c8", socks: "#1657c8", pattern: "stripes" },
  { league: "epl", name: "Chelsea", badge: "8455", short: "CHE", shirt: "#14349b", trim: "#edc77d", shorts: "#14349b", socks: "#ffffff", pattern: "solid" },
  { league: "epl", name: "Coventry City", badge: "8669", short: "COV", shirt: "#62b5e5", trim: "#e7f7ff", shorts: "#62b5e5", socks: "#62b5e5", pattern: "stripes" },
  { league: "epl", name: "Crystal Palace", badge: "9826", short: "CRY", shirt: "#ffffff", trim: "#d91c3e", shorts: "#ffffff", socks: "#ffffff", pattern: "sash" },
  { league: "epl", name: "Everton", badge: "8668", short: "EVE", shirt: "#1047c5", trim: "#f4d553", shorts: "#ffffff", socks: "#1047c5", pattern: "solid" },
  { league: "epl", name: "Fulham", badge: "9879", short: "FUL", shirt: "#fafafa", trim: "#1c202a", shorts: "#14171e", socks: "#ffffff", pattern: "solid" },
  { league: "epl", name: "Hull City", badge: "8667", short: "HUL", shirt: "#f8ac20", trim: "#161412", shorts: "#161412", socks: "#161412", pattern: "stripes" },
  { league: "epl", name: "Ipswich Town", badge: "9902", short: "IPS", shirt: "#0333a0", trim: "#eef2fd", shorts: "#ffffff", socks: "#0333a0", pattern: "solid" },
  { league: "epl", name: "Leeds United", badge: "8463", short: "LEE", shirt: "#ffffff", trim: "#1f61ac", shorts: "#ffffff", socks: "#ffffff", pattern: "band" },
  { league: "epl", name: "Liverpool", badge: "8650", short: "LIV", shirt: "#cc112e", trim: "#fbf4df", shorts: "#cc112e", socks: "#cc112e", pattern: "solid" },
  { league: "epl", name: "Manchester City", badge: "8456", short: "MCI", shirt: "#74c3ed", trim: "#ffffff", shorts: "#ffffff", socks: "#74c3ed", pattern: "solid" },
  { league: "epl", name: "Manchester United", badge: "10260", short: "MUN", shirt: "#e21324", trim: "#18191d", shorts: "#ffffff", socks: "#15161b", pattern: "solid" },
  { league: "epl", name: "Newcastle United", badge: "10261", short: "NEW", shirt: "#fafafa", trim: "#101217", shorts: "#101217", socks: "#101217", pattern: "stripes" },
  { league: "epl", name: "Nottingham Forest", badge: "10203", short: "NFO", shirt: "#e61d36", trim: "#ffffff", shorts: "#ffffff", socks: "#e61d36", pattern: "solid" },
  { league: "epl", name: "Sunderland", badge: "8472", short: "SUN", shirt: "#e31735", trim: "#ffffff", shorts: "#15191f", socks: "#e31735", pattern: "stripes" },
  { league: "epl", name: "Tottenham Hotspur", badge: "8586", short: "TOT", shirt: "#ffffff", trim: "#11234b", shorts: "#11234b", socks: "#ffffff", pattern: "solid" },
  { league: "laliga", name: "Athletic Club", badge: "8315", short: "ATH", shirt: "#e72934", trim: "#ffffff", shorts: "#14151c", socks: "#12151c", pattern: "stripes" },
  { league: "laliga", name: "Atl\xE9tico Madrid", badge: "9906", short: "ATM", shirt: "#db1531", trim: "#fffefe", shorts: "#133079", socks: "#e32336", pattern: "stripes" },
  { league: "laliga", name: "Barcelona", badge: "8634", short: "BAR", shirt: "#083890", trim: "#b31744", shorts: "#090d43", socks: "#070541", pattern: "stripes" },
  { league: "laliga", name: "Celta Vigo", badge: "9910", short: "CEL", shirt: "#8fcfed", trim: "#d63445", shorts: "#ffffff", socks: "#93d3f5", pattern: "solid" },
  { league: "laliga", name: "Deportivo A Coru\xF1a", badge: "9783", short: "DEP", shirt: "#1352c8", trim: "#ffffff", shorts: "#0c48bc", socks: "#0c48bc", pattern: "stripes" },
  { league: "laliga", name: "Deportivo Alav\xE9s", badge: "9866", short: "ALA", shirt: "#0e57b7", trim: "#ffffff", shorts: "#1266bd", socks: "#0f56b0", pattern: "stripes" },
  { league: "laliga", name: "Elche", badge: "10268", short: "ELC", shirt: "#f9fbfd", trim: "#047941", shorts: "#ffffff", socks: "#ffffff", pattern: "band" },
  { league: "laliga", name: "Espanyol", badge: "8558", short: "ESP", shirt: "#0d5fa8", trim: "#ffffff", shorts: "#1e59b6", socks: "#ffffff", pattern: "stripes" },
  { league: "laliga", name: "Getafe", badge: "8305", short: "GET", shirt: "#1261c5", trim: "#ffffff", shorts: "#1261c5", socks: "#1261c5", pattern: "solid" },
  { league: "laliga", name: "Levante", badge: "8581", short: "LEV", shirt: "#153368", trim: "#a61032", shorts: "#133965", socks: "#183167", pattern: "stripes" },
  { league: "laliga", name: "M\xE1laga", badge: "9864", short: "MGA", shirt: "#75c8ed", trim: "#ffffff", shorts: "#ffffff", socks: "#ffffff", pattern: "stripes" },
  { league: "laliga", name: "Osasuna", badge: "8371", short: "OSA", shirt: "#ce1e31", trim: "#0e1a36", shorts: "#151e39", socks: "#0d0d12", pattern: "solid" },
  { league: "laliga", name: "Racing Santander", badge: "8696", short: "RAC", shirt: "#ffffff", trim: "#038358", shorts: "#16161c", socks: "#379236", pattern: "solid" },
  { league: "laliga", name: "Rayo Vallecano", badge: "8370", short: "RAY", shirt: "#ffffff", trim: "#e12332", shorts: "#ffffff", socks: "#ffffff", pattern: "sash" },
  { league: "laliga", name: "Real Betis", badge: "8603", short: "BET", shirt: "#00965b", trim: "#ffffff", shorts: "#ffffff", socks: "#09995b", pattern: "stripes" },
  { league: "laliga", name: "Real Madrid", badge: "8633", short: "RMA", shirt: "#ffffff", trim: "#522a9a", shorts: "#ffffff", socks: "#ffffff", pattern: "solid" },
  { league: "laliga", name: "Real Sociedad", badge: "8560", short: "RSO", shirt: "#1861bc", trim: "#ffffff", shorts: "#ffffff", socks: "#ffffff", pattern: "stripes" },
  { league: "laliga", name: "Sevilla", badge: "8302", short: "SEV", shirt: "#ffffff", trim: "#db1638", shorts: "#ffffff", socks: "#171719", pattern: "solid" },
  { league: "laliga", name: "Valencia", badge: "10267", short: "VAL", shirt: "#ffffff", trim: "#151625", shorts: "#181723", socks: "#ffffff", pattern: "solid" },
  { league: "laliga", name: "Villarreal", badge: "10205", short: "VIL", shirt: "#ffeb27", trim: "#1b2960", shorts: "#ffeb27", socks: "#ffeb27", pattern: "solid" },
  { league: "seriea", name: "Atalanta", badge: "8524", short: "ATA", shirt: "#17191e", trim: "#1456b3", shorts: "#13181c", socks: "#14171d", pattern: "stripes" },
  { league: "seriea", name: "Bologna", badge: "9857", short: "BOL", shirt: "#a2192d", trim: "#191c3e", shorts: "#ffffff", socks: "#112343", pattern: "stripes" },
  { league: "seriea", name: "Cagliari", badge: "8529", short: "CAG", shirt: "#16234a", trim: "#aa2130", shorts: "#12294e", socks: "#112543", pattern: "halves" },
  { league: "seriea", name: "Como", badge: "10171", short: "COM", shirt: "#0f55cc", trim: "#ffffff", shorts: "#145edf", socks: "#1659b8", pattern: "solid" },
  { league: "seriea", name: "Fiorentina", badge: "8535", short: "FIO", shirt: "#552299", trim: "#fefefe", shorts: "#56219d", socks: "#521f91", pattern: "solid" },
  { league: "seriea", name: "Frosinone", badge: "9891", short: "FRO", shirt: "#ffe333", trim: "#1a61ba", shorts: "#155acc", socks: "#fff126", pattern: "solid" },
  { league: "seriea", name: "Genoa", badge: "10233", short: "GEN", shirt: "#a21734", trim: "#15254a", shorts: "#17335b", socks: "#17335b", pattern: "halves" },
  { league: "seriea", name: "Inter", badge: "8636", short: "INT", shirt: "#103fa2", trim: "#131519", shorts: "#121417", socks: "#151719", pattern: "stripes" },
  { league: "seriea", name: "Juventus", badge: "9885", short: "JUV", shirt: "#ffffff", trim: "#191919", shorts: "#ffffff", socks: "#ffffff", pattern: "stripes" },
  { league: "seriea", name: "Lazio", badge: "8543", short: "LAZ", shirt: "#82c0e9", trim: "#ffffff", shorts: "#ffffff", socks: "#81bfed", pattern: "solid" },
  { league: "seriea", name: "Lecce", badge: "9888", short: "LEC", shirt: "#ffce22", trim: "#d62a2e", shorts: "#0e2667", socks: "#ba1921", pattern: "stripes" },
  { league: "seriea", name: "Milan", badge: "8564", short: "MIL", shirt: "#cf1523", trim: "#121314", shorts: "#ffffff", socks: "#ffffff", pattern: "stripes" },
  { league: "seriea", name: "Monza", badge: "6504", short: "MON", shirt: "#e12332", trim: "#ffffff", shorts: "#da152a", socks: "#d61724", pattern: "center" },
  { league: "seriea", name: "Napoli", badge: "9875", short: "NAP", shirt: "#51acf0", trim: "#ffffff", shorts: "#ffffff", socks: "#7eb3e6", pattern: "solid" },
  { league: "seriea", name: "Parma", badge: "10167", short: "PAR", shirt: "#ffffff", trim: "#111214", shorts: "#131419", socks: "#ffffff", pattern: "cross" },
  { league: "seriea", name: "Roma", badge: "8686", short: "ROM", shirt: "#8c1529", trim: "#fabc15", shorts: "#ffffff", socks: "#921428", pattern: "solid" },
  { league: "seriea", name: "Sassuolo", badge: "7943", short: "SAS", shirt: "#0d844f", trim: "#121216", shorts: "#121419", socks: "#111419", pattern: "stripes" },
  { league: "seriea", name: "Torino", badge: "9804", short: "TOR", shirt: "#691b25", trim: "#ffffff", shorts: "#ffffff", socks: "#691b25", pattern: "solid" },
  { league: "seriea", name: "Udinese", badge: "8600", short: "UDI", shirt: "#ffffff", trim: "#121212", shorts: "#171717", socks: "#ffffff", pattern: "stripes" },
  { league: "seriea", name: "Venezia", badge: "7881", short: "VEN", shirt: "#131513", trim: "#f77b32", shorts: "#131513", socks: "#131513", pattern: "band" },
  { league: "bundesliga", name: "1. FC K\xF6ln", badge: "8722", short: "KOE", shirt: "#ffffff", trim: "#e31b32", shorts: "#ffffff", socks: "#ffffff", pattern: "solid" },
  { league: "bundesliga", name: "Augsburg", badge: "8406", short: "FCA", shirt: "#ffffff", trim: "#c92938", shorts: "#ffffff", socks: "#ffffff", pattern: "solid" },
  { league: "bundesliga", name: "Bayer Leverkusen", badge: "8178", short: "B04", shirt: "#d51533", trim: "#111419", shorts: "#15171b", socks: "#16181b", pattern: "stripes" },
  { league: "bundesliga", name: "Bayern M\xFCnchen", badge: "9823", short: "FCB", shirt: "#d90e2c", trim: "#9b1020", shorts: "#d90e2c", socks: "#d90e2c", pattern: "pinstripe" },
  { league: "bundesliga", name: "Borussia Dortmund", badge: "9789", short: "BVB", shirt: "#ffd91d", trim: "#171819", shorts: "#171819", socks: "#ffd91d", pattern: "solid" },
  { league: "bundesliga", name: "Borussia M\xF6nchengladbach", badge: "9788", short: "BMG", shirt: "#ffffff", trim: "#136444", shorts: "#ffffff", socks: "#ffffff", pattern: "solid" },
  { league: "bundesliga", name: "Eintracht Frankfurt", badge: "9810", short: "SGE", shirt: "#c8102e", trim: "#18171a", shorts: "#18171a", socks: "#18171a", pattern: "stripes" },
  { league: "bundesliga", name: "Elversberg", badge: "8232", short: "ELV", shirt: "#ffffff", trim: "#1e2228", shorts: "#17191d", socks: "#ffffff", pattern: "halves" },
  { league: "bundesliga", name: "Freiburg", badge: "8358", short: "SCF", shirt: "#d7152d", trim: "#eaeaea", shorts: "#e31d33", socks: "#e31d33", pattern: "stripes" },
  { league: "bundesliga", name: "Hamburger SV", badge: "9790", short: "HSV", shirt: "#ffffff", trim: "#184a9b", shorts: "#d71429", socks: "#1757b0", pattern: "solid" },
  { league: "bundesliga", name: "Hoffenheim", badge: "8226", short: "TSG", shirt: "#1456a0", trim: "#ffffff", shorts: "#1456a0", socks: "#1456a0", pattern: "sleeves" },
  { league: "bundesliga", name: "Mainz 05", badge: "9905", short: "M05", shirt: "#db1531", trim: "#ffffff", shorts: "#db1531", socks: "#db1531", pattern: "solid" },
  { league: "bundesliga", name: "Paderborn", badge: "8460", short: "SCP", shirt: "#14151a", trim: "#2463ac", shorts: "#14151a", socks: "#14151a", pattern: "solid" },
  { league: "bundesliga", name: "RB Leipzig", badge: "178475", short: "RBL", shirt: "#ffffff", trim: "#dd102e", shorts: "#d71736", socks: "#ffffff", pattern: "solid" },
  { league: "bundesliga", name: "Schalke 04", badge: "10189", short: "S04", shirt: "#1349bd", trim: "#ffffff", shorts: "#ffffff", socks: "#1349bd", pattern: "solid" },
  { league: "bundesliga", name: "Union Berlin", badge: "8149", short: "FCU", shirt: "#d91530", trim: "#ffffff", shorts: "#d91530", socks: "#d91530", pattern: "solid" },
  { league: "bundesliga", name: "VfB Stuttgart", badge: "10269", short: "VFB", shirt: "#ffffff", trim: "#db0e29", shorts: "#ffffff", socks: "#ffffff", pattern: "band" },
  { league: "bundesliga", name: "Werder Bremen", badge: "8697", short: "SVW", shirt: "#008653", trim: "#ffffff", shorts: "#ffffff", socks: "#008653", pattern: "stripes" },
  { league: "ligue1", name: "Angers", badge: "8121", short: "SCO", shirt: "#ffffff", trim: "#1c1d1e", shorts: "#1c1d1e", socks: "#ffffff", pattern: "stripes" },
  { league: "ligue1", name: "Auxerre", badge: "8583", short: "AJA", shirt: "#ffffff", trim: "#115caa", shorts: "#ffffff", socks: "#ffffff", pattern: "solid" },
  { league: "ligue1", name: "Brest", badge: "8521", short: "SB2", shirt: "#e71936", trim: "#ffffff", shorts: "#ffffff", socks: "#e71936", pattern: "solid" },
  { league: "ligue1", name: "Le Havre", badge: "9746", short: "HAC", shirt: "#162e55", trim: "#85c6ec", shorts: "#162e55", socks: "#162e55", pattern: "halves" },
  { league: "ligue1", name: "Le Mans", badge: "8682", short: "LEM", shirt: "#e32332", trim: "#f3c51e", shorts: "#eb2826", socks: "#f3c51e", pattern: "stripes" },
  { league: "ligue1", name: "Lens", badge: "8588", short: "RCL", shirt: "#ffd129", trim: "#cb1b30", shorts: "#d71530", socks: "#ffd129", pattern: "solid" },
  { league: "ligue1", name: "Lille", badge: "8639", short: "LIL", shirt: "#e71533", trim: "#132645", shorts: "#132645", socks: "#e71533", pattern: "band" },
  { league: "ligue1", name: "Lorient", badge: "8689", short: "FCL", shirt: "#f57427", trim: "#141519", shorts: "#141519", socks: "#f57427", pattern: "solid" },
  { league: "ligue1", name: "Lyon", badge: "9748", short: "OLY", shirt: "#ffffff", trim: "#164799", shorts: "#ffffff", socks: "#ffffff", pattern: "center" },
  { league: "ligue1", name: "Marseille", badge: "8592", short: "OLM", shirt: "#ffffff", trim: "#18b4e9", shorts: "#ffffff", socks: "#18b4e9", pattern: "solid" },
  { league: "ligue1", name: "Monaco", badge: "9829", short: "ASM", shirt: "#e11a2d", trim: "#ffffff", shorts: "#ffffff", socks: "#ffffff", pattern: "sash" },
  { league: "ligue1", name: "Nice", badge: "9831", short: "OGC", shirt: "#d0182d", trim: "#16171b", shorts: "#141518", socks: "#141518", pattern: "stripes" },
  { league: "ligue1", name: "Paris FC", badge: "6379", short: "PFC", shirt: "#15295a", trim: "#85d0ed", shorts: "#15295a", socks: "#15295a", pattern: "solid" },
  { league: "ligue1", name: "Paris Saint-Germain", badge: "9847", short: "PSG", shirt: "#10234c", trim: "#e91d35", shorts: "#10234c", socks: "#10234c", pattern: "center" },
  { league: "ligue1", name: "Rennes", badge: "9851", short: "REN", shirt: "#df1a31", trim: "#171b20", shorts: "#171b20", socks: "#df1a31", pattern: "solid" },
  { league: "ligue1", name: "Strasbourg", badge: "9848", short: "RCS", shirt: "#1851aa", trim: "#ffffff", shorts: "#ffffff", socks: "#1851aa", pattern: "solid" },
  { league: "ligue1", name: "Toulouse", badge: "9941", short: "TFC", shirt: "#69449e", trim: "#ffffff", shorts: "#69449e", socks: "#69449e", pattern: "solid" },
  { league: "ligue1", name: "Troyes", badge: "10242", short: "EST", shirt: "#1266b7", trim: "#ffffff", shorts: "#1266b7", socks: "#1266b7", pattern: "solid" },
  { league: "nba", short: "ATL", name: "Atlanta Hawks", badge: "nba-atl", shirt: "#b82336", trim: "#ffc942", shorts: "#b82336", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "BOS", name: "Boston Celtics", badge: "nba-bos", shirt: "#006445", trim: "#71edb7", shorts: "#006445", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "BKN", name: "Brooklyn Nets", badge: "nba-bkn", shirt: "#262b3c", trim: "#e6ebff", shorts: "#262b3c", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "CHA", name: "Charlotte Hornets", badge: "nba-cha", shirt: "#302269", trim: "#45dad5", shorts: "#302269", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "CHI", name: "Chicago Bulls", badge: "nba-chi", shirt: "#bc082f", trim: "#ffa6ae", shorts: "#bc082f", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "CLE", name: "Cleveland Cavaliers", badge: "nba-cle", shirt: "#8f1538", trim: "#ffb645", shorts: "#8f1538", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "DAL", name: "Dallas Mavericks", badge: "nba-dal", shirt: "#00519c", trim: "#68cafd", shorts: "#00519c", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "DEN", name: "Denver Nuggets", badge: "nba-den", shirt: "#14284f", trim: "#ffcc52", shorts: "#14284f", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "DET", name: "Detroit Pistons", badge: "nba-det", shirt: "#164393", trim: "#ff5157", shorts: "#164393", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "GSW", name: "Golden State Warriors", badge: "nba-gs", shirt: "#1746a1", trim: "#ffce42", shorts: "#1746a1", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "HOU", name: "Houston Rockets", badge: "nba-hou", shirt: "#b30c2d", trim: "#ffb2ac", shorts: "#b30c2d", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "IND", name: "Indiana Pacers", badge: "nba-ind", shirt: "#122b55", trim: "#ffce48", shorts: "#122b55", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "LAC", name: "Los Angeles Clippers", badge: "nba-lac", shirt: "#142346", trim: "#ff585c", shorts: "#142346", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "LAL", name: "Los Angeles Lakers", badge: "nba-lal", shirt: "#ffbb22", trim: "#532180", shorts: "#ffbb22", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "MEM", name: "Memphis Grizzlies", badge: "nba-mem", shirt: "#293967", trim: "#9ab7e1", shorts: "#293967", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "MIA", name: "Miami Heat", badge: "nba-mia", shirt: "#97052D", trim: "#ffad43", shorts: "#97052D", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "MIL", name: "Milwaukee Bucks", badge: "nba-mil", shirt: "#005339", trim: "#efdcad", shorts: "#005339", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "MIN", name: "Minnesota Timberwolves", badge: "nba-min", shirt: "#123864", trim: "#9bed46", shorts: "#123864", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "NOP", name: "New Orleans Pelicans", badge: "nba-no", shirt: "#102b4a", trim: "#e7bd72", shorts: "#102b4a", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "NYK", name: "New York Knicks", badge: "nba-ny", shirt: "#0a419c", trim: "#ff8537", shorts: "#0a419c", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "OKC", name: "Oklahoma City Thunder", badge: "nba-okc", shirt: "#0070c1", trim: "#ff7538", shorts: "#0070c1", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "ORL", name: "Orlando Magic", badge: "nba-orl", shirt: "#1354aa", trim: "#9edbff", shorts: "#1354aa", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "PHI", name: "Philadelphia 76ers", badge: "nba-phi", shirt: "#144ca4", trim: "#ff484d", shorts: "#144ca4", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "PHX", name: "Phoenix Suns", badge: "nba-phx", shirt: "#371a75", trim: "#ff8937", shorts: "#371a75", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "POR", name: "Portland Trail Blazers", badge: "nba-por", shirt: "#a40e2b", trim: "#f5d7c4", shorts: "#a40e2b", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "SAC", name: "Sacramento Kings", badge: "nba-sac", shirt: "#50298a", trim: "#d6dbe3", shorts: "#50298a", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "SAS", name: "San Antonio Spurs", badge: "nba-sa", shirt: "#263243", trim: "#68eadb", shorts: "#263243", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "TOR", name: "Toronto Raptors", badge: "nba-tor", shirt: "#b21033", trim: "#e4c687", shorts: "#b21033", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "UTA", name: "Utah Jazz", badge: "nba-utah", shirt: "#462e99", trim: "#d1ecff", shorts: "#462e99", socks: "#fafbff", pattern: "basket" },
  { league: "nba", short: "WAS", name: "Washington Wizards", badge: "nba-wsh", shirt: "#1c3a67", trim: "#ff594f", shorts: "#1c3a67", socks: "#fafbff", pattern: "basket" }
];

// nguon-goc/lib/fan-names.ts
var faceNames = [
  "Th\u1EE7 l\u0129nh",
  "C\u01B0\u1EDDi r\u1EA1ng r\u1EE1",
  "\u0110i\u1EC1m t\u0129nh",
  "T\xE0n nhang",
  "B\u1EA3n l\u0129nh",
  "M\u1EAFt c\u01B0\u1EDDi",
  "Nh\xE1y m\u1EAFt",
  "R\xE2u quai n\xF3n",
  "M\xE1 h\u1ED3ng",
  "Chi\u1EBFn binh",
  "Qu\xFD \xF4ng",
  "Tinh ngh\u1ECBch",
  "Quy\u1EBFt t\xE2m",
  "M\u1EAFt h\u1ED5 ph\xE1ch",
  "L\u1EA1c quan"
];
var hairNames = [
  "Ch\u1EA3i l\u1EC7ch h\u1EA1t d\u1EBB",
  "Undercut \u0111en",
  "M\xE1i r\xE8m n\xE2u",
  "Xo\u0103n m\u1EADt ong",
  "\u0110\u1EA7u \u0111inh",
  "R\u1EBD ng\xF4i b\u1EA1ch kim",
  "Xo\u0103n x\xF9",
  "B\xFAi cao \xE1nh \u0111\u1ED3ng",
  "T\u1EBFt s\xE1t da \u0111\u1EA7u",
  "\u0110u\xF4i ng\u1EF1a v\xE0ng",
  "Gai xanh bi\u1EC3n",
  "Mohawk \u0111\u1ECF",
  "T\xF3c bob mun",
  "G\u1EE3n s\xF3ng t\xEDm",
  "Vu\u1ED1t d\u1EF1ng tuy\u1EBFt"
];
var hatNames = [
  "L\u01B0\u1EE1i trai \u0111\u1ECF",
  "L\u01B0\u1EE1i trai navy",
  "Snapback \u0111\u1ED9i ng\u01B0\u1EE3c",
  "L\u01B0\u1EE1i trai xanh tr\u1EDDi",
  "L\u01B0\u1EE1i trai r\xEAu",
  "M\u0169 len \u0111\u1EA1i d\u01B0\u01A1ng",
  "M\u0169 len qu\u1EA3 b\xF4ng",
  "M\u0169 v\xE0nh tr\xF2n",
  "B\u0103ng \u0111\xF4 tr\u1EAFng",
  "B\u0103ng \u0111\xF4 \u0111\u1ECF",
  "B\u0103ng \u0111\xF4 \u0111en v\xE0ng",
  "B\u0103ng \u0111\xF4 anh \u0111\xE0o",
  "N\u1EEDa \u0111\u1EA7u b\u1EA1c h\xE0",
  "N\u1EEDa \u0111\u1EA7u t\xEDm",
  "V\u01B0\u01A1ng mi\u1EC7n"
];
var accessoryNames = [
  "K\xEDnh tr\xF2n",
  "G\u1ECDng vu\xF4ng",
  "K\xEDnh phi c\xF4ng",
  "K\xEDnh g\u01B0\u01A1ng b\u0103ng",
  "K\xEDnh th\u1EC3 thao cam",
  "K\xEDnh m\u1EAFt m\xE8o",
  "K\xEDnh h\u1ED3ng kh\xF3i",
  "K\xEDnh v\xE0ng \u0111en",
  "Kh\u1EA9u trang than",
  "Kh\u1EA9u trang tr\u1EAFng",
  "M\u1EB7t n\u1EA1 tia ch\u1EDBp",
  "M\u1EB7t n\u1EA1 xanh",
  "Kh\u0103n ninja",
  "M\u1EB7t n\u1EA1 h\u1ED5",
  "M\u1EB7t n\u1EA1 t\u01B0\u01A1ng lai"
];
var trophyNames = [
  "C\xFAp v\xF4 \u0111\u1ECBch C\u1EA3m.",
  "C\xFAp th\u1EBF gi\u1EDBi",
  "Qu\u1EA3 b\xF3ng v\xE0ng",
  "Qu\u1EA3 b\xF3ng b\u1EA1c",
  "Qu\u1EA3 b\xF3ng \u0111\u1ED3ng",
  "B\u1ED9 ba huy ch\u01B0\u01A1ng",
  "C\xFAp tai voi",
  "C\xFAp v\u01B0\u01A1ng mi\u1EC7n",
  "C\xFAp v\xF4 \u0111\u1ECBch b\xF3ng r\u1ED5",
  "Nh\u1EABn v\xF4 \u0111\u1ECBch",
  "Chi\u1EBFc gi\xE0y v\xE0ng",
  "S\xE2n v\u1EADn \u0111\u1ED9ng thu nh\u1ECF"
];
var floorNames = [
  "B\xF3ng \u0111\xE1 c\u1ED5 \u0111i\u1EC3n",
  "B\xF3ng r\u1ED5 da cam",
  "Khung th\xE0nh mini",
  "Vali du \u0111\u1EA5u",
  "T\xFAi th\u1EC3 thao",
  "H\u1ED9p gi\xE0y",
  "Tr\u1EE5 b\xF3ng r\u1ED5 mini",
  "\u0110\xF4i gi\xE0y c\u1ED5 cao",
  "Ch\u1EADu l\xE1 xanh",
  "Gh\u1EBF thay \u0111\u1ED3",
  "B\xECnh n\u01B0\u1EDBc v\xE0 kh\u0103n",
  "H\u1ED9p qu\xE0 th\u1EAFt n\u01A1"
];

// nguon-goc/lib/goods.ts
var goods = [
  {
    id: "shirt-basic",
    name: "\xC1o kh\xE1n \u0111\xE0i",
    slot: "shirt",
    price: 0,
    tone: "#253953",
    shape: "shirt"
  },
  {
    id: "shirt-away",
    name: "\xC1o s\xE2n kh\xE1ch",
    slot: "shirt",
    price: 500,
    tone: "#f2dfb4",
    shape: "shirt"
  },
  {
    id: "shirt-coral",
    name: "\xC1o s\u1ED1 12",
    slot: "shirt",
    price: 1200,
    tone: "#e35336",
    shape: "shirt"
  },
  {
    id: "scarf-red",
    name: "Kh\u0103n c\u1ED5 \u0111\u1ED9ng \u0111\u1ECF",
    slot: "scarf",
    price: 800,
    tone: "#b9283e",
    shape: "scarf"
  },
  {
    id: "scarf-blue",
    name: "Kh\u0103n kh\xE1n \u0111\xE0i xanh",
    slot: "scarf",
    price: 800,
    tone: "#258ed0",
    shape: "scarf"
  },
  {
    id: "cap-navy",
    name: "M\u0169 s\xE2n c\u1ECF",
    slot: "head",
    price: 600,
    tone: "#445b80",
    shape: "cap"
  },
  {
    id: "frame-launch",
    name: "Khung Khai m\u1EA1c",
    slot: "frame",
    price: 1500,
    tone: "#ff653c",
    shape: "frame"
  },
  {
    id: "frame-foil",
    name: "Khung \xE9p b\u1EA1c",
    slot: "frame",
    price: 2500,
    tone: "#7f91aa",
    shape: "frame"
  },
  {
    id: "room-night",
    name: "Ph\xF2ng \u0110\xEAm c\xFAp",
    slot: "room",
    price: 3500,
    tone: "#283963",
    shape: "room"
  },
  {
    id: "wall-pennant",
    name: "C\u1EDD tam gi\xE1c",
    slot: "wall",
    price: 700,
    tone: "#c0563f",
    shape: "flag"
  },
  {
    id: "wall-poster",
    name: "Poster ng\xE0y \u0111\u1EA5u",
    slot: "wall",
    price: 1e3,
    tone: "#39937c",
    shape: "poster"
  }
];
var formations = {
  "4-3-3": [1, 4, 3, 3],
  "4-2-3-1": [1, 4, 2, 3, 1],
  "4-4-2": [1, 4, 4, 2],
  "3-5-2": [1, 3, 5, 2],
  "3-4-3": [1, 3, 4, 3],
  "4-1-2-1-2": [1, 4, 1, 2, 1, 2]
};
var dailyTasks = [
  { id: "login", label: "Gh\xE9 C\u1EA3m. h\xF4m nay", buns: 100, xp: 10 },
  { id: "match", label: "Tham gia m\u1ED9t tr\u1EADn C\u1EA3m", buns: 100, xp: 20 },
  { id: "quiz", label: "Tr\u1EA3 l\u1EDDi \u0111\xFAng m\u1ED9t c\xE2u h\u1ECFi th\u1EC3 thao", buns: 100, xp: 20 },
  { id: "discover", label: "\u0110\u1ECDc h\u1ED3 s\u01A1 m\u1ED9t c\u1EA7u th\u1EE7", buns: 100, xp: 10 },
  { id: "all", label: "Ho\xE0n th\xE0nh c\u1EA3 b\u1ED1n nhi\u1EC7m v\u1EE5", buns: 200, xp: 50 }
];
var weeklyTasks = [
  { id: "visits", label: "Gh\xE9 C\u1EA3m. trong 5 ng\xE0y", goal: 5, buns: 500, xp: 50 },
  {
    id: "tasks",
    label: "Nh\u1EADn th\u01B0\u1EDFng 20 nhi\u1EC7m v\u1EE5 ng\xE0y",
    goal: 20,
    buns: 1e3,
    xp: 100
  },
  {
    id: "quizzes",
    label: "Ho\xE0n th\xE0nh 5 l\u01B0\u1EE3t \u0111\u1ED1 vui",
    goal: 5,
    buns: 500,
    xp: 50
  },
  { id: "clubs", label: "Kh\xE1m ph\xE1 th\u1EBB c\u1EE7a 3 CLB", goal: 3, buns: 500, xp: 50 },
  {
    id: "journey",
    label: "Ho\xE0n th\xE0nh m\u1ED9t ch\u1EB7ng h\xE0nh tr\xECnh CLB",
    goal: 1,
    buns: 500,
    xp: 50
  }
];
var fanTitle = (xp) => {
  const lv = Math.min(100, 1 + Math.floor(xp / 100));
  return {
    level: lv,
    name: [
      "T\xE2n binh",
      "C\u1ED5 \u0111\u1ED9ng vi\xEAn",
      "Fan nhi\u1EC7t th\xE0nh",
      "Fan c\u1EE9ng",
      "Nh\xE0 s\u01B0u t\u1EADp",
      "Chuy\xEAn gia th\u1EC3 thao",
      "B\u1EADc th\u1EA7y s\u01B0u t\u1EADp",
      "\u0110\u1EA1i s\u1EE9 th\u1EC3 thao",
      "Huy\u1EC1n tho\u1EA1i kh\xE1n \u0111\xE0i",
      "Bi\u1EC3u t\u01B0\u1EE3ng",
      "The Ultimate Fan"
    ][Math.floor(lv / 10)]
  };
};

// nguon-goc/lib/fan.ts
var teams = fan_teams_default;
var boxNames = [
  "Locker Box",
  "Sneaker Box",
  "Style Box",
  "Fan Room Box",
  "Trophy Case",
  "Stadium Chest",
  "Event Chest",
  "Welcome Box"
];
var labels = {
  face: "Khu\xF4n m\u1EB7t",
  hair: "Ki\u1EC3u t\xF3c",
  hat: "M\u0169 & b\u0103ng \u0111\xF4",
  eyes: "K\xEDnh",
  mask: "Kh\u1EA9u trang & m\u1EB7t n\u1EA1",
  shirt: "\xC1o",
  shorts: "Qu\u1EA7n",
  socks: "T\u1EA5t",
  shoe: "Gi\xE0y",
  badge: "Logo CLB",
  flag: "C\u1EDD m\xF9a th\u1EBB",
  art: "Tranh & \u0111\xE8n LED",
  rug: "Th\u1EA3m",
  ground: "S\xE2n v\u1EADn \u0111\u1ED9ng",
  floor: "\u0110\u1ED3 \u0111\u1EB7t s\xE0n",
  trophy: "K\u1EC7 th\xE0nh t\xEDch"
};
var wear = [
  "face",
  "hair",
  "hat",
  "eyes",
  "mask",
  "shirt",
  "shorts",
  "socks",
  "shoe"
];
var slotGroups = {
  wall: ["wall1", "wall2", "wall3", "wall4", "wall5", "wall6"],
  trophy: ["trophy1", "trophy2", "trophy3", "trophy4"],
  floor: ["floor1", "floor2", "floor3"],
  rug: ["rug"],
  ground: ["ground"],
  card: ["card1", "card2", "card3", "card4", "card5"]
};
var interior = Object.values(slotGroups).flat();
var area = (slot) => slot.replace(/\d+$/, "");
function slotGroup(k) {
  return ["badge", "flag", "art"].includes(k) ? "wall" : k;
}
var shoes = [
  "S\xE2n c\u1ECF \xB7 Than ch\xEC",
  "S\xE2n c\u1ECF \xB7 Tuy\u1EBFt tr\u1EAFng",
  "Tia ch\u1EDBp cam",
  "B\u1EA1c \xE1nh kim",
  "C\u1ECF non",
  "H\u1ED3ng \u0111\xE0o",
  "Bi\u1EC3n s\xE2u",
  "Xanh b\u1EA1c h\xE0",
  "\u0110\u1ECF t\u1ED1c \u0111\u1ED9",
  "\u0110inh v\xE0ng",
  "C\u1ED5 cao \xB7 Ho\xE0ng gia",
  "C\u1ED5 cao \xB7 Chicago",
  "C\u1ED5 cao \xB7 San h\xF4",
  "C\u1ED5 cao \xB7 S\xF3ng xanh",
  "C\u1ED5 cao \xB7 T\xEDm kh\xF3i",
  "S\xE2n g\u1ED7 \xB7 Tr\u1EAFng kem",
  "S\xE2n g\u1ED7 \xB7 H\u1ED5 ph\xE1ch",
  "S\xE2n g\u1ED7 \xB7 Xanh r\xEAu",
  "S\xE2n g\u1ED7 \xB7 \u0110\xEAm \u0111en",
  "S\xE2n g\u1ED7 \xB7 B\u0103ng gi\xE1"
];
var grounds = [
  "Emirates",
  "Etihad",
  "Old Trafford",
  "Anfield",
  "Santiago Bernab\xE9u",
  "Camp Nou",
  "Allianz Arena",
  "San Siro",
  "Parc des Princes",
  "Wembley",
  "Crypto.com Arena",
  "Madison Square Garden"
];
var flags = [
  "EPL 2023/24",
  "C1 2026/27",
  "EPL 2026/27",
  "NBA 2026/27"
];
var arrays = {
  face: faceNames,
  hair: hairNames,
  hat: hatNames,
  eyes: accessoryNames.slice(0, 8),
  mask: accessoryNames.slice(8),
  shoe: shoes,
  flag: flags,
  art: [
    "Ch\u1EEF k\xFD LED",
    "S\u1ED1 \xE1o neon",
    "B\u1EA3ng t\xEAn LED",
    "Tranh s\xE2n c\u1ECF",
    "B\u1EA3ng chi\u1EBFn thu\u1EADt",
    "\xC1o treo t\u01B0\u1EDDng"
  ],
  ground: grounds,
  trophy: trophyNames,
  floor: floorNames
};
var categories = {
  shirt: 0,
  shorts: 0,
  socks: 0,
  shoe: 1,
  face: 2,
  hair: 2,
  hat: 2,
  eyes: 2,
  mask: 2,
  badge: 3,
  art: 3,
  floor: 3,
  trophy: 4,
  ground: 5,
  rug: 5,
  flag: 6
};
var english = {
  shirt: "Shirt",
  shorts: "Short",
  socks: "Socks",
  badge: "Logo",
  rug: "Rug"
};
var designs = [];
for (const t of teams) {
  for (const kind of ["shirt", "shorts", "socks", "badge", "rug"]) {
    const home = wear.includes(kind);
    designs.push({
      base: kind + "-" + t.badge,
      name: labels[kind] + " " + t.name,
      kind,
      team: t,
      idx: 0,
      box: categories[kind],
      tag: english[kind] + " / " + t.name + " 26-27" + (home ? " / Home" : "")
    });
  }
}
for (const [key, items] of Object.entries(arrays)) {
  const kind = key;
  items.forEach(
    (name, i) => designs.push({
      base: key + "-" + i,
      name,
      idx: key === "mask" ? i + 8 : i,
      kind,
      box: categories[kind],
      tag: labels[kind] + " / " + name
    })
  );
}
var edition = (d, tier) => ({
  ...d,
  id: "fr-" + d.base + "-" + tier,
  tier
});
var pieces = /* @__PURE__ */ new Map();
for (const d of designs)
  for (let i = 0; i < 5; i++) {
    const p = edition(d, i);
    pieces.set(p.id, p);
  }
var piece = (id) => id ? pieces.get(id) : void 0;
var boxHas = (d, box) => box === 7 ? [0, 1, 2, 3, 5].includes(d.box) : d.box === box;
function popularity(t) {
  return !t ? 0 : /^(Arsenal|Barcelona|Real Madrid|Liverpool|Manchester United|Manchester City|Bayern München|Paris Saint-Germain|Los Angeles Lakers|Boston Celtics|Golden State Warriors|Juventus|Inter|Milan|Chelsea)$/.test(
    t.name
  ) ? 2 : /^(Tottenham Hotspur|Borussia Dortmund|Atlético Madrid|Marseille|Roma|Napoli|Chicago Bulls|Denver Nuggets|New York Knicks|San Antonio Spurs|Oklahoma City Thunder|Philadelphia 76ers|Miami Heat)$/.test(
    t.name
  ) ? 1 : 0;
}
var chestRates = [9e3, 800, 170, 28, 2];
var printable = (s) => s.normalize("NFC").trim().replace(/\s+/g, " ");
var kitKey = ["print", "number", "pose"];
var homeKey = ["sign", "neon", "season"];
var allKeys = [...wear, ...interior, ...kitKey, ...homeKey, "scarf"];
var defaults = {
  number: "10",
  pose: "0",
  print: "C\u1EA2M",
  sign: "C\u1EA3m.",
  neon: "#ffbd67",
  season: "0"
};
var presetKeys = (slot) => slot.startsWith("kit") ? [...wear, ...kitKey, "scarf"] : [...interior, ...homeKey];
var pinLook = (ids) => Object.fromEntries(ids.slice(0, 5).map((id, i) => ["card" + (i + 1), id]));
var legacySlots = {
  shirt: "shirt",
  head: "hat",
  room: "ground",
  wall: "wall1",
  scarf: "scarf"
};
function startingLook(equip, pins) {
  const look = { ...defaults, ...pinLook(pins) };
  for (const [k, v] of Object.entries(equip))
    if (legacySlots[k] && goods.some((g) => g.id === v))
      look[legacySlots[k]] = v;
  return look;
}

// nguon-goc/lib/fan-server.ts
var pools = boxNames.map((_, b) => designs.filter((d) => boxHas(d, b)));
function sample(max) {
  const r = new Uint32Array(1);
  const bound = 4294967296 - 4294967296 % max;
  do {
    crypto.getRandomValues(r);
  } while (r[0] >= bound);
  return r[0] % max;
}
function chestTier(value) {
  for (let i = 0; i < chestRates.length; i++) {
    if (value < chestRates[i]) return i;
    value -= chestRates[i];
  }
  throw Error("Invalid chest draw");
}
function gift(b) {
  const candidates = pools[b];
  let d;
  do {
    d = candidates[sample(candidates.length)];
  } while (sample(4) >= [4, 2, 1][popularity(d.team)]);
  return edition(d, chestTier(sample(1e4))).id;
}
async function ensureCases(db, now, uid) {
  const one = uid !== void 0;
  const sql = `SELECT player FROM cam_members m WHERE ${one ? "m.player=? AND" : ""} (SELECT count(*) FROM cam_chests c WHERE c.player=m.player AND c.code LIKE 'gift15/%')<8 LIMIT 50`;
  const q = db.prepare(sql);
  const rows = (await (one ? q.bind(uid) : q).all()).results;
  if (!rows.length) return;
  const payload = rows.flatMap(
    ({ player }) => boxNames.map((_, b) => [player, "gift15/" + b, b])
  );
  await db.prepare(
    `INSERT OR IGNORE INTO cam_chests(player,code,box,item,received) SELECT json_extract(value,'$[0]'),json_extract(value,'$[1]'),json_extract(value,'$[2]'),'',?2 FROM json_each(?1)`
  ).bind(JSON.stringify(payload), now).run();
  if (!one && rows.length === 50) await ensureCases(db, now);
}
function decorLots() {
  const seen = /* @__PURE__ */ new Set(), result = [];
  for (const kinds of [
    ["shirt", "shorts", "socks"],
    ["face", "hat", "hair", "mask", "eyes", "shoe"],
    ["trophy", "floor", "badge", "art", "rug", "flag", "ground"]
  ]) {
    const group = designs.filter((d) => kinds.includes(d.kind));
    while (true) {
      const d = group[sample(group.length)];
      if (seen.has(d.base)) continue;
      seen.add(d.base);
      const quality = sample(1e3 * (1 + popularity(d.team)));
      result.push(
        edition(
          d,
          quality < 5 ? 4 : quality < 40 ? 3 : quality < 160 ? 2 : quality < 460 ? 1 : 0
        ).id
      );
      if (result.length % 3 === 0) break;
    }
  }
  return result;
}
function readStudio(rows, chests, equip, pins) {
  const current = rows.find((r) => r.slot === "active");
  return {
    chests,
    look: current ? JSON.parse(current.layout) : startingLook(equip, pins),
    revision: current?.revision || 0,
    presets: Object.fromEntries(
      rows.filter((r) => r.slot !== "active").map((r) => [r.slot, JSON.parse(r.layout)])
    )
  };
}
async function studioAction(db, uid, b, now, fail2) {
  const q = (s, ...v) => db.prepare(s).bind(...v);
  if (b.action === "openChest") {
    const code = typeof b.code === "string" ? b.code : "";
    const held = await q(
      "SELECT box,item FROM cam_chests WHERE player=? AND code=? AND opened IS NULL",
      uid,
      code
    ).first();
    if (!held) return fail2("R\u01B0\u01A1ng n\xE0y \u0111\xE3 m\u1EDF ho\u1EB7c kh\xF4ng c\xF3 trong t\xFAi \u0111\u1ED3.");
    const item = held.item || gift(held.box);
    const actual = piece(item);
    if (!actual || !boxHas(actual, held.box))
      return fail2("Ch\u01B0a \u0111\u1ECDc \u0111\u01B0\u1EE3c v\u1EADt ph\u1EA9m trong r\u01B0\u01A1ng.");
    const token3 = crypto.randomUUID();
    const r2 = await db.batch([
      q(
        `UPDATE cam_chests SET opened=?3,receipt=?4,item=?5,
           duplicate=EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?5)
         WHERE player=?1 AND code=?2 AND opened IS NULL AND box=?6 AND item=?7`,
        uid,
        code,
        now,
        token3,
        item,
        held.box,
        held.item
      ),
      q(
        `INSERT INTO cam_items(player,item,kind,source,stamp)
           SELECT player,item,'gear',CASE WHEN code LIKE 'match/%' THEN 'R\u01B0\u01A1ng C\u1EA3m. b\xF3ng' ELSE 'R\u01B0\u01A1ng v\u1EADt ph\u1EA9m' END,opened
           FROM cam_chests WHERE receipt=? AND duplicate=0`,
        token3
      )
    ]);
    if (!r2[0].meta.changes)
      return fail2("R\u01B0\u01A1ng n\xE0y \u0111\xE3 m\u1EDF ho\u1EB7c kh\xF4ng c\xF3 trong t\xFAi \u0111\u1ED3.");
    return "\u0110\xE3 th\xEAm v\u1EADt ph\u1EA9m v\xE0o kho.";
  }
  if (b.action !== "saveStudio") return fail2("Thao t\xE1c kh\xF4ng h\u1EE3p l\u1EC7.");
  const slot = String(b.slot);
  if (!/^(active|kit[1-5]|room[1-3])$/.test(slot) || !b.look || typeof b.look !== "object" || Array.isArray(b.look))
    return fail2("B\u1ED1 c\u1EE5c kh\xF4ng h\u1EE3p l\u1EC7.");
  const keys = slot === "active" ? allKeys : presetKeys(slot);
  const owned = new Map(
    (await q("SELECT item,kind FROM cam_items WHERE player=?", uid).all()).results.map((r2) => [r2.item, r2.kind])
  );
  const output = {}, used = /* @__PURE__ */ new Set();
  for (const [k, v] of Object.entries(b.look)) {
    if (!keys.includes(k) || typeof v !== "string")
      return fail2("V\u1ECB tr\xED kh\xF4ng h\u1EE3p l\u1EC7.");
    if (!v) continue;
    if (k === "print" || k === "sign") {
      if (!/^[\p{L}\p{N} .'’-]{1,16}$/u.test(printable(v)))
        return fail2("D\xF9ng t\u1ED1i \u0111a 16 k\xFD t\u1EF1 cho t\xEAn \xE1o v\xE0 ch\u1EEF LED.");
      output[k] = printable(v);
      continue;
    }
    if (k === "number" || k === "pose" || k === "neon" || k === "season") {
      const ok = k === "number" ? /^\d{1,2}$/ : k === "neon" ? /^#[0-9a-f]{6}$/i : k === "season" ? /^[0-4]$/ : /^[0-2]$/;
      if (!ok.test(v)) return fail2("T\xF9y ch\u1EC9nh ch\u01B0a h\u1EE3p l\u1EC7.");
      output[k] = v;
      continue;
    }
    if (!owned.has(v) || used.has(v))
      return fail2("Ch\u1EC9 d\xF9ng v\u1EADt ph\u1EA9m \u0111\xE3 s\u1EDF h\u1EEFu v\xE0 m\u1ED7i m\xF3n \u1EDF m\u1ED9t v\u1ECB tr\xED.");
    const p = piece(v), old = goods.find((g) => g.id === v);
    if (area(k) === "card" ? owned.get(v) !== "card" : owned.get(v) !== "gear" || !(p ? slotGroup(p.kind) === area(k) : old && legacySlots[old.slot] === k))
      return fail2("M\xF3n n\xE0y kh\xF4ng kh\u1EDBp v\u1EDBi \xF4 \u0111\xE3 ch\u1ECDn.");
    used.add(v);
    output[k] = v;
  }
  const revision = Number(b.revision);
  if (!Number.isSafeInteger(revision) || revision < 0)
    return fail2("T\u1EA3i l\u1EA1i ph\xF2ng \u0111\u1EC3 l\u01B0u.");
  const token2 = crypto.randomUUID();
  const saved = q(
    `INSERT INTO cam_studios(player,slot,layout,revision,last_write) VALUES(?1,?2,?3,1,?4) ON CONFLICT(player,slot) DO UPDATE SET layout=excluded.layout,revision=revision+1,last_write=excluded.last_write WHERE slot<>'active' OR revision=?5`,
    uid,
    slot,
    JSON.stringify(output),
    token2,
    revision
  );
  const list = [saved];
  if (slot === "active")
    list.push(
      q(
        `UPDATE cam_members SET pins=?1 WHERE player=?2 AND EXISTS(SELECT 1 FROM cam_studios WHERE player=?2 AND last_write=?3 AND slot='active')`,
        JSON.stringify(slotGroups.card.map((k) => output[k]).filter(Boolean)),
        uid,
        token2
      )
    );
  const r = await db.batch(list);
  if (!r[0].meta.changes)
    return fail2("Ph\xF2ng \u0111\xE3 \u0111\u1ED5i \u1EDF c\u1EEDa s\u1ED5 kh\xE1c. T\u1EA3i l\u1EA1i tr\u01B0\u1EDBc khi l\u01B0u.");
  return slot === "active" ? "\u0110\xE3 l\u01B0u Fan Room." : "\u0110\xE3 l\u01B0u b\u1ED9 ph\u1ED1i.";
}

// nguon-goc/lib/ucl-2026.ts
var uclTeams = [
  {
    id: "real-madrid",
    name: "Real Madrid",
    short: "RMA",
    color: "#363978",
    secondary: "#f9c369",
    rank: 1,
    points: 18,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50051--real-madrid/squad/",
    players: [
      {
        id: "ucl-2627-real-madrid-kylian-mbappe",
        name: "Kylian Mbapp\xE9",
        short: "Mbapp\xE9",
        country: "Ph\xE1p",
        position: "FW",
        number: 10,
        fact: "Mbapp\xE9 g\xF3p d\u1EA5u gi\xE0y v\xE0o 10 trong 22 b\xE0n c\u1EE7a Real Madrid. Anh c\xF2n t\u1EA1o ra 5 c\u01A1 h\u1ED9i l\u1EDBn cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250076574--kylian-mbappe/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076574.jpg",
        stats: {
          matches: 6,
          minutes: 537,
          goals: 8,
          assists: 2,
          rating: 8.68
        }
      },
      {
        id: "ucl-2627-real-madrid-jude-bellingham",
        name: "Jude Bellingham",
        short: "Bellingham",
        country: "Anh",
        position: "MF",
        number: 5,
        fact: "Ngo\xE0i 3 l\u1EA7n t\u1EF1 m\xECnh l\u1EADp c\xF4ng, Bellingham c\xF2n t\u1EA1o 8 c\u01A1 h\u1ED9i t\u1EEB tuy\u1EBFn gi\u1EEFa.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250128377--jude-bellingham/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250128377.jpg",
        stats: {
          matches: 6,
          minutes: 489,
          goals: 3,
          assists: 1,
          rating: 8.02
        }
      },
      {
        id: "ucl-2627-real-madrid-vinicius-junior",
        name: "Vin\xEDcius J\xFAnior",
        short: "Vini Jr.",
        country: "Brazil",
        position: "FW",
        number: 7,
        fact: "Vin\xEDcius c\xF3 4 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i trong 387 ph\xFAt thi \u0111\u1EA5u, trong \u0111\xF3 c\xF3 m\u1ED9t c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250121533--vinicius-junior/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250121533.jpg",
        stats: {
          matches: 5,
          minutes: 387,
          goals: 1,
          assists: 0,
          rating: 7.1
        }
      }
    ]
  },
  {
    id: "barcelona",
    name: "Barcelona",
    short: "BAR",
    color: "#233e97",
    secondary: "#bd1944",
    rank: 2,
    points: 15,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50080--barcelona/squad/",
    players: [
      {
        id: "ucl-2627-barcelona-lamine-yamal",
        name: "Lamine Yamal",
        short: "Yamal",
        country: "T\xE2y Ban Nha",
        position: "FW",
        number: 10,
        fact: "Yamal g\xF3p c\xF4ng v\xE0o 7 b\xE0n sau 4 l\u1EA7n ra s\xE2n. Trung b\xECnh m\u1ED7i 90 ph\xFAt, anh qua ng\u01B0\u1EDDi th\xE0nh c\xF4ng 4 l\u1EA7n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250176450--lamine-yamal/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250176450.jpg",
        stats: {
          matches: 4,
          minutes: 360,
          goals: 3,
          assists: 4,
          rating: 8.73
        }
      },
      {
        id: "ucl-2627-barcelona-raphinha",
        name: "Raphinha",
        short: "Raphinha",
        country: "Brazil",
        position: "FW",
        number: 11,
        fact: "C\u1EE9 61 ph\xFAt tr\xEAn s\xE2n, Raphinha l\u1EA1i c\xF3 m\u1ED9t b\xE0n th\u1EAFng. Anh c\u0169ng t\u1EA1o 10 c\u01A1 h\u1ED9i cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250112880--raphinha/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250112880.jpg",
        stats: {
          matches: 5,
          minutes: 305,
          goals: 5,
          assists: 0,
          rating: 7.99
        }
      },
      {
        id: "ucl-2627-barcelona-pedri",
        name: "Pedri",
        short: "Pedri",
        country: "T\xE2y Ban Nha",
        position: "MF",
        number: 8,
        fact: "Pedri t\u1EA1o 10 c\u01A1 h\u1ED9i sau 5 tr\u1EADn. M\u1ED9t n\u1EEDa trong s\u1ED1 \u0111\xF3 l\xE0 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250143693--pedri/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250143693.jpg",
        stats: {
          matches: 5,
          minutes: 310,
          goals: 0,
          assists: 1,
          rating: 7.25
        }
      }
    ]
  },
  {
    id: "paris",
    name: "Paris Saint-Germain",
    short: "PSG",
    color: "#112351",
    secondary: "#db2741",
    rank: 3,
    points: 14,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52747--paris/squad/",
    players: [
      {
        id: "ucl-2627-paris-ousmane-dembele",
        name: "Ousmane Demb\xE9l\xE9",
        short: "Demb\xE9l\xE9",
        country: "Ph\xE1p",
        position: "FW",
        number: 10,
        fact: "Ch\u1EC9 c\u1EA7n 265 ph\xFAt, Demb\xE9l\xE9 \u0111\xE3 tr\u1EF1c ti\u1EBFp ghi ho\u1EB7c ki\u1EBFn t\u1EA1o 7 b\xE0n cho PSG.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250066886--ousmane-dembele/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250066886.jpg",
        stats: {
          matches: 5,
          minutes: 265,
          goals: 4,
          assists: 3,
          rating: 7.87
        }
      },
      {
        id: "ucl-2627-paris-vitinha",
        name: "Vitinha",
        short: "Vitinha",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "MF",
        number: 17,
        fact: "Vitinha ho\xE0n th\xE0nh trung b\xECnh 82,8 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt. Anh c\xF2n t\u1EA1o ra 9 c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250101444--vitinha/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250101444.jpg",
        stats: {
          matches: 6,
          minutes: 524,
          goals: 2,
          assists: 2,
          rating: 7.96
        }
      },
      {
        id: "ucl-2627-paris-desire-doue",
        name: "D\xE9sir\xE9 Dou\xE9",
        short: "Dou\xE9",
        country: "Ph\xE1p",
        position: "FW",
        number: 14,
        fact: "Dou\xE9 g\xF3p d\u1EA5u gi\xE0y v\xE0o 5 b\xE0n ch\u1EC9 trong 218 ph\xFAt thi \u0111\u1EA5u. Anh t\u1EA1o 3 c\u01A1 h\u1ED9i l\u1EDBn cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250162177--desire-doue/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250162177.jpg",
        stats: {
          matches: 3,
          minutes: 218,
          goals: 3,
          assists: 2,
          rating: 8.77
        }
      }
    ]
  },
  {
    id: "como",
    name: "Como",
    short: "COM",
    color: "#1640ae",
    secondary: "#ded2ad",
    rank: 4,
    points: 13,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/79946--como/squad/",
    players: [
      {
        id: "ucl-2627-como-nico-paz",
        name: "Nico Paz",
        short: "Nico Paz",
        country: "Argentina",
        position: "MF",
        number: 10,
        fact: "Paz t\u1EA1o 11 c\u01A1 h\u1ED9i v\xE0 c\xF3 5 ki\u1EBFn t\u1EA1o. T\xEDnh th\xEAm 3 b\xE0n t\u1EF1 ghi, anh g\xF3p c\xF4ng v\xE0o 8 trong 20 b\xE0n c\u1EE7a Como.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250153621--nico-paz/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250153621.jpg",
        stats: {
          matches: 6,
          minutes: 498,
          goals: 3,
          assists: 5,
          rating: 8.37
        }
      },
      {
        id: "ucl-2627-como-tasos-douvikas",
        name: "Tasos Douvikas",
        short: "Douvikas",
        country: "Hy L\u1EA1p",
        position: "FW",
        number: 9,
        fact: "Trung phong ng\u01B0\u1EDDi Hy L\u1EA1p ghi 6 b\xE0n trong 366 ph\xFAt, trung b\xECnh 61 ph\xFAt cho m\u1ED9t b\xE0n th\u1EAFng.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250116683--tasos-douvikas/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250116683.jpg",
        stats: {
          matches: 6,
          minutes: 366,
          goals: 6,
          assists: 1,
          rating: 7.36
        }
      },
      {
        id: "ucl-2627-como-martin-baturina",
        name: "Martin Baturina",
        short: "Baturina",
        country: "Croatia",
        position: "MF",
        number: 20,
        fact: "Baturina v\u1EEBa c\xF3 2 b\xE0n v\u1EEBa c\xF3 2 ki\u1EBFn t\u1EA1o. Anh t\u1EA1o th\xEAm d\u1EA5u \u1EA5n \u1EDF tuy\u1EBFn gi\u1EEFa v\u1EDBi 9 l\u1EA7n m\u1EDF ra c\u01A1 h\u1ED9i d\u1EE9t \u0111i\u1EC3m.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250140940--martin-baturina/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250140940.jpg",
        stats: {
          matches: 6,
          minutes: 341,
          goals: 2,
          assists: 2,
          rating: 7.56
        }
      }
    ]
  },
  {
    id: "real-betis",
    name: "Real Betis",
    short: "BET",
    color: "#088243",
    secondary: "#d3e1cb",
    rank: 5,
    points: 13,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52265--real-betis/squad/",
    players: [
      {
        id: "ucl-2627-real-betis-isco",
        name: "Isco",
        short: "Isco",
        country: "T\xE2y Ban Nha",
        position: "MF",
        number: 22,
        fact: "Isco t\u1EA1o ra 18 c\u01A1 h\u1ED9i, trong \u0111\xF3 c\xF3 4 c\u01A1 h\u1ED9i l\u1EDBn. Anh c\u0169ng tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 4 b\xE0n c\u1EE7a Betis.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/150711837--isco/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/150711837.jpg",
        stats: {
          matches: 6,
          minutes: 409,
          goals: 2,
          assists: 2,
          rating: 7.72
        }
      },
      {
        id: "ucl-2627-real-betis-antony",
        name: "Antony",
        short: "Antony",
        country: "Brazil",
        position: "FW",
        number: 7,
        fact: "Antony c\xF3 15 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i trong 429 ph\xFAt tr\xEAn s\xE2n. Ba trong s\u1ED1 \u0111\xF3 l\xE0 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250144211--antony/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250144211.jpg",
        stats: {
          matches: 6,
          minutes: 429,
          goals: 0,
          assists: 1,
          rating: 7.36
        }
      },
      {
        id: "ucl-2627-real-betis-marc-bartra",
        name: "Marc Bartra",
        short: "Bartra",
        country: "T\xE2y Ban Nha",
        position: "DF",
        number: 5,
        fact: "Trung v\u1EC7 Bartra ghi 2 b\xE0n cho Betis ch\u1EC9 trong 3 l\u1EA7n ra s\xE2n, m\u1ED7i tr\u1EADn anh ch\u01A1i \u0111\u1EE7 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250010245--marc-bartra/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250010245.jpg",
        stats: {
          matches: 3,
          minutes: 270,
          goals: 2,
          assists: 0,
          rating: 7.92
        }
      }
    ]
  },
  {
    id: "b-dortmund",
    name: "Borussia Dortmund",
    short: "BVB",
    color: "#efb51b",
    secondary: "#0d1013",
    rank: 6,
    points: 13,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52758--b-dortmund/squad/",
    players: [
      {
        id: "ucl-2627-b-dortmund-serhou-guirassy",
        name: "Serhou Guirassy",
        short: "Guirassy",
        country: "Guinea",
        position: "FW",
        number: 9,
        fact: "Guirassy ghi m\u1ED9t n\u1EEDa s\u1ED1 b\xE0n c\u1EE7a Dortmund sau 6 l\u01B0\u1EE3t \u0111\u1EA5u. Anh c\u1EA7n trung b\xECnh 72 ph\xFAt cho m\u1ED7i b\xE0n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250080553--serhou-guirassy/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250080553.jpg",
        stats: {
          matches: 6,
          minutes: 360,
          goals: 5,
          assists: 0,
          rating: 7.32
        }
      },
      {
        id: "ucl-2627-b-dortmund-fabio-silva",
        name: "F\xE1bio Silva",
        short: "F\xE1bio Silva",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "FW",
        number: 21,
        fact: "F\xE1bio Silva c\xF3 3 \u0111\u01B0\u1EDDng ki\u1EBFn t\u1EA1o trong 347 ph\xFAt thi \u0111\u1EA5u. Anh c\xF2n t\u1EF1 m\xECnh ghi m\u1ED9t b\xE0n cho Dortmund.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250113350--fabio-silva/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250113350.jpg",
        stats: {
          matches: 6,
          minutes: 347,
          goals: 1,
          assists: 3,
          rating: 7.16
        }
      },
      {
        id: "ucl-2627-b-dortmund-gregor-kobel",
        name: "Gregor Kobel",
        short: "Kobel",
        country: "Th\u1EE5y S\u0129",
        position: "GK",
        number: 1,
        fact: "Kobel b\u1EAFt ch\xEDnh tr\u1ECDn 540 ph\xFAt v\xE0 c\u1EA3n ph\xE1 th\xE0nh c\xF4ng 18 c\xFA s\xFAt, trung b\xECnh 3 l\u1EA7n m\u1ED7i tr\u1EADn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250069832--gregor-kobel/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250069832.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.05,
          saves: 18,
          cleanSheets: 0
        }
      }
    ]
  },
  {
    id: "liverpool",
    name: "Liverpool",
    short: "LIV",
    color: "#a71935",
    secondary: "#f0cc85",
    rank: 7,
    points: 12,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/7889--liverpool/squad/",
    players: [
      {
        id: "ucl-2627-liverpool-florian-wirtz",
        name: "Florian Wirtz",
        short: "Wirtz",
        country: "\u0110\u1EE9c",
        position: "MF",
        number: 7,
        fact: "Wirtz c\xF3 14 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i trong 6 tr\u1EADn. Anh tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 4 b\xE0n c\u1EE7a Liverpool.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250139445--florian-wirtz/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250139445.jpg",
        stats: {
          matches: 6,
          minutes: 429,
          goals: 3,
          assists: 1,
          rating: 8.03
        }
      },
      {
        id: "ucl-2627-liverpool-alexander-isak",
        name: "Alexander Isak",
        short: "Isak",
        country: "Th\u1EE5y \u0110i\u1EC3n",
        position: "FW",
        number: 9,
        fact: "Trong 247 ph\xFAt, Isak ghi 3 b\xE0n v\xE0 ki\u1EBFn t\u1EA1o m\u1ED9t b\xE0n. Trung b\xECnh c\u1EE9 g\u1EA7n 62 ph\xFAt anh l\u1EA1i g\xF3p c\xF4ng v\xE0o m\u1ED9t b\xE0n th\u1EAFng.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250089868--alexander-isak/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250089868.jpg",
        stats: {
          matches: 5,
          minutes: 247,
          goals: 3,
          assists: 1,
          rating: 7.21
        }
      },
      {
        id: "ucl-2627-liverpool-alisson-becker",
        name: "Alisson Becker",
        short: "Alisson",
        country: "Brazil",
        position: "GK",
        number: 1,
        fact: "B\xEAn c\u1EA1nh 15 l\u1EA7n c\u1EE9u thua, Alisson c\xF2n tr\u1EF1c ti\u1EBFp ki\u1EBFn t\u1EA1o m\u1ED9t b\xE0n cho Liverpool.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250099867--alisson-becker/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250099867.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 1,
          rating: 6.61,
          saves: 15,
          cleanSheets: 1
        }
      }
    ]
  },
  {
    id: "sporting-cp",
    name: "Sporting CP",
    short: "SCP",
    color: "#00855a",
    secondary: "#fff4dc",
    rank: 8,
    points: 11,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50149--sporting-cp/squad/",
    players: [
      {
        id: "ucl-2627-sporting-cp-luis-suarez",
        name: "Luis Su\xE1rez",
        short: "Su\xE1rez",
        country: "Colombia",
        position: "FW",
        number: 97,
        fact: "Ti\u1EC1n \u0111\u1EA1o ng\u01B0\u1EDDi Colombia ghi 6 trong 10 b\xE0n c\u1EE7a Sporting CP. Anh c\u0169ng t\u1EA1o ra 2 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250147458--luis-suarez/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250147458.jpg",
        stats: {
          matches: 6,
          minutes: 510,
          goals: 6,
          assists: 0,
          rating: 7.85
        }
      },
      {
        id: "ucl-2627-sporting-cp-goncalo-inacio",
        name: "Gon\xE7alo In\xE1cio",
        short: "In\xE1cio",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "DF",
        number: 25,
        fact: "In\xE1cio ch\u01A1i \u0111\u1EE7 540 ph\xFAt \u1EDF h\xE0ng th\u1EE7 v\xE0 ho\xE0n th\xE0nh trung b\xECnh 52,8 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250136464--goncalo-inacio/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250136464.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.01
        }
      },
      {
        id: "ucl-2627-sporting-cp-geny-catamo",
        name: "Geny Catamo",
        short: "Catamo",
        country: "Mozambique",
        position: "FW",
        number: 10,
        fact: "Catamo t\u1EA1o 6 c\u01A1 h\u1ED9i v\xE0 c\xF3 trung b\xECnh 2,2 pha qua ng\u01B0\u1EDDi th\xE0nh c\xF4ng m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250145845--geny-catamo/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250145845.jpg",
        stats: {
          matches: 6,
          minutes: 401,
          goals: 1,
          assists: 0,
          rating: 7.16
        }
      }
    ]
  },
  {
    id: "arsenal",
    name: "Arsenal",
    short: "ARS",
    color: "#c52a39",
    secondary: "#f2c8aa",
    rank: 9,
    points: 11,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52280--arsenal/squad/",
    players: [
      {
        id: "ucl-2627-arsenal-viktor-gyokeres",
        name: "Viktor Gy\xF6keres",
        short: "Gy\xF6keres",
        country: "Th\u1EE5y \u0110i\u1EC3n",
        position: "FW",
        number: 14,
        fact: "Gy\xF6keres ghi ho\u1EB7c ki\u1EBFn t\u1EA1o 5 trong 11 b\xE0n c\u1EE7a Arsenal. Anh c\xF2n t\u1EA1o 8 c\u01A1 h\u1ED9i cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250105927--viktor-gyokeres/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250105927.jpg",
        stats: {
          matches: 6,
          minutes: 415,
          goals: 3,
          assists: 2,
          rating: 7.36
        }
      },
      {
        id: "ucl-2627-arsenal-bukayo-saka",
        name: "Bukayo Saka",
        short: "Saka",
        country: "Anh",
        position: "FW",
        number: 7,
        fact: "Sau 108 ph\xFAt tr\xEAn s\xE2n, Saka \u0111\xE3 c\xF3 c\u1EA3 b\xE0n th\u1EAFng l\u1EABn ki\u1EBFn t\u1EA1o. Anh qua ng\u01B0\u1EDDi th\xE0nh c\xF4ng 3,3 l\u1EA7n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250106939--bukayo-saka/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250106939.jpg",
        stats: {
          matches: 3,
          minutes: 108,
          goals: 1,
          assists: 1,
          rating: 7.31
        }
      },
      {
        id: "ucl-2627-arsenal-declan-rice",
        name: "Declan Rice",
        short: "Rice",
        country: "Anh",
        position: "MF",
        number: 41,
        fact: "Rice ch\u01A1i tr\u1ECDn 6 tr\u1EADn. Anh ho\xE0n th\xE0nh trung b\xECnh 75,5 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt v\xE0 t\u1EA1o 7 c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250083732--declan-rice/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250083732.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 1,
          rating: 7.83
        }
      }
    ]
  },
  {
    id: "aston-villa",
    name: "Aston Villa",
    short: "AVL",
    color: "#7b2441",
    secondary: "#90cafa",
    rank: 10,
    points: 10,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52683--aston-villa/squad/",
    players: [
      {
        id: "ucl-2627-aston-villa-nicolas-jackson",
        name: "Nicolas Jackson",
        short: "Jackson",
        country: "Senegal",
        position: "FW",
        number: 11,
        fact: "Jackson t\u1EF1 ghi 3 b\xE0n v\xE0 t\u1EA1o 9 c\u01A1 h\u1ED9i cho \u0111\u1ED3ng \u0111\u1ED9i. Trong s\u1ED1 \u0111\xF3 c\xF3 3 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250163689--nicolas-jackson/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250163689.jpg",
        stats: {
          matches: 6,
          minutes: 486,
          goals: 3,
          assists: 0,
          rating: 7.36
        }
      },
      {
        id: "ucl-2627-aston-villa-john-mcginn",
        name: "John McGinn",
        short: "McGinn",
        country: "Scotland",
        position: "MF",
        number: 7,
        fact: "McGinn t\u1EA1o 9 c\u01A1 h\u1ED9i qua 6 tr\u1EADn, trong \u0111\xF3 c\xF3 2 c\u01A1 h\u1ED9i l\u1EDBn. Anh c\u0169ng c\xF3 m\u1ED9t b\xE0n cho Aston Villa.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250058958--john-mcginn/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250058958.jpg",
        stats: {
          matches: 6,
          minutes: 494,
          goals: 1,
          assists: 0,
          rating: 7.27
        }
      },
      {
        id: "ucl-2627-aston-villa-zion-suzuki",
        name: "Zion Suzuki",
        short: "Suzuki",
        country: "Nh\u1EADt B\u1EA3n",
        position: "GK",
        number: 1,
        fact: "Suzuki c\xF3 17 l\u1EA7n c\u1EE9u thua v\xE0 m\u1ED9t tr\u1EADn gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi. T\u1EEB khung th\xE0nh, anh c\xF2n t\u1EA1o \u0111\u01B0\u1EE3c 2 c\u01A1 h\u1ED9i cho tuy\u1EBFn tr\xEAn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250218560--zion-suzuki/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250218560.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.03,
          saves: 17,
          cleanSheets: 1
        }
      }
    ]
  },
  {
    id: "man-city",
    name: "Manchester City",
    short: "MCI",
    color: "#68b2d5",
    secondary: "#143556",
    rank: 11,
    points: 10,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52919--man-city/squad/",
    players: [
      {
        id: "ucl-2627-man-city-erling-haaland",
        name: "Erling Haaland",
        short: "Haaland",
        country: "Na Uy",
        position: "FW",
        number: 9,
        fact: "Haaland c\xF3 6 b\xE0n trong 450 ph\xFAt thi \u0111\u1EA5u, trung b\xECnh c\u1EE9 75 ph\xFAt l\u1EA1i ghi m\u1ED9t b\xE0n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250103758--erling-haaland/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250103758.jpg",
        stats: {
          matches: 5,
          minutes: 450,
          goals: 6,
          assists: 0,
          rating: 7.99
        }
      },
      {
        id: "ucl-2627-man-city-phil-foden",
        name: "Phil Foden",
        short: "Foden",
        country: "Anh",
        position: "MF",
        number: 47,
        fact: "Foden g\xF3p c\xF4ng v\xE0o 4 b\xE0n ch\u1EC9 trong 229 ph\xFAt. Anh c\u0169ng c\xF3 5 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250101534--phil-foden/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250101534.jpg",
        stats: {
          matches: 3,
          minutes: 229,
          goals: 3,
          assists: 1,
          rating: 7.72
        }
      },
      {
        id: "ucl-2627-man-city-enzo-fernandez",
        name: "Enzo Fern\xE1ndez",
        short: "Enzo",
        country: "Argentina",
        position: "MF",
        number: 17,
        fact: "Enzo t\u1EA1o 13 c\u01A1 h\u1ED9i t\u1EEB tuy\u1EBFn gi\u1EEFa, trong \u0111\xF3 c\xF3 2 c\u01A1 h\u1ED9i l\u1EDBn. Anh c\xF3 c\u1EA3 b\xE0n th\u1EAFng l\u1EABn ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250174838--enzo-fernandez/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250174838.jpg",
        stats: {
          matches: 6,
          minutes: 463,
          goals: 1,
          assists: 1,
          rating: 7.37
        }
      }
    ]
  },
  {
    id: "galatasaray",
    name: "Galatasaray",
    short: "GAL",
    color: "#c0232f",
    secondary: "#f5aa00",
    rank: 12,
    points: 10,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50067--galatasaray/squad/",
    players: [
      {
        id: "ucl-2627-galatasaray-victor-osimhen",
        name: "Victor Osimhen",
        short: "Osimhen",
        country: "Nigeria",
        position: "FW",
        number: 45,
        fact: "Osimhen thi \u0111\u1EA5u 264 trong 270 ph\xFAt t\u1ED1i \u0111a \u1EDF 3 l\u1EA7n ra s\xE2n v\xE0 ghi m\u1ED9t b\xE0n cho Galatasaray.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250132987--victor-osimhen/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250132987.jpg",
        stats: {
          matches: 3,
          minutes: 264,
          goals: 1,
          assists: 0,
          rating: 6.95
        }
      },
      {
        id: "ucl-2627-galatasaray-aleksei-batrakov",
        name: "Aleksei Batrakov",
        short: "Batrakov",
        country: "Nga",
        position: "MF",
        number: 83,
        fact: "Batrakov c\xF3 4 b\xE0n v\xE0 2 ki\u1EBFn t\u1EA1o trong 436 ph\xFAt thi \u0111\u1EA5u. Anh c\u0169ng t\u1EA1o ra 9 c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250224345--aleksei-batrakov/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250224345.jpg",
        stats: {
          matches: 6,
          minutes: 436,
          goals: 4,
          assists: 2,
          rating: 7.83
        }
      },
      {
        id: "ucl-2627-galatasaray-baris-alper-yilmaz",
        name: "Bar\u0131\u015F Alper Y\u0131lmaz",
        short: "Y\u0131lmaz",
        country: "Th\u1ED5 Nh\u0129 K\u1EF3",
        position: "FW",
        number: 53,
        fact: "Y\u0131lmaz ghi 2 b\xE0n, ki\u1EBFn t\u1EA1o m\u1ED9t l\u1EA7n v\xE0 t\u1EA1o 6 c\u01A1 h\u1ED9i trong 6 l\u01B0\u1EE3t \u0111\u1EA5u.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250158929--baris-alper-yilmaz/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250158929.jpg",
        stats: {
          matches: 6,
          minutes: 479,
          goals: 2,
          assists: 1,
          rating: 6.97
        }
      }
    ]
  },
  {
    id: "inter",
    name: "Inter",
    short: "INT",
    color: "#193a8d",
    secondary: "#0b1222",
    rank: 13,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50138--inter/squad/",
    players: [
      {
        id: "ucl-2627-inter-lautaro-martinez",
        name: "Lautaro Mart\xEDnez",
        short: "Lautaro",
        country: "Argentina",
        position: "FW",
        number: 10,
        fact: "Lautaro ghi ho\u1EB7c ki\u1EBFn t\u1EA1o 5 b\xE0n trong 291 ph\xFAt tr\xEAn s\xE2n. Anh s\xFAt tr\xFAng \u0111\xEDch trung b\xECnh 2,2 l\u1EA7n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250118281--lautaro-martinez/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250118281.jpg",
        stats: {
          matches: 4,
          minutes: 291,
          goals: 3,
          assists: 2,
          rating: 7.8
        }
      },
      {
        id: "ucl-2627-inter-federico-dimarco",
        name: "Federico Dimarco",
        short: "Dimarco",
        country: "\xDD",
        position: "DF",
        number: 32,
        fact: "T\u1EEB h\xE0nh lang tr\xE1i, Dimarco t\u1EA1o ra 11 c\u01A1 h\u1ED9i, trong \u0111\xF3 c\xF3 3 c\u01A1 h\u1ED9i l\u1EDBn. Anh tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 3 b\xE0n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250056189--federico-dimarco/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250056189.jpg",
        stats: {
          matches: 5,
          minutes: 365,
          goals: 1,
          assists: 2,
          rating: 7.49
        }
      },
      {
        id: "ucl-2627-inter-nicolo-barella",
        name: "Nicol\xF2 Barella",
        short: "Barella",
        country: "\xDD",
        position: "MF",
        number: 23,
        fact: "Barella t\u1EA1o 16 c\u01A1 h\u1ED9i trong 6 tr\u1EADn. Anh c\xF3 m\u1ED9t \u0111\u01B0\u1EDDng ki\u1EBFn t\u1EA1o sau 481 ph\xFAt thi \u0111\u1EA5u.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250066739--nicolo-barella/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250066739.jpg",
        stats: {
          matches: 6,
          minutes: 481,
          goals: 0,
          assists: 1,
          rating: 7.43
        }
      }
    ]
  },
  {
    id: "porto",
    name: "FC Porto",
    short: "POR",
    color: "#1845ab",
    secondary: "#ffe3c2",
    rank: 14,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50064--porto/squad/",
    players: [
      {
        id: "ucl-2627-porto-gabriel-veiga",
        name: "Gabriel Veiga",
        short: "Veiga",
        country: "T\xE2y Ban Nha",
        position: "FW",
        number: 10,
        fact: "Veiga tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 3 b\xE0n c\u1EE7a Porto. Anh t\u1EA1o 9 c\u01A1 h\u1ED9i trong 445 ph\xFAt thi \u0111\u1EA5u.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250153874--gabriel-veiga/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250153874.jpg",
        stats: {
          matches: 6,
          minutes: 445,
          goals: 2,
          assists: 1,
          rating: 7.45
        }
      },
      {
        id: "ucl-2627-porto-pepe",
        name: "Pep\xEA",
        short: "Pep\xEA",
        country: "Brazil",
        position: "FW",
        number: 11,
        fact: "Pep\xEA c\xF3 m\u1ED9t b\xE0n v\xE0 m\u1ED9t \u0111\u01B0\u1EDDng ki\u1EBFn t\u1EA1o. Anh hi\u1EC7n di\u1EC7n tr\xEAn s\xE2n 518 trong 540 ph\xFAt c\u1EE7a Porto.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250159919--pepe/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250159919.jpg",
        stats: {
          matches: 6,
          minutes: 518,
          goals: 1,
          assists: 1,
          rating: 6.96
        }
      },
      {
        id: "ucl-2627-porto-diogo-costa",
        name: "Diogo Costa",
        short: "Diogo Costa",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "GK",
        number: 99,
        fact: "Diogo Costa th\u1EF1c hi\u1EC7n 31 pha c\u1EE9u thua trong 6 tr\u1EADn, trung b\xECnh h\u01A1n 5 l\u1EA7n m\u1ED7i tr\u1EADn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250076675--diogo-costa/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076675.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 7.58,
          saves: 31,
          cleanSheets: 1
        }
      }
    ]
  },
  {
    id: "club-brugge",
    name: "Club Brugge",
    short: "BRU",
    color: "#0886cb",
    secondary: "#141720",
    rank: 15,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50043--club-brugge/squad/",
    players: [
      {
        id: "ucl-2627-club-brugge-nicolo-tresoldi",
        name: "Nicol\xF2 Tresoldi",
        short: "Tresoldi",
        country: "\u0110\u1EE9c",
        position: "FW",
        number: 7,
        fact: "Tresoldi ghi 6 trong 12 b\xE0n c\u1EE7a Club Brugge sau 6 l\u01B0\u1EE3t. Anh m\u1EA5t trung b\xECnh 86 ph\xFAt cho m\u1ED7i b\xE0n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250181849--nicolo-tresoldi/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250181849.jpg",
        stats: {
          matches: 6,
          minutes: 516,
          goals: 6,
          assists: 0,
          rating: 7.76
        }
      },
      {
        id: "ucl-2627-club-brugge-carlos-forbs",
        name: "Carlos Forbs",
        short: "Forbs",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "FW",
        number: 9,
        fact: "Forbs t\u1EA1o ra 14 c\u01A1 h\u1ED9i v\xE0 c\xF3 3 ki\u1EBFn t\u1EA1o. Anh c\u0169ng t\u1EF1 ghi 2 b\xE0n cho Club Brugge.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250138957--carlos-forbs/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250138957.jpg",
        stats: {
          matches: 6,
          minutes: 529,
          goals: 2,
          assists: 3,
          rating: 7.91
        }
      },
      {
        id: "ucl-2627-club-brugge-hans-vanaken",
        name: "Hans Vanaken",
        short: "Vanaken",
        country: "B\u1EC9",
        position: "MF",
        number: 20,
        fact: "Vanaken ho\xE0n th\xE0nh trung b\xECnh 64,4 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt v\xE0 t\u1EA1o 11 c\u01A1 h\u1ED9i cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250064188--hans-vanaken/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250064188.jpg",
        stats: {
          matches: 6,
          minutes: 527,
          goals: 1,
          assists: 0,
          rating: 7.43
        }
      }
    ]
  },
  {
    id: "villarreal",
    name: "Villarreal",
    short: "VIL",
    color: "#f3d734",
    secondary: "#122153",
    rank: 16,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/70691--villarreal/squad/",
    players: [
      {
        id: "ucl-2627-villarreal-georges-mikautadze",
        name: "Georges Mikautadze",
        short: "Mikautadze",
        country: "Georgia",
        position: "FW",
        number: 9,
        fact: "Mikautadze g\xF3p c\xF4ng v\xE0o 5 b\xE0n sau 282 ph\xFAt. Trung b\xECnh ch\u1EC9 h\u01A1n 56 ph\xFAt anh l\u1EA1i ghi b\xE0n ho\u1EB7c ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250155025--georges-mikautadze/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250155025.jpg",
        stats: {
          matches: 6,
          minutes: 282,
          goals: 3,
          assists: 2,
          rating: 7.17
        }
      },
      {
        id: "ucl-2627-villarreal-ayoze-perez",
        name: "Ayoze P\xE9rez",
        short: "Ayoze",
        country: "T\xE2y Ban Nha",
        position: "FW",
        number: 22,
        fact: "Ayoze t\u1EA1o 10 c\u01A1 h\u1ED9i ch\u1EC9 trong 238 ph\xFAt. M\u1ED9t n\u1EEDa s\u1ED1 \u0111\xF3 l\xE0 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250075625--ayoze-perez/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250075625.jpg",
        stats: {
          matches: 5,
          minutes: 238,
          goals: 2,
          assists: 3,
          rating: 7.56
        }
      },
      {
        id: "ucl-2627-villarreal-santiago-mourino",
        name: "Santiago Mouri\xF1o",
        short: "Mouri\xF1o",
        country: "Uruguay",
        position: "DF",
        number: 15,
        fact: "T\u1EEB h\xE0ng th\u1EE7, Mouri\xF1o ghi 2 b\xE0n cho Villarreal v\xE0 c\xF3 th\xEAm 3 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250188006--santiago-mourino/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250188006.jpg",
        stats: {
          matches: 6,
          minutes: 452,
          goals: 2,
          assists: 0,
          rating: 6.76
        }
      }
    ]
  },
  {
    id: "fenerbahce",
    name: "Fenerbah\xE7e",
    short: "FEN",
    color: "#123559",
    secondary: "#ffe13a",
    rank: 17,
    points: 9,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52692--fenerbahce/squad/",
    players: [
      {
        id: "ucl-2627-fenerbahce-archie-brown",
        name: "Archie Brown",
        short: "Brown",
        country: "Anh",
        position: "DF",
        number: 3,
        fact: "Brown thi \u0111\u1EA5u \u0111\u1EE7 540 ph\xFAt \u1EDF v\xF2ng ph\xE2n h\u1EA1ng. H\u1EADu v\u1EC7 ng\u01B0\u1EDDi Anh tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 4 b\xE0n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250135831--archie-brown/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250135831.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 2,
          assists: 2,
          rating: 7.14
        }
      },
      {
        id: "ucl-2627-fenerbahce-mason-greenwood",
        name: "Mason Greenwood",
        short: "Greenwood",
        country: "Anh",
        position: "FW",
        number: 11,
        fact: "Greenwood t\u1EF1 ghi 3 b\xE0n v\xE0 c\xF3 m\u1ED9t ki\u1EBFn t\u1EA1o. Anh c\xF2n t\u1EA1o ra 10 c\u01A1 h\u1ED9i \u1EDF v\xF2ng ph\xE2n h\u1EA1ng.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250116767--mason-greenwood/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250116767.jpg",
        stats: {
          matches: 6,
          minutes: 495,
          goals: 3,
          assists: 1,
          rating: 7.6
        }
      },
      {
        id: "ucl-2627-fenerbahce-n-golo-kante",
        name: "N'Golo Kant\xE9",
        short: "Kant\xE9",
        country: "Ph\xE1p",
        position: "MF",
        number: 91,
        fact: "Kant\xE9 ch\u01A1i \u0111\u1EE7 90 ph\xFAt trong c\u1EA3 5 l\u1EA7n ra s\xE2n v\xE0 ho\xE0n th\xE0nh trung b\xECnh 32,6 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250097248--n-golo-kante/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250097248.jpg",
        stats: {
          matches: 5,
          minutes: 450,
          goals: 0,
          assists: 0,
          rating: 7.36
        }
      }
    ]
  },
  {
    id: "bayern-munchen",
    name: "Bayern M\xFCnchen",
    short: "BAY",
    color: "#ca233e",
    secondary: "#eadb8a",
    rank: 18,
    points: 8,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50037--bayern-munchen/squad/",
    players: [
      {
        id: "ucl-2627-bayern-munchen-harry-kane",
        name: "Harry Kane",
        short: "Kane",
        country: "Anh",
        position: "FW",
        number: 9,
        fact: "Kane g\xF3p c\xF4ng v\xE0o 7 b\xE0n trong 4 l\u1EA7n ra s\xE2n, g\u1ED3m 4 b\xE0n t\u1EF1 ghi v\xE0 3 ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250016833--harry-kane/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250016833.jpg",
        stats: {
          matches: 4,
          minutes: 360,
          goals: 4,
          assists: 3,
          rating: 8.47
        }
      },
      {
        id: "ucl-2627-bayern-munchen-michael-olise",
        name: "Michael Olise",
        short: "Olise",
        country: "Ph\xE1p",
        position: "MF",
        number: 17,
        fact: "Olise c\xF3 20 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i ch\u1EC9 trong 4 tr\u1EADn. Anh c\xF2n qua ng\u01B0\u1EDDi th\xE0nh c\xF4ng 5,5 l\u1EA7n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250171184--michael-olise/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250171184.jpg",
        stats: {
          matches: 4,
          minutes: 343,
          goals: 3,
          assists: 1,
          rating: 8.41
        }
      },
      {
        id: "ucl-2627-bayern-munchen-joshua-kimmich",
        name: "Joshua Kimmich",
        short: "Kimmich",
        country: "\u0110\u1EE9c",
        position: "MF",
        number: 6,
        fact: "Kimmich ho\xE0n th\xE0nh trung b\xECnh 93,5 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt. Anh t\u1EA1o 14 c\u01A1 h\u1ED9i v\xE0 c\xF3 2 ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250070417--joshua-kimmich/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250070417.jpg",
        stats: {
          matches: 5,
          minutes: 440,
          goals: 0,
          assists: 2,
          rating: 7.9
        }
      }
    ]
  },
  {
    id: "atleti",
    name: "Atl\xE9tico Madrid",
    short: "ATM",
    color: "#992442",
    secondary: "#173691",
    rank: 19,
    points: 8,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50124--atleti/squad/",
    players: [
      {
        id: "ucl-2627-atleti-julian-alvarez",
        name: "Juli\xE1n \xC1lvarez",
        short: "\xC1lvarez",
        country: "Argentina",
        position: "FW",
        number: 19,
        fact: "\xC1lvarez g\xF3p c\xF4ng v\xE0o 3 b\xE0n c\u1EE7a Atl\xE9tico v\xE0 t\u1EA1o th\xEAm 8 c\u01A1 h\u1ED9i d\u1EE9t \u0111i\u1EC3m cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250172668--julian-alvarez/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250172668.jpg",
        stats: {
          matches: 6,
          minutes: 461,
          goals: 2,
          assists: 1,
          rating: 7.09
        }
      },
      {
        id: "ucl-2627-atleti-marcos-llorente",
        name: "Marcos Llorente",
        short: "Llorente",
        country: "T\xE2y Ban Nha",
        position: "MF",
        number: 14,
        fact: "Llorente ch\u01A1i \u0111\u1EE7 540 ph\xFAt, ghi m\u1ED9t b\xE0n v\xE0 t\u1EA1o 3 c\u01A1 h\u1ED9i cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250079670--marcos-llorente/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250079670.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 7.42
        }
      },
      {
        id: "ucl-2627-atleti-jan-oblak",
        name: "Jan Oblak",
        short: "Oblak",
        country: "Slovenia",
        position: "GK",
        number: 13,
        fact: "Oblak gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi 2 tr\u1EADn v\xE0 c\xF3 17 pha c\u1EE9u thua. Anh ch\u1EC9 ph\u1EA3i v\xE0o l\u01B0\u1EDBi nh\u1EB7t b\xF3ng 6 l\u1EA7n.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250012069--jan-oblak/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250012069.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 0,
          assists: 0,
          rating: 6.87,
          saves: 17,
          cleanSheets: 2
        }
      }
    ]
  },
  {
    id: "man-utd",
    name: "Manchester United",
    short: "MUN",
    color: "#a6242c",
    secondary: "#f4c36b",
    rank: 20,
    points: 8,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/52682--man-utd/squad/",
    players: [
      {
        id: "ucl-2627-man-utd-bruno-fernandes",
        name: "Bruno Fernandes",
        short: "Bruno",
        country: "B\u1ED3 \u0110\xE0o Nha",
        position: "MF",
        number: 8,
        fact: "Bruno tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 5 b\xE0n c\u1EE7a United. Anh c\xF3 15 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i, trong \u0111\xF3 c\xF3 3 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250078886--bruno-fernandes/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250078886.jpg",
        stats: {
          matches: 6,
          minutes: 504,
          goals: 4,
          assists: 1,
          rating: 7.86
        }
      },
      {
        id: "ucl-2627-man-utd-matheus-cunha",
        name: "Matheus Cunha",
        short: "Cunha",
        country: "Brazil",
        position: "FW",
        number: 10,
        fact: "Cunha ghi 3 b\xE0n trong 310 ph\xFAt. Trung b\xECnh m\u1ED7i 90 ph\xFAt anh c\xF3 2 c\xFA s\xFAt tr\xFAng \u0111\xEDch.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250110943--matheus-cunha/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250110943.jpg",
        stats: {
          matches: 5,
          minutes: 310,
          goals: 3,
          assists: 0,
          rating: 7.29
        }
      },
      {
        id: "ucl-2627-man-utd-bryan-mbeumo",
        name: "Bryan Mbeumo",
        short: "Mbeumo",
        country: "Cameroon",
        position: "FW",
        number: 19,
        fact: "Mbeumo c\xF3 m\u1EB7t tr\xEAn s\xE2n 517 trong 540 ph\xFAt c\u1EE7a United. Anh t\u1EA1o 4 c\u01A1 h\u1ED9i v\xE0 c\xF3 m\u1ED9t ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250137260--bryan-mbeumo/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250137260.jpg",
        stats: {
          matches: 6,
          minutes: 517,
          goals: 0,
          assists: 1,
          rating: 6.93
        }
      }
    ]
  },
  {
    id: "napoli",
    name: "Napoli",
    short: "NAP",
    color: "#2389db",
    secondary: "#ceefff",
    rank: 25,
    points: 7,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50136--napoli/squad/",
    players: [
      {
        id: "ucl-2627-napoli-scott-mctominay",
        name: "Scott McTominay",
        short: "McTominay",
        country: "Scotland",
        position: "MF",
        number: 8,
        fact: "McTominay ghi 3 b\xE0n t\u1EEB tuy\u1EBFn gi\u1EEFa sau 5 tr\u1EADn v\xE0 c\xF3 th\xEAm 9 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250088240--scott-mctominay/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250088240.jpg",
        stats: {
          matches: 5,
          minutes: 420,
          goals: 3,
          assists: 0,
          rating: 7.5
        }
      },
      {
        id: "ucl-2627-napoli-kevin-de-bruyne",
        name: "Kevin De Bruyne",
        short: "De Bruyne",
        country: "B\u1EC9",
        position: "MF",
        number: 11,
        fact: "De Bruyne t\u1EA1o 15 c\u01A1 h\u1ED9i, trong \u0111\xF3 c\xF3 3 c\u01A1 h\u1ED9i l\u1EDBn. Anh c\u0169ng tr\u1EF1c ti\u1EBFp g\xF3p c\xF4ng v\xE0o 2 b\xE0n c\u1EE7a Napoli.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250008901--kevin-de-bruyne/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250008901.jpg",
        stats: {
          matches: 6,
          minutes: 524,
          goals: 1,
          assists: 1,
          rating: 7.26
        }
      },
      {
        id: "ucl-2627-napoli-rasmus-hojlund",
        name: "Rasmus H\xF8jlund",
        short: "H\xF8jlund",
        country: "\u0110an M\u1EA1ch",
        position: "FW",
        number: 19,
        fact: "H\xF8jlund ch\u01A1i 509 ph\xFAt trong 6 tr\u1EADn. Anh ghi 2 b\xE0n v\xE0 c\xF3 th\xEAm 3 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250130221--rasmus-hojlund/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250130221.jpg",
        stats: {
          matches: 6,
          minutes: 509,
          goals: 2,
          assists: 0,
          rating: 6.91
        }
      }
    ]
  },
  {
    id: "leipzig",
    name: "RB Leipzig",
    short: "RBL",
    color: "#d01c47",
    secondary: "#121f4c",
    rank: 26,
    points: 7,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/2603790--leipzig/squad/",
    players: [
      {
        id: "ucl-2627-leipzig-antonio-nusa",
        name: "Antonio Nusa",
        short: "Nusa",
        country: "Na Uy",
        position: "MF",
        number: 7,
        fact: "Nusa t\u1EA1o 11 c\u01A1 h\u1ED9i, ghi 3 b\xE0n v\xE0 c\xF3 trung b\xECnh 2,3 pha qua ng\u01B0\u1EDDi th\xE0nh c\xF4ng m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250163400--antonio-nusa/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250163400.jpg",
        stats: {
          matches: 6,
          minutes: 506,
          goals: 3,
          assists: 0,
          rating: 7.67
        }
      },
      {
        id: "ucl-2627-leipzig-christopher-nkunku",
        name: "Christopher Nkunku",
        short: "Nkunku",
        country: "Ph\xE1p",
        position: "MF",
        number: 28,
        fact: "Nkunku c\xF3 3 ki\u1EBFn t\u1EA1o trong 296 ph\xFAt. Anh c\u0169ng t\u1EA1o ra 3 c\u01A1 h\u1ED9i l\u1EDBn cho \u0111\u1ED3ng \u0111\u1ED9i.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250076654--christopher-nkunku/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250076654.jpg",
        stats: {
          matches: 6,
          minutes: 296,
          goals: 0,
          assists: 3,
          rating: 6.75
        }
      },
      {
        id: "ucl-2627-leipzig-david-raum",
        name: "David Raum",
        short: "Raum",
        country: "\u0110\u1EE9c",
        position: "DF",
        number: 22,
        fact: "Raum c\xF3 18 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i t\u1EEB h\xE0ng th\u1EE7, trong \u0111\xF3 5 l\u1EA7n \u0111\u1EB7t \u0111\u1ED3ng \u0111\u1ED9i v\xE0o c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250110361--david-raum/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250110361.jpg",
        stats: {
          matches: 6,
          minutes: 523,
          goals: 1,
          assists: 0,
          rating: 7.21
        }
      }
    ]
  },
  {
    id: "roma",
    name: "Roma",
    short: "ROM",
    color: "#862637",
    secondary: "#f4a433",
    rank: 29,
    points: 6,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50137--roma/squad/",
    players: [
      {
        id: "ucl-2627-roma-donyell-malen",
        name: "Donyell Malen",
        short: "Malen",
        country: "H\xE0 Lan",
        position: "FW",
        number: 14,
        fact: "Malen g\xF3p c\xF4ng v\xE0o 7 b\xE0n sau 427 ph\xFAt. C\u1EE9 61 ph\xFAt anh l\u1EA1i ghi b\xE0n ho\u1EB7c ki\u1EBFn t\u1EA1o.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250081555--donyell-malen/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250081555.jpg",
        stats: {
          matches: 6,
          minutes: 427,
          goals: 5,
          assists: 2,
          rating: 7.7
        }
      },
      {
        id: "ucl-2627-roma-matias-soule",
        name: "Mat\xEDas Soul\xE9",
        short: "Soul\xE9",
        country: "Argentina",
        position: "FW",
        number: 18,
        fact: "Soul\xE9 c\xF3 3 ki\u1EBFn t\u1EA1o t\u1EEB 9 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i. Anh c\u0169ng t\u1EF1 ghi m\u1ED9t b\xE0n cho Roma.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250140929--matias-soule/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250140929.jpg",
        stats: {
          matches: 6,
          minutes: 439,
          goals: 1,
          assists: 3,
          rating: 7.42
        }
      },
      {
        id: "ucl-2627-roma-mario-hermoso",
        name: "Mario Hermoso",
        short: "Hermoso",
        country: "T\xE2y Ban Nha",
        position: "DF",
        number: 22,
        fact: "Trung v\u1EC7 Hermoso ghi 2 b\xE0n sau 6 tr\u1EADn. Anh ho\xE0n th\xE0nh trung b\xECnh 57,3 \u0111\u01B0\u1EDDng chuy\u1EC1n m\u1ED7i 90 ph\xFAt.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250063940--mario-hermoso/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250063940.jpg",
        stats: {
          matches: 6,
          minutes: 504,
          goals: 2,
          assists: 0,
          rating: 7.81
        }
      }
    ]
  },
  {
    id: "psv",
    name: "PSV Eindhoven",
    short: "PSV",
    color: "#ed263c",
    secondary: "#ffe2bd",
    rank: 31,
    points: 5,
    squad: "https://www.uefa.com/uefachampionsleague/clubs/50062--psv/squad/",
    players: [
      {
        id: "ucl-2627-psv-sergino-dest",
        name: "Sergi\xF1o Dest",
        short: "Dest",
        country: "M\u1EF9",
        position: "DF",
        number: 8,
        fact: "Dest ch\u01A1i tr\u1ECDn 6 tr\u1EADn \u1EDF h\xE0ng th\u1EE7. Anh ghi m\u1ED9t b\xE0n v\xE0 c\xF3 6 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i cho PSV.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250112998--sergino-dest/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250112998.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 7
        }
      },
      {
        id: "ucl-2627-psv-guus-til",
        name: "Guus Til",
        short: "Til",
        country: "H\xE0 Lan",
        position: "MF",
        number: 20,
        fact: "Til t\u1EA1o 6 c\u01A1 h\u1ED9i, trong \u0111\xF3 c\xF3 m\u1ED9t c\u01A1 h\u1ED9i l\u1EDBn. Anh \u0111\xE1 \u0111\u1EE7 540 ph\xFAt \u1EDF tuy\u1EBFn gi\u1EEFa PSV.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/250099671--guus-til/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/250099671.jpg",
        stats: {
          matches: 6,
          minutes: 540,
          goals: 1,
          assists: 0,
          rating: 6.78
        }
      },
      {
        id: "ucl-2627-psv-ivan-perisic",
        name: "Ivan Peri\u0161i\u0107",
        short: "Peri\u0161i\u0107",
        country: "Croatia",
        position: "FW",
        number: 5,
        fact: "Peri\u0161i\u0107 c\xF3 12 \u0111\u01B0\u1EDDng chuy\u1EC1n t\u1EA1o c\u01A1 h\u1ED9i qua 6 tr\u1EADn. Ba trong s\u1ED1 \u0111\xF3 l\xE0 c\u01A1 h\u1ED9i l\u1EDBn.",
        source: "https://www.uefa.com/uefachampionsleague/clubs/players/103310--ivan-perisic/",
        portrait: "https://img.uefa.com/imgml/TP/players/1/2027/324x324/103310.jpg",
        stats: {
          matches: 6,
          minutes: 480,
          goals: 1,
          assists: 0,
          rating: 7.05
        }
      }
    ]
  }
];

// nguon-goc/lib/nba-2026-data.json
var nba_2026_data_default = [
  { abbr: "ATL", name: "Atlanta Hawks", east: true, slug: "hawks", team: 1610612737, color: "#b82336", trim: "#ffc942", roster: [
    { id: 1630552, slug: "jalen-johnson", first: "Jalen", last: "Johnson", shirt: "1", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 20.5, reb: 9.3, ast: 6.4 },
    { id: 1629638, slug: "nickeil-alexander-walker", first: "Nickeil", last: "Alexander-Walker", shirt: "7", pos: "G", cm: 196, country: "Canada", twoWay: false, pts: 20.3, reb: 3.4, ast: 2.9 },
    { id: 203468, slug: "cj-mccollum", first: "CJ", last: "McCollum", shirt: "3", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 14.5, reb: 3.1, ast: 3.9 },
    { id: 1630598, slug: "aaron-wiggins", first: "Aaron", last: "Wiggins", shirt: "2", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 14.1, reb: 3.3, ast: 2.3 },
    { id: 1630168, slug: "onyeka-okongwu", first: "Onyeka", last: "Okongwu", shirt: "17", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 13.8, reb: 8.1, ast: 2.6 },
    { id: 1630700, slug: "dyson-daniels", first: "Dyson", last: "Daniels", shirt: "5", pos: "G", cm: 201, country: "\xDAc", twoWay: false, pts: 9.8, reb: 8.1, ast: 5.6 },
    { id: 1629652, slug: "luguentz-dort", first: "Luguentz", last: "Dort", shirt: "0", pos: "G", cm: 193, country: "Canada", twoWay: false, pts: 9.8, reb: 3, ast: 1.3 },
    { id: 1630557, slug: "corey-kispert", first: "Corey", last: "Kispert", shirt: "24", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 9.1, reb: 2.6, ast: 1 },
    { id: 1643412, slug: "kingston-flemings", first: "Kingston", last: "Flemings", shirt: "4", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 6.9, reb: 2.9, ast: 4.4 },
    { id: 1629111, slug: "jock-landale", first: "Jock", last: "Landale", shirt: "31", pos: "C", cm: 211, country: "\xDAc", twoWay: false, pts: 6.3, reb: 4.4, ast: 1.5 },
    { id: 1643544, slug: "zuby-ejiofor", first: "Zuby", last: "Ejiofor", shirt: "20", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 4.6, reb: 3.2, ast: 1.4 },
    { id: 1642484, slug: "rayj-dennis", first: "RayJ", last: "Dennis", shirt: "00", pos: "G", cm: 185, country: "M\u1EF9", twoWay: true, pts: 4.2, reb: 2, ast: 2.4 },
    { id: 1642854, slug: "asa-newell", first: "Asa", last: "Newell", shirt: "14", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 3.6, reb: 2.6, ast: 1 },
    { id: 1627827, slug: "dorian-finney-smith", first: "Dorian", last: "Finney-Smith", shirt: "8", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 0.8, reb: 0.8, ast: 0.3 },
    { id: 1643539, slug: "henri-veesaar", first: "Henri", last: "Veesaar", shirt: "13", pos: "C", cm: 211, country: "Estonia", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1630592, slug: "jalen-wilson", first: "Jalen", last: "Wilson", shirt: "22", pos: "F", cm: 198, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1631243, slug: "mouhamed-gueye", first: "Mouhamed", last: "Gueye", shirt: "18", pos: "F", cm: 211, country: "Senegal", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1643572, slug: "rafael-castro", first: "Rafael", last: "Castro", shirt: "30", pos: "C", cm: 211, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "BOS", name: "Boston Celtics", east: true, slug: "celtics", team: 1610612738, color: "#006445", trim: "#71edb7", roster: [
    { id: 1628369, slug: "jayson-tatum", first: "Jayson", last: "Tatum", shirt: "0", pos: "F-G", cm: 203, country: "M\u1EF9", twoWay: false, pts: 26.3, reb: 7.2, ast: 6.7 },
    { id: 202331, slug: "paul-george", first: "Paul", last: "George", shirt: "13", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 18.6, reb: 5.3, ast: 3.9 },
    { id: 1630202, slug: "payton-pritchard", first: "Payton", last: "Pritchard", shirt: "11", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 13.7, reb: 2.9, ast: 4.2 },
    { id: 1628401, slug: "derrick-white", first: "Derrick", last: "White", shirt: "9", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 12.8, reb: 3.2, ast: 5 },
    { id: 1629674, slug: "neemias-queta", first: "Neemias", last: "Queta", shirt: "88", pos: "C", cm: 213, country: "B\u1ED3 \u0110\xE0o Nha", twoWay: false, pts: 10.5, reb: 7.3, ast: 1.9 },
    { id: 1630573, slug: "sam-hauser", first: "Sam", last: "Hauser", shirt: "30", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 7.6, reb: 3, ast: 1.1 },
    { id: 1631248, slug: "baylor-scheierman", first: "Baylor", last: "Scheierman", shirt: "55", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 5.8, reb: 3.6, ast: 1.4 },
    { id: 201144, slug: "mike-conley", first: "Mike", last: "Conley", shirt: "45", pos: "G", cm: 183, country: "M\u1EF9", twoWay: false, pts: 5.7, reb: 1.2, ast: 1.6 },
    { id: 1641775, slug: "jordan-walsh", first: "Jordan", last: "Walsh", shirt: "27", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 5.1, reb: 2.9, ast: 0.4 },
    { id: 1630568, slug: "luka-garza", first: "Luka", last: "Garza", shirt: "52", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 5.1, reb: 2.6, ast: 1.1 },
    { id: 1629011, slug: "mitchell-robinson", first: "Mitchell", last: "Robinson", shirt: "4", pos: "C-F", cm: 213, country: "M\u1EF9", twoWay: false, pts: 5, reb: 6, ast: 0.7 },
    { id: 1642864, slug: "hugo-gonzalez", first: "Hugo", last: "Gonz\xE1lez", shirt: "28", pos: "G", cm: 198, country: "T\xE2y Ban Nha", twoWay: false, pts: 4.1, reb: 2.5, ast: 0.8 },
    { id: 1643416, slug: "chris-cenac-jr", first: "Chris", last: "Cenac Jr.", shirt: "12", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 2.6, reb: 2.6, ast: 0.4 },
    { id: 1631199, slug: "ron-harper-jr", first: "Ron", last: "Harper Jr.", shirt: "8", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 2.5, reb: 0.5, ast: 0.3 },
    { id: 1642873, slug: "amari-williams", first: "Amari", last: "Williams", shirt: "77", pos: "F-C", cm: 211, country: "Anh", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1642269, slug: "devin-carter", first: "Devin", last: "Carter", shirt: "99", pos: "G", cm: 188, country: "M\u1EF9", twoWay: true, pts: 0, reb: 2, ast: 0.5 },
    { id: 1641759, slug: "dillon-mitchell", first: "Dillon", last: "Mitchell", shirt: "20", pos: "F", cm: 198, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0 }
  ] },
  { abbr: "BKN", name: "Brooklyn Nets", east: true, slug: "nets", team: 1610612751, color: "#262b3c", trim: "#e6ebff", roster: [
    { id: 203944, slug: "julius-randle", first: "Julius", last: "Randle", shirt: "30", pos: "F-C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 22.4, reb: 6, ast: 4.6 },
    { id: 1630530, slug: "trey-murphy-iii", first: "Trey", last: "Murphy III", shirt: "7", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 17.3, reb: 4.8, ast: 2.8 },
    { id: 1643414, slug: "mikel-brown-jr", first: "Mikel", last: "Brown Jr.", shirt: "0", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 13.6, reb: 2, ast: 3.7 },
    { id: 1642849, slug: "nolan-traore", first: "Nolan", last: "Traore", shirt: "10", pos: "G", cm: 193, country: "Ph\xE1p", twoWay: false, pts: 12.9, reb: 1.6, ast: 2.7 },
    { id: 1629673, slug: "jordan-poole", first: "Jordan", last: "Poole", shirt: "12", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 12.6, reb: 1.7, ast: 2.8 },
    { id: 1642874, slug: "danny-wolf", first: "Danny", last: "Wolf", shirt: "2", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 10.2, reb: 5.8, ast: 2.2 },
    { id: 1642856, slug: "egor-demin", first: "Egor", last: "D\xEBmin", shirt: "8", pos: "G", cm: 206, country: "Nga", twoWay: false, pts: 10.1, reb: 2.1, ast: 2.9 },
    { id: 1629021, slug: "moritz-wagner", first: "Moritz", last: "Wagner", shirt: "13", pos: "F-C", cm: 211, country: "\u0110\u1EE9c", twoWay: false, pts: 9.5, reb: 3.1, ast: 1.5 },
    { id: 1630549, slug: "dayron-sharpe", first: "Day'Ron", last: "Sharpe", shirt: "20", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 9, reb: 7.7, ast: 4 },
    { id: 1641730, slug: "noah-clowney", first: "Noah", last: "Clowney", shirt: "21", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 8.1, reb: 4, ast: 1.3 },
    { id: 1631165, slug: "keon-ellis", first: "Keon", last: "Ellis", shirt: "1", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 4.6, reb: 1.8, ast: 1.6 },
    { id: 1643052, slug: "chaney-johnson", first: "Chaney", last: "Johnson", shirt: "31", pos: "G-F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 4.1, reb: 2.5, ast: 0.9 },
    { id: 1642879, slug: "ben-saraf", first: "Ben", last: "Saraf", shirt: "77", pos: "G", cm: 196, country: "Israel", twoWay: false, pts: 3, reb: 1.5, ast: 1 },
    { id: 1641761, slug: "grant-nelson", first: "Grant", last: "Nelson", shirt: "16", pos: "F", cm: 208, country: "M\u1EF9", twoWay: true, pts: 2.4, reb: 3.5, ast: 2.3 },
    { id: 1631169, slug: "josh-minott", first: "Josh", last: "Minott", shirt: "00", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 2.4, reb: 1.2, ast: 0.3 },
    { id: 1642962, slug: "drake-powell", first: "Drake", last: "Powell", shirt: "4", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 2, reb: 0.8, ast: 1.2 },
    { id: 1643548, slug: "tyler-bilodeau", first: "Tyler", last: "Bilodeau", shirt: "34", pos: "F", cm: 203, country: "M\u1EF9", twoWay: true, pts: 1.5, reb: 1, ast: 0 },
    { id: 1643538, slug: "joshua-jefferson", first: "Joshua", last: "Jefferson", shirt: "9", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 0, reb: 0, ast: 0 }
  ] },
  { abbr: "CHA", name: "Charlotte Hornets", east: true, slug: "hornets", team: 1610612766, color: "#302269", trim: "#45dad5", roster: [
    { id: 1641706, slug: "brandon-miller", first: "Brandon", last: "Miller", shirt: "24", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 19.1, reb: 4.2, ast: 2.8 },
    { id: 1629675, slug: "naz-reid", first: "Naz", last: "Reid", shirt: "0", pos: "C-F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 18.1, reb: 8.2, ast: 2.3 },
    { id: 1629632, slug: "coby-white", first: "Coby", last: "White", shirt: "3", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 17.8, reb: 2.7, ast: 4.1 },
    { id: 1628960, slug: "grayson-allen", first: "Grayson", last: "Allen", shirt: "8", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 14.4, reb: 3.3, ast: 3.2 },
    { id: 1631217, slug: "moussa-diabate", first: "Moussa", last: "Diabat\xE9", shirt: "14", pos: "F", cm: 208, country: "Ph\xE1p", twoWay: false, pts: 10.5, reb: 10.4, ast: 2.4 },
    { id: 203471, slug: "dennis-schroder", first: "Dennis", last: "Schr\xF6der", shirt: "17", pos: "G", cm: 185, country: "\u0110\u1EE9c", twoWay: false, pts: 9.2, reb: 3.1, ast: 4.3 },
    { id: 1629684, slug: "grant-williams", first: "Grant", last: "Williams", shirt: "2", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 8.2, reb: 2.8, ast: 0.6 },
    { id: 1643515, slug: "christian-anderson", first: "Christian", last: "Anderson", shirt: "5", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 6.3, reb: 1.6, ast: 2.4 },
    { id: 1642883, slug: "sion-james", first: "Sion", last: "James", shirt: "4", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 5.1, reb: 3.7, ast: 2.5 },
    { id: 1626220, slug: "royce-oneale", first: "Royce", last: "O'Neale", shirt: "00", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 4.9, reb: 3.1, ast: 0.7 },
    { id: 1642275, slug: "tidjane-salaun", first: "Tidjane", last: "Sala\xFCn", shirt: "31", pos: "F", cm: 208, country: "Ph\xE1p", twoWay: false, pts: 4.7, reb: 3.1, ast: 0.2 },
    { id: 1641750, slug: "ryan-kalkbrenner", first: "Ryan", last: "Kalkbrenner", shirt: "11", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: 4.4, reb: 4.9, ast: 1.4 },
    { id: 1643419, slug: "hannes-steinbach", first: "Hannes", last: "Steinbach", shirt: "22", pos: "F", cm: 208, country: "\u0110\u1EE9c", twoWay: false, pts: 3.8, reb: 4.4, ast: 0.6 },
    { id: 1642851, slug: "kon-knueppel", first: "Kon", last: "Knueppel", shirt: "7", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 3, reb: 0, ast: 0 },
    { id: 1642862, slug: "liam-mcneeley", first: "Liam", last: "McNeeley", shirt: "33", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 2.8, reb: 1.3, ast: 0.5 },
    { id: 1643573, slug: "kylan-boswell", first: "Kylan", last: "Boswell", shirt: "18", pos: "G", cm: 185, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1642369, slug: "michael-ajayi", first: "Michael", last: "Ajayi", shirt: "10", pos: "G", cm: 201, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1641790, slug: "pj-hall", first: "PJ", last: "Hall", shirt: "16", pos: "C", cm: 206, country: "M\u1EF9", twoWay: true, pts: 0, reb: 1, ast: 1.5 }
  ] },
  { abbr: "CHI", name: "Chicago Bulls", east: true, slug: "bulls", team: 1610612741, color: "#bc082f", trim: "#ffa6ae", roster: [
    { id: 1626181, slug: "norman-powell", first: "Norman", last: "Powell", shirt: "24", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 20.4, reb: 2.7, ast: 2.4 },
    { id: 1643410, slug: "caleb-wilson", first: "Caleb", last: "Wilson", shirt: "8", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 18.9, reb: 6.2, ast: 1.9 },
    { id: 1641824, slug: "matas-buzelis", first: "Matas", last: "Buzelis", shirt: "14", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 15.8, reb: 4.7, ast: 2 },
    { id: 1630188, slug: "jalen-smith", first: "Jalen", last: "Smith", shirt: "25", pos: "F-C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 13.8, reb: 7.5, ast: 2.3 },
    { id: 1630200, slug: "tre-jones", first: "Tre", last: "Jones", shirt: "30", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 11.9, reb: 2.5, ast: 4.3 },
    { id: 1627741, slug: "buddy-hield", first: "Buddy", last: "Hield", shirt: "7", pos: "G", cm: 196, country: "Bahamas", twoWay: false, pts: 10.8, reb: 3.2, ast: 2 },
    { id: 1630581, slug: "josh-giddey", first: "Josh", last: "Giddey", shirt: "3", pos: "G", cm: 203, country: "\xDAc", twoWay: false, pts: 10.7, reb: 6.4, ast: 8.9 },
    { id: 1629651, slug: "nic-claxton", first: "Nic", last: "Claxton", shirt: "9", pos: "C", cm: 211, country: "M\u1EF9", twoWay: false, pts: 7.9, reb: 4.3, ast: 1.2 },
    { id: 1630171, slug: "isaac-okoro", first: "Isaac", last: "Okoro", shirt: "35", pos: "F-G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 7.1, reb: 2.7, ast: 1.8 },
    { id: 1641722, slug: "jordan-hawkins", first: "Jordan", last: "Hawkins", shirt: "15", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 6.4, reb: 1.4, ast: 1.2 },
    { id: 1630172, slug: "patrick-williams", first: "Patrick", last: "Williams", shirt: "44", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 6.2, reb: 2.8, ast: 1.4 },
    { id: 1643637, slug: "jaylin-sellers", first: "Jaylin", last: "Sellers", shirt: "22", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 6, reb: 0.8, ast: 1.9 },
    { id: 1642855, slug: "noa-essengue", first: "Noa", last: "Essengue", shirt: "2", pos: "F", cm: 206, country: "Ph\xE1p", twoWay: false, pts: 5.9, reb: 3, ast: 0.6 },
    { id: 1631159, slug: "leonard-miller", first: "Leonard", last: "Miller", shirt: "11", pos: "F", cm: 208, country: "Canada", twoWay: false, pts: 5.1, reb: 3.1, ast: 1.1 },
    { id: 1643517, slug: "dailyn-swain", first: "Dailyn", last: "Swain", shirt: "5", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 3.7, reb: 1.1, ast: 1.1 },
    { id: 1628380, slug: "zach-collins", first: "Zach", last: "Collins", shirt: "12", pos: "F-C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 3.6, reb: 2.3, ast: 1.1 },
    { id: 1643591, slug: "tobe-awaka", first: "Tobe", last: "Awaka", shirt: "19", pos: "F", cm: 203, country: "M\u1EF9", twoWay: true, pts: 2, reb: 5.3, ast: 0.8 }
  ] },
  { abbr: "CLE", name: "Cleveland Cavaliers", east: true, slug: "cavaliers", team: 1610612739, color: "#8f1538", trim: "#ffb645", roster: [
    { id: 1628378, slug: "donovan-mitchell", first: "Donovan", last: "Mitchell", shirt: "45", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 25.1, reb: 4.5, ast: 5.2 },
    { id: 201935, slug: "james-harden", first: "James", last: "Harden", shirt: "1", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 18.8, reb: 4.7, ast: 6.2 },
    { id: 1630596, slug: "evan-mobley", first: "Evan", last: "Mobley", shirt: "4", pos: "C", cm: 211, country: "M\u1EF9", twoWay: false, pts: 15.8, reb: 7.2, ast: 3.4 },
    { id: 1628386, slug: "jarrett-allen", first: "Jarrett", last: "Allen", shirt: "31", pos: "C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 13.1, reb: 8.5, ast: 1.8 },
    { id: 1643509, slug: "meleek-thomas", first: "Meleek", last: "Thomas", shirt: "15", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 12.3, reb: 2.6, ast: 1.8 },
    { id: 1631212, slug: "peyton-watson", first: "Peyton", last: "Watson", shirt: "8", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 11.3, reb: 4.5, ast: 2.3 },
    { id: 1630241, slug: "sam-merrill", first: "Sam", last: "Merrill", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 8.1, reb: 2.7, ast: 2 },
    { id: 1642878, slug: "tyrese-proctor", first: "Tyrese", last: "Proctor", shirt: "24", pos: "G", cm: 193, country: "\xDAc", twoWay: false, pts: 8, reb: 2.8, ast: 2.3 },
    { id: 1626209, slug: "mario-hezonja", first: "Mario", last: "Hezonja", shirt: "33", pos: "F-G", cm: 203, country: "Croatia", twoWay: false, pts: 7.8, reb: 5.1, ast: 1.6 },
    { id: 1642281, slug: "jaylon-tyson", first: "Jaylon", last: "Tyson", shirt: "20", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 7.5, reb: 3.5, ast: 2.3 },
    { id: 1628418, slug: "thomas-bryant", first: "Thomas", last: "Bryant", shirt: "3", pos: "C-F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 7.5, reb: 4.1, ast: 0.6 },
    { id: 1641807, slug: "norchad-omier", first: "Norchad", last: "Omier", shirt: "77", pos: "F", cm: 196, country: "Nicaragua", twoWay: true, pts: 3.9, reb: 5, ast: 1.3 },
    { id: 1643113, slug: "zack-austin", first: "Zack", last: "Austin", shirt: "55", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: 3, reb: 0, ast: 0.3 },
    { id: 1641854, slug: "craig-porter-jr", first: "Craig", last: "Porter Jr.", shirt: "9", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 1.7, reb: 2.1, ast: 1.6 },
    { id: 1631215, slug: "khalifa-diop", first: "Khalifa", last: "Diop", shirt: "18", pos: "C", cm: 208, country: "Senegal", twoWay: false, pts: 0.5, reb: 0.5, ast: 0 },
    { id: 1643640, slug: "ernest-udeh-jr", first: "Ernest", last: "Udeh Jr.", shirt: "88", pos: "C", cm: 206, country: "M\u1EF9", twoWay: true, pts: 0, reb: 1, ast: 0 },
    { id: 1641772, slug: "naeqwan-tomlin", first: "Nae'Qwan", last: "Tomlin", shirt: "35", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "DAL", name: "Dallas Mavericks", east: false, slug: "mavericks", team: 1610612742, color: "#00519c", trim: "#68cafd", roster: [
    { id: 1642843, slug: "cooper-flagg", first: "Cooper", last: "Flagg", shirt: "32", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 25.2, reb: 6.5, ast: 7 },
    { id: 202681, slug: "kyrie-irving", first: "Kyrie", last: "Irving", shirt: "11", pos: "G", cm: 188, country: "\xDAc", twoWay: false, pts: 20.2, reb: 3.7, ast: 5 },
    { id: 1629023, slug: "pj-washington", first: "P.J.", last: "Washington", shirt: "25", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 14, reb: 6.7, ast: 1.2 },
    { id: 1629655, slug: "daniel-gafford", first: "Daniel", last: "Gafford", shirt: "21", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 10, reb: 5.8, ast: 2.1 },
    { id: 1630230, slug: "naji-marshall", first: "Naji", last: "Marshall", shirt: "3", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 10, reb: 2.5, ast: 3.2 },
    { id: 1642258, slug: "zaccharie-risacher", first: "Zaccharie", last: "Risacher", shirt: "10", pos: "F", cm: 203, country: "Ph\xE1p", twoWay: false, pts: 8.3, reb: 4.6, ast: 1.2 },
    { id: 1642383, slug: "walter-clayton-jr", first: "Walter", last: "Clayton Jr.", shirt: "1", pos: "G", cm: 190, country: "M\u1EF9", twoWay: true, pts: 6.9, reb: 2.4, ast: 2.9 },
    { id: 1628997, slug: "caleb-martin", first: "Caleb", last: "Martin", shirt: "16", pos: "F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 6.6, reb: 3.5, ast: 2.6 },
    { id: 1643516, slug: "morez-johnson-jr", first: "Morez", last: "Johnson Jr.", shirt: "14", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 6.6, reb: 4.5, ast: 1.5 },
    { id: 1631108, slug: "max-christie", first: "Max", last: "Christie", shirt: "0", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 6.4, reb: 2.5, ast: 1 },
    { id: 1630583, slug: "santi-aldama", first: "Santi", last: "Aldama", shirt: "34", pos: "F-C", cm: 213, country: "T\xE2y Ban Nha", twoWay: false, pts: 6.4, reb: 3.2, ast: 0.8 },
    { id: 1643547, slug: "sergio-de-larrea", first: "Sergio", last: "de Larrea", shirt: "55", pos: "G", cm: 198, country: "T\xE2y Ban Nha", twoWay: false, pts: 5.3, reb: 2, ast: 1.3 },
    { id: 1631204, slug: "marcus-sasser", first: "Marcus", last: "Sasser", shirt: "8", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 4.7, reb: 1.1, ast: 1.5 },
    { id: 1641724, slug: "jett-howard", first: "Jett", last: "Howard", shirt: "9", pos: "G", cm: 203, country: "M\u1EF9", twoWay: true, pts: 1.9, reb: 0.1, ast: 0.1 },
    { id: 1643588, slug: "tobi-lawal", first: "Tobi", last: "Lawal", shirt: "33", pos: "F", cm: 201, country: "Anh", twoWay: true, pts: 1.4, reb: 1.1, ast: 0.4 },
    { id: 1630619, slug: "moussa-cisse", first: "Moussa", last: "Ciss\xE9", shirt: "30", pos: "C", cm: 211, country: "Guinea", twoWay: false, pts: 1, reb: 0.7, ast: 0.1 },
    { id: 1641726, slug: "dereck-lively-ii", first: "Dereck", last: "Lively II", shirt: "2", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1641844, slug: "tarik-biberovic", first: "Tarik", last: "Biberovi\u0107", shirt: "13", pos: "F", cm: 198, country: "Bosnia v\xE0 Herzegovina", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "DEN", name: "Denver Nuggets", east: false, slug: "nuggets", team: 1610612743, color: "#14284f", trim: "#ffcc52", roster: [
    { id: 1627750, slug: "jamal-murray", first: "Jamal", last: "Murray", shirt: "27", pos: "G", cm: 193, country: "Canada", twoWay: false, pts: 25.6, reb: 4.4, ast: 5.3 },
    { id: 203999, slug: "nikola-jokic", first: "Nikola", last: "Joki\u0107", shirt: "15", pos: "C", cm: 211, country: "Serbia", twoWay: false, pts: 24, reb: 10.9, ast: 8.9 },
    { id: 1631128, slug: "christian-braun", first: "Christian", last: "Braun", shirt: "0", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 13.1, reb: 4.5, ast: 2.7 },
    { id: 1629661, slug: "cameron-johnson", first: "Cameron", last: "Johnson", shirt: "23", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 12.4, reb: 3.3, ast: 2.3 },
    { id: 203932, slug: "aaron-gordon", first: "Aaron", last: "Gordon", shirt: "32", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 10.3, reb: 4.8, ast: 2.4 },
    { id: 201942, slug: "demar-derozan", first: "DeMar", last: "DeRozan", shirt: "10", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 10.2, reb: 2.1, ast: 2.2 },
    { id: 1631124, slug: "julian-strawther", first: "Julian", last: "Strawther", shirt: "1", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 10.2, reb: 3.3, ast: 2.2 },
    { id: 1641715, slug: "cam-whitmore", first: "Cam", last: "Whitmore", shirt: "00", pos: "F", cm: 198, country: "M\u1EF9", twoWay: true, pts: 6, reb: 1.3, ast: 0.3 },
    { id: 1642350, slug: "trevon-brazile", first: "Trevon", last: "Brazile", shirt: "7", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 6, reb: 4.4, ast: 0.2 },
    { id: 1628963, slug: "marvin-bagley-iii", first: "Marvin", last: "Bagley III", shirt: "3", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 5.8, reb: 3.6, ast: 0.5 },
    { id: 1643624, slug: "bryce-hopkins", first: "Bryce", last: "Hopkins", shirt: "13", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 4.4, reb: 2, ast: 0.3 },
    { id: 1642948, slug: "ryan-nembhard", first: "Ryan", last: "Nembhard", shirt: "9", pos: "G", cm: 180, country: "Canada", twoWay: true, pts: 4.1, reb: 1, ast: 2.4 },
    { id: 1642461, slug: "spencer-jones", first: "Spencer", last: "Jones", shirt: "21", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 3.5, reb: 2.3, ast: 0.6 },
    { id: 1630192, slug: "zeke-nnaji", first: "Zeke", last: "Nnaji", shirt: "22", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 2.2, reb: 0.5, ast: 0.2 },
    { id: 1626145, slug: "tyus-jones", first: "Tyus", last: "Jones", shirt: "5", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 2, reb: 0.7, ast: 1.9 },
    { id: 1643813, slug: "alpha-diallo", first: "Alpha", last: "Diallo", shirt: "11", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 1.5, reb: 0.9, ast: 0.5 },
    { id: 1641747, slug: "daron-holmes-ii", first: "DaRon", last: "Holmes II", shirt: "14", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 0.5, reb: 0.2, ast: 0.3 }
  ] },
  { abbr: "DET", name: "Detroit Pistons", east: true, slug: "pistons", team: 1610612765, color: "#164393", trim: "#ff5157", roster: [
    { id: 1630595, slug: "cade-cunningham", first: "Cade", last: "Cunningham", shirt: "2", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 24.2, reb: 5.1, ast: 8.3 },
    { id: 1629130, slug: "duncan-robinson", first: "Duncan", last: "Robinson", shirt: "55", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 15.8, reb: 1.8, ast: 2.1 },
    { id: 1630198, slug: "isaiah-joe", first: "Isaiah", last: "Joe", shirt: "17", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 14.8, reb: 2.4, ast: 2.6 },
    { id: 1642450, slug: "daniss-jenkins", first: "Daniss", last: "Jenkins", shirt: "24", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 14.4, reb: 3.5, ast: 4.4 },
    { id: 1631105, slug: "jalen-duren", first: "Jalen", last: "Duren", shirt: "0", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 13, reb: 7.5, ast: 2 },
    { id: 1628381, slug: "john-collins", first: "John", last: "Collins", shirt: "20", pos: "F-C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 12.1, reb: 5.3, ast: 0.7 },
    { id: 1630194, slug: "paul-reed", first: "Paul", last: "Reed", shirt: "7", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 11.3, reb: 6.9, ast: 2.1 },
    { id: 1641709, slug: "ausar-thompson", first: "Ausar", last: "Thompson", shirt: "9", pos: "G-F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 11.2, reb: 8.3, ast: 5.8 },
    { id: 1628989, slug: "kevin-huerter", first: "Kevin", last: "Huerter", shirt: "27", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 9.8, reb: 3.3, ast: 3 },
    { id: 1629750, slug: "javonte-green", first: "Javonte", last: "Green", shirt: "31", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 7, reb: 2.9, ast: 0.4 },
    { id: 1641842, slug: "ronald-holland-ii", first: "Ronald", last: "Holland II", shirt: "5", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 6, reb: 3.6, ast: 1.8 },
    { id: 1641989, slug: "elijah-harkless", first: "Elijah", last: "Harkless", shirt: "94", pos: "G", cm: 190, country: "M\u1EF9", twoWay: true, pts: 3.8, reb: 1.5, ast: 3 },
    { id: 1642404, slug: "chaz-lanier", first: "Chaz", last: "Lanier", shirt: "8", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 3.4, reb: 0.7, ast: 0.3 },
    { id: 1643536, slug: "ebuka-okorie", first: "Ebuka", last: "Okorie", shirt: "23", pos: "G", cm: 188, country: "Nigeria", twoWay: false, pts: 2.7, reb: 0.5, ast: 0.8 },
    { id: 1642449, slug: "tolu-smith", first: "Tolu", last: "Smith", shirt: "35", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 2.6, reb: 2.7, ast: 0.2 },
    { id: 1627752, slug: "taurean-prince", first: "Taurean", last: "Prince", shirt: "12", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 2, reb: 0.7, ast: 0.3 },
    { id: 1642403, slug: "isaac-jones", first: "Isaac", last: "Jones", shirt: "13", pos: "F", cm: 203, country: "M\u1EF9", twoWay: true, pts: 0.3, reb: 1, ast: 0.2 },
    { id: 1642391, slug: "ugonna-onyenso", first: "Ugonna", last: "Onyenso", shirt: "34", pos: "C", cm: 211, country: "Nigeria", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "GSW", name: "Golden State Warriors", east: false, slug: "warriors", team: 1610612744, color: "#1746a1", trim: "#ffce42", roster: [
    { id: 201939, slug: "stephen-curry", first: "Stephen", last: "Curry", shirt: "30", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 29, reb: 3.3, ast: 4 },
    { id: 1642865, slug: "yaxel-lendeborg", first: "Yaxel", last: "Lendeborg", shirt: "1", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 19.2, reb: 7.6, ast: 3.8 },
    { id: 1641764, slug: "brandin-podziemski", first: "Brandin", last: "Podziemski", shirt: "2", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 16.6, reb: 4.8, ast: 3.7 },
    { id: 1630314, slug: "brandon-williams", first: "Brandon", last: "Williams", shirt: "12", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 10.8, reb: 2.3, ast: 2.4 },
    { id: 1629646, slug: "charles-bassey", first: "Charles", last: "Bassey", shirt: "28", pos: "F-C", cm: 206, country: "Nigeria", twoWay: false, pts: 9.7, reb: 6.8, ast: 0.9 },
    { id: 1629001, slug: "deanthony-melton", first: "De'Anthony", last: "Melton", shirt: "8", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 9.6, reb: 3.9, ast: 3.2 },
    { id: 1630611, slug: "gui-santos", first: "Gui", last: "Santos", shirt: "15", pos: "F", cm: 201, country: "Brazil", twoWay: false, pts: 8.2, reb: 4, ast: 1.9 },
    { id: 1627777, slug: "georges-niang", first: "Georges", last: "Niang", shirt: "32", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 6.7, reb: 2.7, ast: 1.3 },
    { id: 1643018, slug: "lj-cryer", first: "LJ", last: "Cryer", shirt: "18", pos: "G", cm: 183, country: "M\u1EF9", twoWay: true, pts: 6.1, reb: 0.4, ast: 1.6 },
    { id: 1642954, slug: "will-richard", first: "Will", last: "Richard", shirt: "3", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 5.7, reb: 2.3, ast: 1.2 },
    { id: 1627780, slug: "gary-payton-ii", first: "Gary", last: "Payton II", shirt: "0", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 4.8, reb: 2, ast: 0.6 },
    { id: 201143, slug: "al-horford", first: "Al", last: "Horford", shirt: "20", pos: "C", cm: 203, country: "C\u1ED9ng h\xF2a Dominica", twoWay: false, pts: 4.2, reb: 4, ast: 2 },
    { id: 203110, slug: "draymond-green", first: "Draymond", last: "Green", shirt: "23", pos: "F-C", cm: 198, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 4.8, ast: 5.9 },
    { id: 1643633, slug: "graham-ike", first: "Graham", last: "Ike", shirt: "45", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: true, pts: 4.1, reb: 2.3, ast: 1 },
    { id: 1642502, slug: "malevy-leons", first: "Malevy", last: "Leons", shirt: "33", pos: "F", cm: 206, country: "H\xE0 Lan", twoWay: true, pts: 0.8, reb: 1.2, ast: 0.2 },
    { id: 202710, slug: "jimmy-butler-iii", first: "Jimmy", last: "Butler III", shirt: "10", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 204001, slug: "kristaps-porzingis", first: "Kristaps", last: "Porzi\u0146\u0123is", shirt: "7", pos: "F-C", cm: 218, country: "Latvia", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1630541, slug: "moses-moody", first: "Moses", last: "Moody", shirt: "4", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "HOU", name: "Houston Rockets", east: false, slug: "rockets", team: 1610612745, color: "#b30c2d", trim: "#ffb2ac", roster: [
    { id: 1630578, slug: "alperen-sengun", first: "Alperen", last: "Sengun", shirt: "28", pos: "C", cm: 211, country: "Th\u1ED5 Nh\u0129 K\u1EF3", twoWay: false, pts: 22.6, reb: 9.1, ast: 7.4 },
    { id: 201142, slug: "kevin-durant", first: "Kevin", last: "Durant", shirt: "7", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 21.3, reb: 5.1, ast: 3.9 },
    { id: 1641708, slug: "amen-thompson", first: "Amen", last: "Thompson", shirt: "1", pos: "G-F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 16.5, reb: 6.7, ast: 3.1 },
    { id: 1631095, slug: "jabari-smith-jr", first: "Jabari", last: "Smith Jr.", shirt: "10", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 15.8, reb: 6.2, ast: 1.9 },
    { id: 1627832, slug: "fred-vanvleet", first: "Fred", last: "VanVleet", shirt: "5", pos: "G", cm: 183, country: "M\u1EF9", twoWay: false, pts: 13, reb: 2.7, ast: 5.9 },
    { id: 1631106, slug: "tari-eason", first: "Tari", last: "Eason", shirt: "17", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 10.1, reb: 5.9, ast: 1.6 },
    { id: 1642263, slug: "reed-sheppard", first: "Reed", last: "Sheppard", shirt: "15", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 9.8, reb: 1.8, ast: 2.5 },
    { id: 203935, slug: "marcus-smart", first: "Marcus", last: "Smart", shirt: "36", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 6.3, reb: 2.6, ast: 2.8 },
    { id: 203992, slug: "bogdan-bogdanovic", first: "Bogdan", last: "Bogdanovi\u0107", shirt: "31", pos: "G", cm: 196, country: "Serbia", twoWay: false, pts: 4.9, reb: 1.3, ast: 1.2 },
    { id: 203500, slug: "steven-adams", first: "Steven", last: "Adams", shirt: "12", pos: "C", cm: 211, country: "New Zealand", twoWay: false, pts: 4, reb: 4.4, ast: 0.9 },
    { id: 203991, slug: "clint-capela", first: "Clint", last: "Capela", shirt: "30", pos: "C", cm: 208, country: "Th\u1EE5y S\u0129", twoWay: false, pts: 2.6, reb: 4.2, ast: 1.4 },
    { id: 1631131, slug: "oscar-tshiebwe", first: "Oscar", last: "Tshiebwe", shirt: "9", pos: "F-C", cm: 203, country: "CHDC Congo", twoWay: true, pts: 2.6, reb: 3, ast: 0.8 },
    { id: 1642384, slug: "isaiah-crawford", first: "Isaiah", last: "Crawford", shirt: "27", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 2.1, reb: 1, ast: 0.2 },
    { id: 1643570, slug: "bruce-thornton", first: "Bruce", last: "Thornton", shirt: "2", pos: "G", cm: 183, country: "M\u1EF9", twoWay: false, pts: 1.9, reb: 0.1, ast: 0 },
    { id: 1630256, slug: "jaesean-tate", first: "Jae'Sean", last: "Tate", shirt: "8", pos: "F", cm: 193, country: "M\u1EF9", twoWay: false, pts: 0.7, reb: 0.8, ast: 0.3 },
    { id: 1641763, slug: "julian-phillips", first: "Julian", last: "Phillips", shirt: "3", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1643595, slug: "quadir-copeland", first: "Quadir", last: "Copeland", shirt: "25", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "IND", name: "Indiana Pacers", east: true, slug: "pacers", team: 1610612754, color: "#122b55", trim: "#ffce48", roster: [
    { id: 1627783, slug: "pascal-siakam", first: "Pascal", last: "Siakam", shirt: "43", pos: "F", cm: 206, country: "Cameroon", twoWay: false, pts: 22.6, reb: 5.7, ast: 3.6 },
    { id: 1630169, slug: "tyrese-haliburton", first: "Tyrese", last: "Haliburton", shirt: "0", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 20.9, reb: 3.6, ast: 8 },
    { id: 1629614, slug: "andrew-nembhard", first: "Andrew", last: "Nembhard", shirt: "2", pos: "G-F", cm: 193, country: "Canada", twoWay: false, pts: 13.7, reb: 2.4, ast: 7.3 },
    { id: 1626162, slug: "kelly-oubre-jr", first: "Kelly", last: "Oubre Jr.", shirt: "10", pos: "F-G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 13, reb: 3.7, ast: 1 },
    { id: 1630174, slug: "aaron-nesmith", first: "Aaron", last: "Nesmith", shirt: "23", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 11.1, reb: 3.6, ast: 2.4 },
    { id: 1630167, slug: "obi-toppin", first: "Obi", last: "Toppin", shirt: "1", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 11.1, reb: 4, ast: 1.4 },
    { id: 1627826, slug: "ivica-zubac", first: "Ivica", last: "Zubac", shirt: "40", pos: "C", cm: 213, country: "Croatia", twoWay: false, pts: 11, reb: 10, ast: 1.9 },
    { id: 1631245, slug: "quenton-jackson", first: "Quenton", last: "Jackson", shirt: "29", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 9.1, reb: 3.2, ast: 2.6 },
    { id: 1630643, slug: "jay-huff", first: "Jay", last: "Huff", shirt: "32", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: 7.3, reb: 2.8, ast: 0.7 },
    { id: 204456, slug: "tj-mcconnell", first: "T.J.", last: "McConnell", shirt: "9", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 7.3, reb: 2, ast: 4.4 },
    { id: 1641716, slug: "jarace-walker", first: "Jarace", last: "Walker", shirt: "5", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 5.4, reb: 4.5, ast: 1.7 },
    { id: 1626204, slug: "larry-nance-jr", first: "Larry", last: "Nance Jr.", shirt: "22", pos: "F-C", cm: 203, country: "M\u1EF9", twoWay: false, pts: 4.6, reb: 2.6, ast: 0.5 },
    { id: 1641771, slug: "jalen-slawson", first: "Jalen", last: "Slawson", shirt: "18", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 4.4, reb: 3.3, ast: 1.3 },
    { id: 1643552, slug: "braden-smith", first: "Braden", last: "Smith", shirt: "3", pos: "G", cm: 180, country: "M\u1EF9", twoWay: true, pts: 4.3, reb: 1.4, ast: 3.3 },
    { id: 1641738, slug: "kobe-brown", first: "Kobe", last: "Brown", shirt: "24", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 3.6, reb: 1.6, ast: 0.8 },
    { id: 1641767, slug: "ben-sheppard", first: "Ben", last: "Sheppard", shirt: "26", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 3, reb: 1, ast: 0 },
    { id: 1642277, slug: "johnny-furphy", first: "Johnny", last: "Furphy", shirt: "12", pos: "G", cm: 203, country: "\xDAc", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "LAC", name: "Los Angeles Clippers", east: false, slug: "clippers", team: 1610612746, color: "#142346", trim: "#ff585c", roster: [
    { id: 1629636, slug: "darius-garland", first: "Darius", last: "Garland", shirt: "10", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 19.8, reb: 2, ast: 6.7 },
    { id: 1627742, slug: "brandon-ingram", first: "Brandon", last: "Ingram", shirt: "7", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 18.3, reb: 5.4, ast: 5.1 },
    { id: 1629060, slug: "rui-hachimura", first: "Rui", last: "Hachimura", shirt: "28", pos: "F", cm: 203, country: "Nh\u1EADt B\u1EA3n", twoWay: false, pts: 14.4, reb: 6.2, ast: 1.8 },
    { id: 201572, slug: "brook-lopez", first: "Brook", last: "Lopez", shirt: "11", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: 13.7, reb: 5.3, ast: 1.7 },
    { id: 1643413, slug: "keaton-wagler", first: "Keaton", last: "Wagler", shirt: "1", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 11.2, reb: 3.4, ast: 2.5 },
    { id: 1627884, slug: "derrick-jones-jr", first: "Derrick", last: "Jones Jr.", shirt: "5", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 10.7, reb: 4.5, ast: 1.2 },
    { id: 1630543, slug: "isaiah-jackson", first: "Isaiah", last: "Jackson", shirt: "23", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 7.9, reb: 4.6, ast: 1.5 },
    { id: 1629622, slug: "max-strus", first: "Max", last: "Strus", shirt: "31", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 7.8, reb: 3.9, ast: 3.1 },
    { id: 1641711, slug: "gradey-dick", first: "Gradey", last: "Dick", shirt: "9", pos: "G-F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 6.5, reb: 2.7, ast: 0.7 },
    { id: 1627739, slug: "kris-dunn", first: "Kris", last: "Dunn", shirt: "8", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 6.5, reb: 4.1, ast: 3.8 },
    { id: 1642920, slug: "kobe-sanders", first: "Kobe", last: "Sanders", shirt: "4", pos: "G", cm: 203, country: "M\u1EF9", twoWay: false, pts: 6.4, reb: 2.2, ast: 1.8 },
    { id: 1642394, slug: "baba-miller", first: "Baba", last: "Miller", shirt: "18", pos: "F", cm: 211, country: "T\xE2y Ban Nha", twoWay: false, pts: 4.2, reb: 1.9, ast: 0.8 },
    { id: 1642949, slug: "yanic-konan-niederhauser", first: "Yanic Konan", last: "Niederh\xE4user", shirt: "14", pos: "C", cm: 211, country: "Th\u1EE5y S\u0129", twoWay: false, pts: 3.2, reb: 2.8, ast: 0.4 },
    { id: 1643568, slug: "nick-martinelli", first: "Nick", last: "Martinelli", shirt: "12", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 2.8, reb: 1.3, ast: 0.3 },
    { id: 1629618, slug: "jalen-pickett", first: "Jalen", last: "Pickett", shirt: "21", pos: "G", cm: 188, country: "M\u1EF9", twoWay: true, pts: 1.7, reb: 0.7, ast: 0.8 },
    { id: 1642353, slug: "cam-christie", first: "Cam", last: "Christie", shirt: "24", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: 1.4, reb: 0.3, ast: 0.2 },
    { id: 203078, slug: "bradley-beal", first: "Bradley", last: "Beal", shirt: "3", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1641757, slug: "jordan-miller", first: "Jordan", last: "Miller", shirt: "22", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "LAL", name: "Los Angeles Lakers", east: false, slug: "lakers", team: 1610612747, color: "#53228b", trim: "#ffc441", roster: [
    { id: 1629029, slug: "luka-doncic", first: "Luka", last: "Don\u010Di\u0107", shirt: "77", pos: "F-G", cm: 203, country: "Slovenia", twoWay: false, pts: 35.9, reb: 6.8, ast: 7.9 },
    { id: 1630559, slug: "austin-reaves", first: "Austin", last: "Reaves", shirt: "15", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 24.5, reb: 3.8, ast: 4.7 },
    { id: 1631117, slug: "walker-kessler", first: "Walker", last: "Kessler", shirt: "14", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: 13, reb: 11.2, ast: 2 },
    { id: 1629656, slug: "quentin-grimes", first: "Quentin", last: "Grimes", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 12.4, reb: 2.8, ast: 3 },
    { id: 1629012, slug: "collin-sexton", first: "Collin", last: "Sexton", shirt: "10", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 10.2, reb: 1.9, ast: 2.2 },
    { id: 1630533, slug: "ziaire-williams", first: "Ziaire", last: "Williams", shirt: "11", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 9.1, reb: 2.6, ast: 1.5 },
    { id: 1630572, slug: "sandro-mamukelashvili", first: "Sandro", last: "Mamukelashvili", shirt: "54", pos: "F-C", cm: 208, country: "Georgia", twoWay: false, pts: 8.7, reb: 4.2, ast: 1.5 },
    { id: 1629680, slug: "matisse-thybulle", first: "Matisse", last: "Thybulle", shirt: "4", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 7.2, reb: 2.5, ast: 1 },
    { id: 1631222, slug: "jake-laravia", first: "Jake", last: "LaRavia", shirt: "12", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 6.2, reb: 4.4, ast: 1.9 },
    { id: 1643418, slug: "cameron-carr", first: "Cameron", last: "Carr", shirt: "43", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 2.6, reb: 0.8, ast: 0.1 },
    { id: 1643721, slug: "carson-cooper", first: "Carson", last: "Cooper", shirt: "20", pos: "F", cm: 208, country: "M\u1EF9", twoWay: true, pts: 2.5, reb: 2.8, ast: 1.8 },
    { id: 1626172, slug: "kevon-looney", first: "Kevon", last: "Looney", shirt: "55", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 1.7, reb: 2.6, ast: 0.1 },
    { id: 1629020, slug: "jarred-vanderbilt", first: "Jarred", last: "Vanderbilt", shirt: "2", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 1.5, reb: 3.3, ast: 0.9 },
    { id: 1630702, slug: "jaden-hardy", first: "Jaden", last: "Hardy", shirt: "7", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 1.4, reb: 0.5, ast: 0.5 },
    { id: 1642876, slug: "adou-thiero", first: "Adou", last: "Thiero", shirt: "1", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 1.3, reb: 1.6, ast: 0.7 },
    { id: 1642355, slug: "bronny-james", first: "Bronny", last: "James", shirt: "9", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 1.1, reb: 0, ast: 0 },
    { id: 1643024, slug: "chris-manon", first: "Chris", last: "Ma\xF1on", shirt: "30", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 1, reb: 0.5, ast: 0 },
    { id: 1641751, slug: "arthur-kaluma", first: "Arthur", last: "Kaluma", shirt: "47", pos: "F", cm: 201, country: "Uganda", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "MEM", name: "Memphis Grizzlies", east: false, slug: "grizzlies", team: 1610612763, color: "#293967", trim: "#9ab7e1", roster: [
    { id: 1629660, slug: "ty-jerome", first: "Ty", last: "Jerome", shirt: "2", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 21.9, reb: 3.4, ast: 4.8 },
    { id: 1643409, slug: "cameron-boozer", first: "Cameron", last: "Boozer", shirt: "27", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 16.6, reb: 9.2, ast: 5.3 },
    { id: 1642907, slug: "cedric-coward", first: "Cedric", last: "Coward", shirt: "23", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 15.6, reb: 8, ast: 3.3 },
    { id: 1642285, slug: "cam-spencer", first: "Cam", last: "Spencer", shirt: "24", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 12.8, reb: 3.3, ast: 5.7 },
    { id: 1642377, slug: "jaylen-wells", first: "Jaylen", last: "Wells", shirt: "0", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 10.9, reb: 3.4, ast: 1.2 },
    { id: 203924, slug: "jerami-grant", first: "Jerami", last: "Grant", shirt: "3", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 10.6, reb: 1.7, ast: 1.8 },
    { id: 1630191, slug: "isaiah-stewart", first: "Isaiah", last: "Stewart", shirt: "28", pos: "F-C", cm: 203, country: "M\u1EF9", twoWay: false, pts: 10.4, reb: 4.1, ast: 0.7 },
    { id: 1641707, slug: "taylor-hendricks", first: "Taylor", last: "Hendricks", shirt: "22", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 8.7, reb: 3.8, ast: 0.9 },
    { id: 1641744, slug: "zach-edey", first: "Zach", last: "Edey", shirt: "14", pos: "C", cm: 224, country: "Canada", twoWay: false, pts: 8.4, reb: 7.1, ast: 0.8 },
    { id: 1642914, slug: "javon-small", first: "Javon", last: "Small", shirt: "10", pos: "G", cm: 185, country: "M\u1EF9", twoWay: true, pts: 8.1, reb: 2.9, ast: 4.1 },
    { id: 1630590, slug: "scotty-pippen-jr", first: "Scotty", last: "Pippen Jr.", shirt: "1", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 7.2, reb: 2, ast: 2 },
    { id: 1641713, slug: "gg-jackson", first: "GG", last: "Jackson", shirt: "45", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 6.7, reb: 3, ast: 1 },
    { id: 1641765, slug: "olivier-maxence-prosper", first: "Olivier-Maxence", last: "Prosper", shirt: "18", pos: "F", cm: 201, country: "Canada", twoWay: false, pts: 5.4, reb: 2.3, ast: 0.5 },
    { id: 1631200, slug: "kris-murray", first: "Kris", last: "Murray", shirt: "17", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 2.5, ast: 1.2 },
    { id: 1642366, slug: "quinten-post", first: "Quinten", last: "Post", shirt: "41", pos: "C", cm: 213, country: "H\xE0 Lan", twoWay: false, pts: 3.6, reb: 2.1, ast: 0.3 },
    { id: 1643510, slug: "karim-lopez", first: "Karim", last: "L\xF3pez", shirt: "35", pos: "F", cm: 203, country: "Mexico", twoWay: false, pts: 1.3, reb: 0.9, ast: 0 },
    { id: 1642942, slug: "jahmai-mashack", first: "Jahmai", last: "Mashack", shirt: "21", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 0.9, reb: 1.6, ast: 1.3 },
    { id: 1643563, slug: "richie-saunders", first: "Richie", last: "Saunders", shirt: "5", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "MIA", name: "Miami Heat", east: true, slug: "heat", team: 1610612748, color: "#97052D", trim: "#ffad43", roster: [
    { id: 203507, slug: "giannis-antetokounmpo", first: "Giannis", last: "Antetokounmpo", shirt: "7", pos: "F", cm: 211, country: "Hy L\u1EA1p", twoWay: false, pts: 28.1, reb: 12.4, ast: 5.1 },
    { id: 1628389, slug: "bam-adebayo", first: "Bam", last: "Adebayo", shirt: "13", pos: "C-F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 19.1, reb: 8.4, ast: 3.7 },
    { id: 1630558, slug: "davion-mitchell", first: "Davion", last: "Mitchell", shirt: "2", pos: "G", cm: 183, country: "M\u1EF9", twoWay: false, pts: 16, reb: 2.4, ast: 8.7 },
    { id: 202691, slug: "klay-thompson", first: "Klay", last: "Thompson", shirt: "11", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 14.4, reb: 1.9, ast: 2.4 },
    { id: 1641796, slug: "pelle-larsson", first: "Pelle", last: "Larsson", shirt: "9", pos: "G", cm: 196, country: "Th\u1EE5y \u0110i\u1EC3n", twoWay: false, pts: 10.9, reb: 3.1, ast: 3.2 },
    { id: 203952, slug: "andrew-wiggins", first: "Andrew", last: "Wiggins", shirt: "22", pos: "F", cm: 198, country: "Canada", twoWay: false, pts: 9, reb: 2.9, ast: 1.6 },
    { id: 1643553, slug: "ryan-conwell", first: "Ryan", last: "Conwell", shirt: "4", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 8, reb: 2, ast: 1.5 },
    { id: 1626171, slug: "bobby-portis-jr", first: "Bobby", last: "Portis Jr.", shirt: "95", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 7.6, reb: 5.6, ast: 1.2 },
    { id: 1631323, slug: "simone-fontecchio", first: "Simone", last: "Fontecchio", shirt: "0", pos: "F", cm: 201, country: "\xDD", twoWay: false, pts: 4.3, reb: 1.7, ast: 0.6 },
    { id: 1631107, slug: "nikola-jovic", first: "Nikola", last: "Jovi\u0107", shirt: "5", pos: "F", cm: 208, country: "Serbia", twoWay: false, pts: 4.2, reb: 2.7, ast: 2.2 },
    { id: 203501, slug: "tim-hardaway-jr", first: "Tim", last: "Hardaway Jr.", shirt: "10", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 1.2, ast: 0.7 },
    { id: 1642066, slug: "myron-gardner", first: "Myron", last: "Gardner", shirt: "15", pos: "F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 3.4, reb: 1.9, ast: 0.6 },
    { id: 1630696, slug: "dru-smith", first: "Dru", last: "Smith", shirt: "12", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 2.3, reb: 1.1, ast: 1.7 },
    { id: 1630208, slug: "nick-richards", first: "Nick", last: "Richards", shirt: "8", pos: "C", cm: 211, country: "Jamaica", twoWay: false, pts: 1.9, reb: 0.8, ast: 0.2 },
    { id: 1643621, slug: "tre-donaldson", first: "Tre", last: "Donaldson", shirt: "24", pos: "G", cm: 185, country: "M\u1EF9", twoWay: true, pts: 0.7, reb: 0, ast: 0 },
    { id: 1642352, slug: "keshad-johnson", first: "Keshad", last: "Johnson", shirt: "16", pos: "F", cm: 198, country: "M\u1EF9", twoWay: true, pts: 0, reb: 1.3, ast: 0 },
    { id: 1642884, slug: "vladislav-goldin", first: "Vladislav", last: "Goldin", shirt: "50", pos: "C", cm: 213, country: "Nga", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "MIL", name: "Milwaukee Bucks", east: true, slug: "bucks", team: 1610612749, color: "#005339", trim: "#efdcad", roster: [
    { id: 1629639, slug: "tyler-herro", first: "Tyler", last: "Herro", shirt: "11", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 21.9, reb: 4.3, ast: 4.7 },
    { id: 1631170, slug: "jaime-jaquez-jr", first: "Jaime", last: "Jaquez Jr.", shirt: "24", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 14.4, reb: 5.2, ast: 3 },
    { id: 1628398, slug: "kyle-kuzma", first: "Kyle", last: "Kuzma", shirt: "18", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 12.7, reb: 5, ast: 2.3 },
    { id: 1643415, slug: "brayden-burries", first: "Brayden", last: "Burries", shirt: "0", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 11.6, reb: 5.8, ast: 2.6 },
    { id: 1631157, slug: "ryan-rollins", first: "Ryan", last: "Rollins", shirt: "13", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 11.2, reb: 4.3, ast: 4.2 },
    { id: 1642276, slug: "kelel-ware", first: "Kel'el", last: "Ware", shirt: "9", pos: "C", cm: 213, country: "M\u1EF9", twoWay: false, pts: 10.5, reb: 7.6, ast: 1.2 },
    { id: 1642857, slug: "kasparas-jakucionis", first: "Kasparas", last: "Jaku\u010Dionis", shirt: "25", pos: "G", cm: 196, country: "Litva", twoWay: false, pts: 8.3, reb: 2.4, ast: 3.1 },
    { id: 1626167, slug: "myles-turner", first: "Myles", last: "Turner", shirt: "3", pos: "C-F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 7.9, reb: 6.4, ast: 2.5 },
    { id: 1643417, slug: "nate-ament", first: "Nate", last: "Ament", shirt: "15", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 6.7, reb: 3.1, ast: 0.7 },
    { id: 1631260, slug: "aj-green", first: "AJ", last: "Green", shirt: "20", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 6.3, reb: 1.4, ast: 1.2 },
    { id: 1631250, slug: "pete-nance", first: "Pete", last: "Nance", shirt: "35", pos: "F", cm: 206, country: "M\u1EF9", twoWay: true, pts: 6.1, reb: 2.9, ast: 1.6 },
    { id: 1631172, slug: "ousmane-dieng", first: "Ousmane", last: "Dieng", shirt: "21", pos: "F", cm: 206, country: "Ph\xE1p", twoWay: false, pts: 5.9, reb: 2.5, ast: 2.5 },
    { id: 1629018, slug: "gary-trent-jr", first: "Gary", last: "Trent Jr.", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 0.8, ast: 0.3 },
    { id: 1627747, slug: "caris-levert", first: "Caris", last: "LeVert", shirt: "12", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 2.6, reb: 1.3, ast: 0.8 },
    { id: 1630579, slug: "jericho-sims", first: "Jericho", last: "Sims", shirt: "00", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 1, reb: 1.4, ast: 0.4 },
    { id: 1642881, slug: "bogoljub-markovic", first: "Bogoljub", last: "Markovi\u0107", shirt: "23", pos: "F", cm: 208, country: "Serbia", twoWay: false, pts: 0.7, reb: 1, ast: 0.3 },
    { id: 1642504, slug: "cormac-ryan", first: "Cormac", last: "Ryan", shirt: "30", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1642880, slug: "kam-jones", first: "Kam", last: "Jones", shirt: "19", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "MIN", name: "Minnesota Timberwolves", east: false, slug: "timberwolves", team: 1610612750, color: "#123864", trim: "#9bed46", roster: [
    { id: 1630162, slug: "anthony-edwards", first: "Anthony", last: "Edwards", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 33.3, reb: 4.8, ast: 3.5 },
    { id: 1630245, slug: "ayo-dosunmu", first: "Ayo", last: "Dosunmu", shirt: "13", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 18, reb: 4.2, ast: 3.5 },
    { id: 1630183, slug: "jaden-mcdaniels", first: "Jaden", last: "McDaniels", shirt: "3", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 17.4, reb: 6.5, ast: 3.8 },
    { id: 1630163, slug: "lamelo-ball", first: "LaMelo", last: "Ball", shirt: "1", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 17.3, reb: 4.4, ast: 5.7 },
    { id: 1630228, slug: "jonathan-kuminga", first: "Jonathan", last: "Kuminga", shirt: "24", pos: "F", cm: 201, country: "CHDC Congo", twoWay: false, pts: 13.9, reb: 5.5, ast: 2.8 },
    { id: 1630545, slug: "terrence-shannon-jr", first: "Terrence", last: "Shannon Jr", shirt: "4", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 13.6, reb: 3, ast: 3 },
    { id: 1630538, slug: "bones-hyland", first: "Bones", last: "Hyland", shirt: "8", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 12, reb: 1.9, ast: 3.2 },
    { id: 203497, slug: "rudy-gobert", first: "Rudy", last: "Gobert", shirt: "27", pos: "C", cm: 216, country: "Ph\xE1p", twoWay: false, pts: 8.7, reb: 10.2, ast: 1.9 },
    { id: 1626168, slug: "trey-lyles", first: "Trey", last: "Lyles", shirt: "41", pos: "F", cm: 206, country: "Canada", twoWay: false, pts: 7.2, reb: 4.7, ast: 1.2 },
    { id: 1642866, slug: "joan-beringer", first: "Joan", last: "Beringer", shirt: "19", pos: "F", cm: 213, country: "Ph\xE1p", twoWay: false, pts: 5.5, reb: 6.4, ast: 0.6 },
    { id: 1641740, slug: "jaylen-clark", first: "Jaylen", last: "Clark", shirt: "7", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 4.5, reb: 2.1, ast: 0.8 },
    { id: 1642389, slug: "zyon-pullin", first: "Zyon", last: "Pullin", shirt: "15", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 4.3, reb: 1.5, ast: 1 },
    { id: 1641780, slug: "johni-broome", first: "Johni", last: "Broome", shirt: "22", pos: "F", cm: 206, country: "M\u1EF9", twoWay: true, pts: 1, reb: 3, ast: 0 },
    { id: 1642912, slug: "isaiah-evans", first: "Isaiah", last: "Evans", shirt: "33", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 0.5, reb: 0.3, ast: 0.3 },
    { id: 1642262, slug: "cody-williams", first: "Cody", last: "Williams", shirt: "9", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 0.2, reb: 0.5, ast: 0.1 },
    { id: 1628978, slug: "donte-divincenzo", first: "Donte", last: "DiVincenzo", shirt: "0", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1642911, slug: "rocco-zikarsky", first: "Rocco", last: "Zikarsky", shirt: "44", pos: "C", cm: 221, country: "\xDAc", twoWay: true, pts: 0, reb: 1, ast: 0 }
  ] },
  { abbr: "NOP", name: "New Orleans Pelicans", east: false, slug: "pelicans", team: 1610612740, color: "#102b4a", trim: "#e7bd72", roster: [
    { id: 1629627, slug: "zion-williamson", first: "Zion", last: "Williamson", shirt: "1", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 23.1, reb: 5.9, ast: 3.1 },
    { id: 1629008, slug: "michael-porter-jr", first: "Michael", last: "Porter Jr.", shirt: "17", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 20.3, reb: 7, ast: 1.9 },
    { id: 1642847, slug: "jeremiah-fears", first: "Jeremiah", last: "Fears", shirt: "0", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 15.5, reb: 4.6, ast: 5.5 },
    { id: 1630180, slug: "saddiq-bey", first: "Saddiq", last: "Bey", shirt: "41", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 14.9, reb: 4.5, ast: 2.6 },
    { id: 1630224, slug: "jalen-green", first: "Jalen", last: "Green", shirt: "4", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 13.3, reb: 3.5, ast: 3 },
    { id: 1642852, slug: "derik-queen", first: "Derik", last: "Queen", shirt: "22", pos: "C", cm: 211, country: "M\u1EF9", twoWay: false, pts: 12.1, reb: 7, ast: 2 },
    { id: 1631121, slug: "bryce-mcgowens", first: "Bryce", last: "McGowens", shirt: "11", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 6.8, reb: 1.5, ast: 0.9 },
    { id: 1630529, slug: "herbert-jones", first: "Herbert", last: "Jones", shirt: "2", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 6.1, reb: 3, ast: 1.7 },
    { id: 1643555, slug: "jaron-pierre-jr", first: "Jaron", last: "Pierre Jr.", shirt: "10", pos: "G", cm: 198, country: "M\u1EF9", twoWay: true, pts: 6.1, reb: 2.4, ast: 0.1 },
    { id: 1630570, slug: "trendon-watford", first: "Trendon", last: "Watford", shirt: "9", pos: "G-F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 5.8, reb: 3.8, ast: 1.3 },
    { id: 1631255, slug: "karlo-matkovic", first: "Karlo", last: "Matkovi\u0107", shirt: "17", pos: "F-C", cm: 211, country: "Bosnia v\xE0 Herzegovina", twoWay: false, pts: 5.6, reb: 3.5, ast: 0.8 },
    { id: 1631097, slug: "bennedict-mathurin", first: "Bennedict", last: "Mathurin", shirt: "24", pos: "G-F", cm: 196, country: "Canada", twoWay: false, pts: 5.1, reb: 1.6, ast: 1.1 },
    { id: 1642274, slug: "yves-missi", first: "Yves", last: "Missi", shirt: "21", pos: "C", cm: 211, country: "Cameroon", twoWay: false, pts: 4.9, reb: 8.3, ast: 1.2 },
    { id: 201599, slug: "deandre-jordan", first: "DeAndre", last: "Jordan", shirt: "6", pos: "C", cm: 211, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 5.3, ast: 0.7 },
    { id: 1643738, slug: "malik-dia", first: "Malik", last: "Dia", shirt: "8", pos: "F", cm: 206, country: "M\u1EF9", twoWay: true, pts: 2, reb: 0.5, ast: 0.5 },
    { id: 1629611, slug: "terance-mann", first: "Terance", last: "Mann", shirt: "14", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 1.2, reb: 0.8, ast: 0.8 },
    { id: 1642358, slug: "aj-johnson", first: "AJ", last: "Johnson", shirt: "14", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 1, reb: 0.4, ast: 0.6 },
    { id: 1642882, slug: "julian-reese", first: "Julian", last: "Reese", shirt: "13", pos: "F", cm: 211, country: "M\u1EF9", twoWay: true, pts: 1, reb: 1, ast: 0.2 }
  ] },
  { abbr: "NYK", name: "New York Knicks", east: true, slug: "knicks", team: 1610612752, color: "#0a419c", trim: "#ff8537", roster: [
    { id: 1628973, slug: "jalen-brunson", first: "Jalen", last: "Brunson", shirt: "11", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 25.7, reb: 3, ast: 6 },
    { id: 1626157, slug: "karl-anthony-towns", first: "Karl-Anthony", last: "Towns", shirt: "32", pos: "C-F", cm: 213, country: "M\u1EF9", twoWay: false, pts: 22, reb: 13.1, ast: 4.3 },
    { id: 1628384, slug: "og-anunoby", first: "OG", last: "Anunoby", shirt: "8", pos: "F-G", cm: 201, country: "Anh", twoWay: false, pts: 16.2, reb: 5.5, ast: 2.2 },
    { id: 1629013, slug: "landry-shamet", first: "Landry", last: "Shamet", shirt: "44", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 11.4, reb: 2.3, ast: 2 },
    { id: 1628969, slug: "mikal-bridges", first: "Mikal", last: "Bridges", shirt: "25", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 10.1, reb: 3.6, ast: 2.7 },
    { id: 1628404, slug: "josh-hart", first: "Josh", last: "Hart", shirt: "3", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 8.2, reb: 6.6, ast: 4.6 },
    { id: 1630540, slug: "miles-mcbride", first: "Miles", last: "McBride", shirt: "2", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 6.7, reb: 1.8, ast: 1 },
    { id: 203903, slug: "jordan-clarkson", first: "Jordan", last: "Clarkson", shirt: "00", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 4.9, reb: 1.5, ast: 0.4 },
    { id: 1630631, slug: "jose-alvarado", first: "Jose", last: "Alvarado", shirt: "5", pos: "G", cm: 183, country: "M\u1EF9", twoWay: false, pts: 4.5, reb: 1.1, ast: 1.9 },
    { id: 203083, slug: "andre-drummond", first: "Andre", last: "Drummond", shirt: "0", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 3.7, reb: 7, ast: 0.9 },
    { id: 1642359, slug: "pacome-dadiet", first: "Pac\xF4me", last: "Dadiet", shirt: "4", pos: "F", cm: 206, country: "Ph\xE1p", twoWay: false, pts: 3.7, reb: 1, ast: 0.7 },
    { id: 1642278, slug: "tyler-kolek", first: "Tyler", last: "Kolek", shirt: "13", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 3.5, reb: 1.8, ast: 3.6 },
    { id: 1642885, slug: "mohamed-diawara", first: "Mohamed", last: "Diawara", shirt: "51", pos: "F", cm: 206, country: "Ph\xE1p", twoWay: false, pts: 3.4, reb: 2.1, ast: 1.1 },
    { id: 1630164, slug: "james-wiseman", first: "James", last: "Wiseman", shirt: "35", pos: "C", cm: 213, country: "M\u1EF9", twoWay: false, pts: 3.3, reb: 3.5, ast: 0.2 },
    { id: 1642261, slug: "dalton-knecht", first: "Dalton", last: "Knecht", shirt: "1", pos: "F", cm: 196, country: "M\u1EF9", twoWay: true, pts: 2.6, reb: 1.4, ast: 0.2 },
    { id: 1643589, slug: "tyler-nickel", first: "Tyler", last: "Nickel", shirt: "55", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 1.7, reb: 0, ast: 0 },
    { id: 1643022, slug: "jaden-akins", first: "Jaden", last: "Akins", shirt: "14", pos: "G", cm: 188, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0 }
  ] },
  { abbr: "OKC", name: "Oklahoma City Thunder", east: false, slug: "thunder", team: 1610612760, color: "#0070c1", trim: "#ff7538", roster: [
    { id: 1628983, slug: "shai-gilgeous-alexander", first: "Shai", last: "Gilgeous-Alexander", shirt: "2", pos: "G", cm: 198, country: "Canada", twoWay: false, pts: 31.3, reb: 4.3, ast: 5.3 },
    { id: 1642349, slug: "ajay-mitchell", first: "Ajay", last: "Mitchell", shirt: "25", pos: "G", cm: 193, country: "B\u1EC9", twoWay: false, pts: 17.6, reb: 3.5, ast: 4 },
    { id: 1642272, slug: "jared-mccain", first: "Jared", last: "McCain", shirt: "3", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 14.5, reb: 3.1, ast: 1.6 },
    { id: 1631114, slug: "jalen-williams", first: "Jalen", last: "Williams", shirt: "8", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 13.7, reb: 4.7, ast: 3.3 },
    { id: 1631096, slug: "chet-holmgren", first: "Chet", last: "Holmgren", shirt: "7", pos: "C-F", cm: 216, country: "M\u1EF9", twoWay: false, pts: 12, reb: 9.3, ast: 1.3 },
    { id: 1643530, slug: "aday-mara", first: "Aday", last: "Mara", shirt: "15", pos: "C", cm: 221, country: "T\xE2y Ban Nha", twoWay: false, pts: 10.3, reb: 7.7, ast: 1.8 },
    { id: 1627936, slug: "alex-caruso", first: "Alex", last: "Caruso", shirt: "9", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 9, reb: 3.4, ast: 2.8 },
    { id: 1642892, slug: "bennett-stirtz", first: "Bennett", last: "Stirtz", shirt: "14", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 8.7, reb: 1.7, ast: 1.5 },
    { id: 1629026, slug: "kenrich-williams", first: "Kenrich", last: "Williams", shirt: "34", pos: "G-F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 8.5, reb: 4.1, ast: 1.4 },
    { id: 1628392, slug: "isaiah-hartenstein", first: "Isaiah", last: "Hartenstein", shirt: "55", pos: "C-F", cm: 213, country: "\u0110\u1EE9c", twoWay: false, pts: 7.8, reb: 11.1, ast: 3.5 },
    { id: 1641717, slug: "cason-wallace", first: "Cason", last: "Wallace", shirt: "22", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 6.3, reb: 2.7, ast: 1.3 },
    { id: 1642877, slug: "micah-peavy", first: "Micah", last: "Peavy", shirt: "16", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: true, pts: 3.2, reb: 3.6, ast: 0.5 },
    { id: 1642363, slug: "nique-clifford", first: "Nique", last: "Clifford", shirt: "18", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 3.1, reb: 2, ast: 0.6 },
    { id: 1631119, slug: "jaylin-williams", first: "Jaylin", last: "Williams", shirt: "6", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 2.9, reb: 3.3, ast: 1.4 },
    { id: 1643717, slug: "josh-dix", first: "Josh", last: "Dix", shirt: "21", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: 2.9, reb: 1.6, ast: 0.9 },
    { id: 1642260, slug: "nikola-topic", first: "Nikola", last: "Topi\u0107", shirt: "44", pos: "G", cm: 198, country: "Serbia", twoWay: false, pts: 2, reb: 1, ast: 1.3 },
    { id: 1642964, slug: "brooks-barnhizer", first: "Brooks", last: "Barnhizer", shirt: "23", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: 1.8, reb: 1.4, ast: 0.6 },
    { id: 1642850, slug: "thomas-sorber", first: "Thomas", last: "Sorber", shirt: "12", pos: "C", cm: 206, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "ORL", name: "Orlando Magic", east: true, slug: "magic", team: 1610612753, color: "#1354aa", trim: "#9edbff", roster: [
    { id: 1630532, slug: "franz-wagner", first: "Franz", last: "Wagner", shirt: "22", pos: "F", cm: 208, country: "\u0110\u1EE9c", twoWay: false, pts: 25, reb: 7, ast: 7.8 },
    { id: 1631094, slug: "paolo-banchero", first: "Paolo", last: "Banchero", shirt: "5", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 24.5, reb: 6.5, ast: 7.5 },
    { id: 1630217, slug: "desmond-bane", first: "Desmond", last: "Bane", shirt: "3", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 18.8, reb: 3.6, ast: 3 },
    { id: 1641783, slug: "tristan-da-silva", first: "Tristan", last: "da Silva", shirt: "23", pos: "F", cm: 203, country: "\u0110\u1EE9c", twoWay: false, pts: 14.3, reb: 3.7, ast: 1.5 },
    { id: 1641710, slug: "anthony-black", first: "Anthony", last: "Black", shirt: "0", pos: "G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 13.6, reb: 5.1, ast: 5.2 },
    { id: 1628976, slug: "wendell-carter-jr", first: "Wendell", last: "Carter Jr.", shirt: "34", pos: "C-F", cm: 208, country: "M\u1EF9", twoWay: false, pts: 12.7, reb: 8.8, ast: 1.5 },
    { id: 1629645, slug: "kevin-porter-jr", first: "Kevin", last: "Porter Jr.", shirt: "7", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 9.7, reb: 4.7, ast: 2.7 },
    { id: 1630591, slug: "jalen-suggs", first: "Jalen", last: "Suggs", shirt: "4", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 8.6, reb: 5.3, ast: 4.4 },
    { id: 1629048, slug: "goga-bitadze", first: "Goga", last: "Bitadze", shirt: "35", pos: "C-F", cm: 211, country: "Georgia", twoWay: false, pts: 4.8, reb: 5.1, ast: 0.8 },
    { id: 1628975, slug: "jevon-carter", first: "Jevon", last: "Carter", shirt: "2", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 4.8, reb: 1.2, ast: 1.5 },
    { id: 1642859, slug: "jase-richardson", first: "Jase", last: "Richardson", shirt: "11", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 4.5, reb: 1.5, ast: 1.9 },
    { id: 1631288, slug: "jamal-cain", first: "Jamal", last: "Cain", shirt: "8", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 4.4, reb: 2.5, ast: 0.3 },
    { id: 202696, slug: "nikola-vucevic", first: "Nikola", last: "Vu\u010Devi\u0107", shirt: "9", pos: "C", cm: 211, country: "Montenegro", twoWay: false, pts: 4, reb: 3.4, ast: 1.1 },
    { id: 1630658, slug: "colin-castleton", first: "Colin", last: "Castleton", shirt: "14", pos: "C", cm: 211, country: "M\u1EF9", twoWay: true, pts: 2.3, reb: 1, ast: 0.5 },
    { id: 1631457, slug: "alex-morales", first: "Alex", last: "Morales", shirt: "30", pos: "G", cm: 198, country: "M\u1EF9", twoWay: true, pts: 1.5, reb: 1.8, ast: 0.6 },
    { id: 1643593, slug: "izaiyah-nelson", first: "Izaiyah", last: "Nelson", shirt: "25", pos: "F", cm: 208, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1628371, slug: "jonathan-isaac", first: "Jonathan", last: "Isaac", shirt: "1", pos: "F", cm: 208, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1642869, slug: "noah-penda", first: "Noah", last: "Penda", shirt: "93", pos: "G-F", cm: 201, country: "Ph\xE1p", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "PHI", name: "Philadelphia 76ers", east: true, slug: "sixers", team: 1610612755, color: "#144ca4", trim: "#ff484d", roster: [
    { id: 1630178, slug: "tyrese-maxey", first: "Tyrese", last: "Maxey", shirt: "0", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 24.5, reb: 3.5, ast: 5.6 },
    { id: 1627759, slug: "jaylen-brown", first: "Jaylen", last: "Brown", shirt: "7", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 21.4, reb: 6, ast: 3.4 },
    { id: 203954, slug: "joel-embiid", first: "Joel", last: "Embiid", shirt: "21", pos: "C-F", cm: 213, country: "Cameroon", twoWay: false, pts: 19.6, reb: 9, ast: 4.5 },
    { id: 2544, slug: "lebron-james", first: "LeBron", last: "James", shirt: "23", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 17.8, reb: 6.8, ast: 6.5 },
    { id: 1642845, slug: "vj-edgecombe", first: "VJ", last: "Edgecombe", shirt: "77", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 13.8, reb: 5.9, ast: 4.5 },
    { id: 1631230, slug: "dominick-barlow", first: "Dominick", last: "Barlow", shirt: "25", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 10.7, reb: 5.9, ast: 0.7 },
    { id: 1629014, slug: "anfernee-simons", first: "Anfernee", last: "Simons", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 9.8, reb: 1.6, ast: 1.2 },
    { id: 1631133, slug: "jabari-walker", first: "Jabari", last: "Walker", shirt: "33", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 6.1, reb: 4.5, ast: 0.9 },
    { id: 203484, slug: "kentavious-caldwell-pope", first: "Kentavious", last: "Caldwell-Pope", shirt: "1", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 6.1, reb: 2.6, ast: 1.5 },
    { id: 1629731, slug: "dean-wade", first: "Dean", last: "Wade", shirt: "45", pos: "F-C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 4.7, reb: 4.4, ast: 1.7 },
    { id: 1642889, slug: "labaron-philon-jr", first: "Labaron", last: "Philon Jr.", shirt: "00", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 3.4, reb: 0.9, ast: 0.8 },
    { id: 1641737, slug: "adem-bona", first: "Adem", last: "Bona", shirt: "30", pos: "F", cm: 208, country: "Nigeria", twoWay: false, pts: 3, reb: 4.5, ast: 0.8 },
    { id: 1642348, slug: "justin-edwards", first: "Justin", last: "Edwards", shirt: "11", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 2.8, reb: 1.2, ast: 0 },
    { id: 1641712, slug: "rayan-rupert", first: "Rayan", last: "Rupert", shirt: "12", pos: "G-F", cm: 201, country: "Ph\xE1p", twoWay: true, pts: 2.4, reb: 2.6, ast: 0.6 },
    { id: 1629605, slug: "tacko-fall", first: "Tacko", last: "Fall", shirt: "99", pos: "C", cm: 229, country: "Senegal", twoWay: true, pts: 2, reb: 1.9, ast: 0.1 },
    { id: 1631126, slug: "caleb-love", first: "Caleb", last: "Love", shirt: "8", pos: "G", cm: 190, country: "M\u1EF9", twoWay: true, pts: 1, reb: 0.6, ast: 0.2 },
    { id: 1630574, slug: "ariel-hukporti", first: "Ariel", last: "Hukporti", shirt: "55", pos: "C", cm: 213, country: "\u0110\u1EE9c", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "PHX", name: "Phoenix Suns", east: false, slug: "suns", team: 1610612756, color: "#371a75", trim: "#ff8937", roster: [
    { id: 1626164, slug: "devin-booker", first: "Devin", last: "Booker", shirt: "15", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 24.6, reb: 2.8, ast: 5.3 },
    { id: 1628415, slug: "dillon-brooks", first: "Dillon", last: "Brooks", shirt: "3", pos: "G-F", cm: 201, country: "Canada", twoWay: false, pts: 17, reb: 3.6, ast: 2.3 },
    { id: 1628970, slug: "miles-bridges", first: "Miles", last: "Bridges", shirt: "22", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 13.9, reb: 6.9, ast: 3 },
    { id: 1627749, slug: "dejounte-murray", first: "Dejounte", last: "Murray", shirt: "4", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 13.3, reb: 4.3, ast: 4.2 },
    { id: 1631221, slug: "collin-gillespie", first: "Collin", last: "Gillespie", shirt: "12", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 10, reb: 3.3, ast: 3.7 },
    { id: 1630692, slug: "jordan-goodwin", first: "Jordan", last: "Goodwin", shirt: "23", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 8, reb: 4.6, ast: 2.6 },
    { id: 1642863, slug: "khaman-maluach", first: "Khaman", last: "Maluach", shirt: "10", pos: "C", cm: 216, country: "Nam Sudan", twoWay: false, pts: 7.7, reb: 6.2, ast: 0.8 },
    { id: 1628379, slug: "luke-kennard", first: "Luke", last: "Kennard", shirt: "8", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 7.3, reb: 1.7, ast: 1.5 },
    { id: 1642345, slug: "oso-ighodaro", first: "Oso", last: "Ighodaro", shirt: "11", pos: "F", cm: 211, country: "M\u1EF9", twoWay: false, pts: 6.1, reb: 4.9, ast: 3.2 },
    { id: 1642346, slug: "ryan-dunn", first: "Ryan", last: "Dunn", shirt: "0", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 4.4, reb: 3.9, ast: 1.1 },
    { id: 1641871, slug: "duop-reath", first: "Duop", last: "Reath", shirt: "26", pos: "C", cm: 208, country: "Nam Sudan", twoWay: true, pts: 2.6, reb: 1.3, ast: 0 },
    { id: 1643520, slug: "koa-peat", first: "Koa", last: "Peat", shirt: "18", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 2.2, reb: 0.6, ast: 0.1 },
    { id: 1631123, slug: "jamaree-bouyea", first: "Jamaree", last: "Bouyea", shirt: "17", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 1.9, reb: 0.4, ast: 1.1 },
    { id: 1642853, slug: "rasheer-fleming", first: "Rasheer", last: "Fleming", shirt: "20", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 1.1, reb: 1, ast: 0.1 },
    { id: 1630311, slug: "pat-spencer", first: "Pat", last: "Spencer", shirt: "61", pos: "G", cm: 188, country: "M\u1EF9", twoWay: true, pts: 0.8, reb: 0.8, ast: 0.7 },
    { id: 1631166, slug: "drew-timme", first: "Drew", last: "Timme", shirt: "2", pos: "F", cm: 206, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1631109, slug: "mark-williams", first: "Mark", last: "Williams", shirt: "25", pos: "C", cm: 216, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "POR", name: "Portland Trail Blazers", east: false, slug: "blazers", team: 1610612757, color: "#a40e2b", trim: "#f5d7c4", roster: [
    { id: 1630166, slug: "deni-avdija", first: "Deni", last: "Avdija", shirt: "8", pos: "F", cm: 203, country: "Israel", twoWay: false, pts: 24, reb: 7.3, ast: 6 },
    { id: 203081, slug: "damian-lillard", first: "Damian", last: "Lillard", shirt: "0", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 20.9, reb: 3.2, ast: 4.2 },
    { id: 1629630, slug: "ja-morant", first: "Ja", last: "Morant", shirt: "1", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 16.8, reb: 2.7, ast: 4.4 },
    { id: 201950, slug: "jrue-holiday", first: "Jrue", last: "Holiday", shirt: "5", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 13.8, reb: 3.8, ast: 4.5 },
    { id: 1641739, slug: "toumani-camara", first: "Toumani", last: "Camara", shirt: "33", pos: "F", cm: 201, country: "B\u1EC9", twoWay: false, pts: 12.5, reb: 4.3, ast: 1.5 },
    { id: 1630703, slug: "scoot-henderson", first: "Scoot", last: "Henderson", shirt: "00", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 11.6, reb: 2.7, ast: 2 },
    { id: 1642270, slug: "donovan-clingan", first: "Donovan", last: "Clingan", shirt: "23", pos: "C", cm: 218, country: "M\u1EF9", twoWay: false, pts: 11.3, reb: 11.2, ast: 2.1 },
    { id: 1631321, slug: "sidy-cissoko", first: "Sidy", last: "Cissoko", shirt: "91", pos: "G", cm: 198, country: "Ph\xE1p", twoWay: false, pts: 8.1, reb: 3.7, ast: 1.8 },
    { id: 1629057, slug: "robert-williams-iii", first: "Robert", last: "Williams III", shirt: "35", pos: "C-F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 5.9, reb: 6.6, ast: 0.9 },
    { id: 1642959, slug: "chris-youngblood", first: "Chris", last: "Youngblood", shirt: "11", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 4.6, reb: 1.3, ast: 0.7 },
    { id: 1643257, slug: "jayson-kent", first: "Jayson", last: "Kent", shirt: "29", pos: "F", cm: 203, country: "M\u1EF9", twoWay: true, pts: 3.3, reb: 1.4, ast: 0.3 },
    { id: 1642905, slug: "yang-hansen", first: "Yang", last: "Hansen", shirt: "16", pos: "C", cm: 216, country: "Trung Qu\u1ED1c", twoWay: false, pts: 2.9, reb: 2.3, ast: 0.8 },
    { id: 1630695, slug: "micah-potter", first: "Micah", last: "Potter", shirt: "9", pos: "C", cm: 206, country: "M\u1EF9", twoWay: false, pts: 2.8, reb: 2.8, ast: 0.7 },
    { id: 1630249, slug: "vit-krejci", first: "V\xEDt", last: "Krej\u010D\xED", shirt: "27", pos: "G", cm: 203, country: "S\xE9c", twoWay: false, pts: 2.7, reb: 1.6, ast: 1.1 },
    { id: 1642910, slug: "john-tonje", first: "John", last: "Tonje", shirt: "2", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 2.3, reb: 1.1, ast: 0.6 },
    { id: 1642382, slug: "branden-carlson", first: "Branden", last: "Carlson", shirt: "10", pos: "C", cm: 213, country: "M\u1EF9", twoWay: false, pts: 1.9, reb: 2.1, ast: 0.3 },
    { id: 1631101, slug: "shaedon-sharpe", first: "Shaedon", last: "Sharpe", shirt: "17", pos: "G", cm: 196, country: "Canada", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "SAC", name: "Sacramento Kings", east: false, slug: "kings", team: 1610612758, color: "#50298a", trim: "#d6dbe3", roster: [
    { id: 1643411, slug: "darius-acuff-jr", first: "Darius", last: "Acuff Jr.", shirt: "5", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 25.1, reb: 3.7, ast: 6.9 },
    { id: 203897, slug: "zach-lavine", first: "Zach", last: "LaVine", shirt: "8", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 20.3, reb: 3.8, ast: 2.6 },
    { id: 1629631, slug: "deandre-hunter", first: "De'Andre", last: "Hunter", shirt: "15", pos: "F-G", cm: 201, country: "M\u1EF9", twoWay: false, pts: 15, reb: 4.6, ast: 2.1 },
    { id: 1627734, slug: "domantas-sabonis", first: "Domantas", last: "Sabonis", shirt: "11", pos: "F-C", cm: 208, country: "Litva", twoWay: false, pts: 14.2, reb: 13.1, ast: 5 },
    { id: 1631099, slug: "keegan-murray", first: "Keegan", last: "Murray", shirt: "13", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 11.4, reb: 4.9, ast: 1.6 },
    { id: 1630173, slug: "precious-achiuwa", first: "Precious", last: "Achiuwa", shirt: "9", pos: "F", cm: 203, country: "Nigeria", twoWay: false, pts: 9.6, reb: 5.5, ast: 1.2 },
    { id: 1628370, slug: "malik-monk", first: "Malik", last: "Monk", shirt: "0", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 7.9, reb: 1.3, ast: 3.3 },
    { id: 1642875, slug: "maxime-raynaud", first: "Maxime", last: "Raynaud", shirt: "42", pos: "C", cm: 216, country: "Ph\xE1p", twoWay: false, pts: 7, reb: 2.3, ast: 3 },
    { id: 1643567, slug: "emanuel-sharp", first: "Emanuel", last: "Sharp", shirt: "34", pos: "G", cm: 190, country: "Israel", twoWay: false, pts: 5.5, reb: 1.3, ast: 0.8 },
    { id: 1629216, slug: "gabe-vincent", first: "Gabe", last: "Vincent", shirt: "10", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 5, reb: 0.3, ast: 1.5 },
    { id: 1641778, slug: "leaky-black", first: "Leaky", last: "Black", shirt: "19", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 3.9, reb: 2.8, ast: 1.3 },
    { id: 1642928, slug: "dylan-cardwell", first: "Dylan", last: "Cardwell", shirt: "32", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 3.5, reb: 4.8, ast: 0.8 },
    { id: 1631342, slug: "daeqwon-plowden", first: "Daeqwon", last: "Plowden", shirt: "29", pos: "G-F", cm: 193, country: "M\u1EF9", twoWay: false, pts: 3, reb: 1, ast: 0.3 },
    { id: 1642367, slug: "jonathan-mogbo", first: "Jonathan", last: "Mogbo", shirt: "22", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: 3, reb: 2.2, ast: 0.8 },
    { id: 1642284, slug: "alex-karaban", first: "Alex", last: "Karaban", shirt: "33", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 0.8, reb: 1.2, ast: 0.3 },
    { id: 1627732, slug: "ben-simmons", first: "Ben", last: "Simmons", shirt: "25", pos: "G-F", cm: 206, country: "\xDAc", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1642951, slug: "sean-pedulla", first: "Sean", last: "Pedulla", shirt: "3", pos: "G", cm: 185, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null }
  ] },
  { abbr: "SAS", name: "San Antonio Spurs", east: false, slug: "spurs", team: 1610612759, color: "#263243", trim: "#68eadb", roster: [
    { id: 1641705, slug: "victor-wembanyama", first: "Victor", last: "Wembanyama", shirt: "1", pos: "F-C", cm: 224, country: "Ph\xE1p", twoWay: false, pts: 31.6, reb: 12.3, ast: 3 },
    { id: 1642844, slug: "dylan-harper", first: "Dylan", last: "Harper", shirt: "2", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 18.9, reb: 4.9, ast: 4.3 },
    { id: 1642264, slug: "stephon-castle", first: "Stephon", last: "Castle", shirt: "5", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 17.6, reb: 5.5, ast: 6.4 },
    { id: 1628368, slug: "deaaron-fox", first: "De'Aaron", last: "Fox", shirt: "4", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 12.7, reb: 4, ast: 5.8 },
    { id: 1630170, slug: "devin-vassell", first: "Devin", last: "Vassell", shirt: "24", pos: "G-F", cm: 196, country: "M\u1EF9", twoWay: false, pts: 11.9, reb: 3.8, ast: 3.1 },
    { id: 1630577, slug: "julian-champagnie", first: "Julian", last: "Champagnie", shirt: "30", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 10.8, reb: 4.6, ast: 1.7 },
    { id: 1629640, slug: "keldon-johnson", first: "Keldon", last: "Johnson", shirt: "3", pos: "F-G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 8.3, reb: 5.2, ast: 2.2 },
    { id: 203084, slug: "harrison-barnes", first: "Harrison", last: "Barnes", shirt: "40", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 4.8, reb: 1.2, ast: 0.9 },
    { id: 1628436, slug: "luke-kornet", first: "Luke", last: "Kornet", shirt: "7", pos: "C-F", cm: 216, country: "M\u1EF9", twoWay: false, pts: 3.9, reb: 3.8, ast: 1.3 },
    { id: 1642868, slug: "carter-bryant", first: "Carter", last: "Bryant", shirt: "11", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 3.8, reb: 2, ast: 0.8 },
    { id: 1629162, slug: "jordan-mclaughlin", first: "Jordan", last: "McLaughlin", shirt: "0", pos: "G", cm: 180, country: "M\u1EF9", twoWay: false, pts: 2.9, reb: 1.5, ast: 1.3 },
    { id: 1643542, slug: "tarris-reed-jr", first: "Tarris", last: "Reed Jr.", shirt: "10", pos: "C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 1.8, reb: 3.4, ast: 0.3 },
    { id: 1643551, slug: "jakobi-gillespie", first: "Ja'Kobi", last: "Gillespie", shirt: "17", pos: "G", cm: 183, country: "M\u1EF9", twoWay: true, pts: 1.6, reb: 0.6, ast: 0.8 },
    { id: 1642357, slug: "david-jones-garcia", first: "David", last: "Jones Garcia", shirt: "25", pos: "G", cm: 193, country: "C\u1ED9ng h\xF2a Dominica", twoWay: true, pts: 0.9, reb: 0.4, ast: 0 },
    { id: 1643519, slug: "jayden-quaintance", first: "Jayden", last: "Quaintance", shirt: "22", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null },
    { id: 1643576, slug: "maliq-brown", first: "Maliq", last: "Brown", shirt: "15", pos: "F", cm: 203, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0.5 },
    { id: 202699, slug: "tobias-harris", first: "Tobias", last: "Harris", shirt: "23", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: null, reb: null, ast: null }
  ] },
  { abbr: "TOR", name: "Toronto Raptors", east: true, slug: "raptors", team: 1610612761, color: "#b21033", trim: "#e4c687", roster: [
    { id: 1630567, slug: "scottie-barnes", first: "Scottie", last: "Barnes", shirt: "4", pos: "F-G", cm: 203, country: "M\u1EF9", twoWay: false, pts: 29, reb: 6.6, ast: 5.6 },
    { id: 1629628, slug: "rj-barrett", first: "RJ", last: "Barrett", shirt: "9", pos: "F-G", cm: 198, country: "Canada", twoWay: false, pts: 20.6, reb: 6.2, ast: 4.2 },
    { id: 202695, slug: "kawhi-leonard", first: "Kawhi", last: "Leonard", shirt: "2", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 19.5, reb: 7.5, ast: 1.5 },
    { id: 1630193, slug: "immanuel-quickley", first: "Immanuel", last: "Quickley", shirt: "5", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 17.2, reb: 3.9, ast: 7.4 },
    { id: 1642266, slug: "jakobe-walter", first: "Ja'Kobe", last: "Walter", shirt: "14", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 11, reb: 3.8, ast: 2 },
    { id: 1642867, slug: "collin-murray-boyles", first: "Collin", last: "Murray-Boyles", shirt: "30", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 10, reb: 5.1, ast: 1.6 },
    { id: 1627751, slug: "jakob-poeltl", first: "Jakob", last: "Poeltl", shirt: "19", pos: "C", cm: 213, country: "\xC1o", twoWay: false, pts: 9.9, reb: 7.5, ast: 2 },
    { id: 1642419, slug: "jamison-battle", first: "Jamison", last: "Battle", shirt: "77", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 9.7, reb: 2.6, ast: 0.4 },
    { id: 1642347, slug: "jamal-shead", first: "Jamal", last: "Shead", shirt: "1", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 8.2, reb: 1.9, ast: 6.3 },
    { id: 1643512, slug: "allen-graves", first: "Allen", last: "Graves", shirt: "22", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 6.6, reb: 3.8, ast: 0.8 },
    { id: 1642918, slug: "alijah-martin", first: "Alijah", last: "Martin", shirt: "55", pos: "G", cm: 188, country: "M\u1EF9", twoWay: false, pts: 5, reb: 1.7, ast: 0.8 },
    { id: 1631218, slug: "trayce-jackson-davis", first: "Trayce", last: "Jackson-Davis", shirt: "32", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 3.3, reb: 2.9, ast: 0.5 },
    { id: 1641869, slug: "malachi-smith", first: "Malachi", last: "Smith", shirt: "18", pos: "G", cm: 193, country: "M\u1EF9", twoWay: true, pts: 2.4, reb: 0.8, ast: 0.8 },
    { id: 1643558, slug: "jaden-bradley", first: "Jaden", last: "Bradley", shirt: "8", pos: "G", cm: 190, country: "M\u1EF9", twoWay: false, pts: 1.8, reb: 0.6, ast: 0.9 },
    { id: 203937, slug: "kyle-anderson", first: "Kyle", last: "Anderson", shirt: "13", pos: "F-G", cm: 203, country: "M\u1EF9", twoWay: false, pts: 1.5, reb: 1.3, ast: 1.5 },
    { id: 1641755, slug: "kevin-mccullar-jr", first: "Kevin", last: "McCullar Jr.", shirt: "11", pos: "G", cm: 198, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1642927, slug: "nate-bittle", first: "Nate", last: "Bittle", shirt: "12", pos: "C", cm: 213, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0 }
  ] },
  { abbr: "UTA", name: "Utah Jazz", east: false, slug: "jazz", team: 1610612762, color: "#462e99", trim: "#d1ecff", roster: [
    { id: 1641718, slug: "keyonte-george", first: "Keyonte", last: "George", shirt: "3", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 21.2, reb: 4, ast: 6.6 },
    { id: 1628374, slug: "lauri-markkanen", first: "Lauri", last: "Markkanen", shirt: "23", pos: "F-C", cm: 216, country: "Ph\u1EA7n Lan", twoWay: false, pts: 18.7, reb: 6.6, ast: 1.8 },
    { id: 1643408, slug: "darryn-peterson", first: "Darryn", last: "Peterson", shirt: "22", pos: "G", cm: 198, country: "M\u1EF9", twoWay: false, pts: 16.4, reb: 4.2, ast: 4 },
    { id: 1628991, slug: "jaren-jackson-jr", first: "Jaren", last: "Jackson Jr.", shirt: "20", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 16.3, reb: 5, ast: 2 },
    { id: 1642846, slug: "ace-bailey", first: "Ace", last: "Bailey", shirt: "19", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 14.2, reb: 5.9, ast: 2 },
    { id: 1641729, slug: "brice-sensabaugh", first: "Brice", last: "Sensabaugh", shirt: "28", pos: "F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 11.4, reb: 3.4, ast: 1.9 },
    { id: 1629637, slug: "jaxson-hayes", first: "Jaxson", last: "Hayes", shirt: "11", pos: "C-F", cm: 213, country: "M\u1EF9", twoWay: false, pts: 10, reb: 6.6, ast: 1.8 },
    { id: 1630560, slug: "cam-thomas", first: "Cam", last: "Thomas", shirt: "24", pos: "G", cm: 190, country: "Nh\u1EADt B\u1EA3n", twoWay: false, pts: 8.5, reb: 1.8, ast: 2.5 },
    { id: 1628964, slug: "mo-bamba", first: "Mo", last: "Bamba", shirt: "44", pos: "C", cm: 213, country: "M\u1EF9", twoWay: false, pts: 7.6, reb: 6.2, ast: 0.9 },
    { id: 203994, slug: "jusuf-nurkic", first: "Jusuf", last: "Nurki\u0107", shirt: "30", pos: "C", cm: 213, country: "Bosnia v\xE0 Herzegovina", twoWay: false, pts: 7.2, reb: 8.2, ast: 8 },
    { id: 1629004, slug: "svi-mykhailiuk", first: "Svi", last: "Mykhailiuk", shirt: "10", pos: "G-F", cm: 198, country: "Ukraine", twoWay: false, pts: 7.2, reb: 2.5, ast: 1.7 },
    { id: 1642268, slug: "isaiah-collier", first: "Isaiah", last: "Collier", shirt: "8", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 6.7, reb: 3.1, ast: 4.1 },
    { id: 1630182, slug: "josh-green", first: "Josh", last: "Green", shirt: "5", pos: "G", cm: 198, country: "\xDAc", twoWay: false, pts: 4.4, reb: 1.8, ast: 1 },
    { id: 1642271, slug: "kyle-filipowski", first: "Kyle", last: "Filipowski", shirt: "2", pos: "C", cm: 211, country: "M\u1EF9", twoWay: false, pts: 4.4, reb: 3.6, ast: 0.9 },
    { id: 1629006, slug: "josh-okogie", first: "Josh", last: "Okogie", shirt: "21", pos: "G", cm: 193, country: "Nigeria", twoWay: false, pts: 3.9, reb: 2.5, ast: 1 },
    { id: 1631127, slug: "harrison-ingram", first: "Harrison", last: "Ingram", shirt: "00", pos: "F", cm: 196, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0 },
    { id: 1643265, slug: "jonas-aidoo", first: "Jonas", last: "Aidoo", shirt: "25", pos: "C", cm: 211, country: "M\u1EF9", twoWay: true, pts: 0, reb: 1, ast: 0 },
    { id: 1641723, slug: "kobe-bufkin", first: "Kobe", last: "Bufkin", shirt: "0", pos: "G", cm: 196, country: "M\u1EF9", twoWay: true, pts: 0, reb: 0, ast: 0 }
  ] },
  { abbr: "WAS", name: "Washington Wizards", east: true, slug: "wizards", team: 1610612764, color: "#1c3a67", trim: "#ff594f", roster: [
    { id: 203076, slug: "anthony-davis", first: "Anthony", last: "Davis", shirt: "23", pos: "F-C", cm: 208, country: "M\u1EF9", twoWay: false, pts: 25, reb: 10.8, ast: 2.6 },
    { id: 1642273, slug: "kyshawn-george", first: "Kyshawn", last: "George", shirt: "18", pos: "F", cm: 203, country: "Th\u1EE5y S\u0129", twoWay: false, pts: 18.1, reb: 4.7, ast: 4.5 },
    { id: 1629027, slug: "trae-young", first: "Trae", last: "Young", shirt: "3", pos: "G", cm: 185, country: "M\u1EF9", twoWay: false, pts: 17.6, reb: 2.7, ast: 9.1 },
    { id: 1643407, slug: "aj-dybantsa", first: "AJ", last: "Dybantsa", shirt: "4", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 17.4, reb: 7.6, ast: 3 },
    { id: 1642259, slug: "alex-sarr", first: "Alex", last: "Sarr", shirt: "20", pos: "C", cm: 213, country: "Ph\xE1p", twoWay: false, pts: 9.9, reb: 6.2, ast: 1.5 },
    { id: 1642848, slug: "tre-johnson", first: "Tre", last: "Johnson", shirt: "12", pos: "G", cm: 196, country: "M\u1EF9", twoWay: false, pts: 8.4, reb: 1.7, ast: 0.8 },
    { id: 1630551, slug: "justin-champagnie", first: "Justin", last: "Champagnie", shirt: "9", pos: "G-F", cm: 198, country: "M\u1EF9", twoWay: false, pts: 7.3, reb: 7.5, ast: 1.3 },
    { id: 1641731, slug: "bilal-coulibaly", first: "Bilal", last: "Coulibaly", shirt: "0", pos: "G", cm: 201, country: "Ph\xE1p", twoWay: false, pts: 6.7, reb: 3.9, ast: 0.8 },
    { id: 1642267, slug: "bub-carrington", first: "Bub", last: "Carrington", shirt: "7", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 4.1, reb: 1.3, ast: 1.7 },
    { id: 203114, slug: "khris-middleton", first: "Khris", last: "Middleton", shirt: "22", pos: "F", cm: 201, country: "M\u1EF9", twoWay: false, pts: 3.9, reb: 1.9, ast: 1.1 },
    { id: 1629028, slug: "deandre-ayton", first: "Deandre", last: "Ayton", shirt: "8", pos: "C", cm: 213, country: "Bahamas", twoWay: false, pts: 3.5, reb: 3.9, ast: 0.6 },
    { id: 1642860, slug: "will-riley", first: "Will", last: "Riley", shirt: "27", pos: "F", cm: 206, country: "M\u1EF9", twoWay: false, pts: 3.5, reb: 1.1, ast: 0.5 },
    { id: 1630264, slug: "anthony-gill", first: "Anthony", last: "Gill", shirt: "16", pos: "F", cm: 203, country: "M\u1EF9", twoWay: false, pts: 1, reb: 0.8, ast: 0.1 },
    { id: 1643590, slug: "felix-okpara", first: "Felix", last: "Okpara", shirt: "34", pos: "C", cm: 211, country: "Nigeria", twoWay: true, pts: 1, reb: 0.7, ast: 0 },
    { id: 1630544, slug: "tre-mann", first: "Tre", last: "Mann", shirt: "1", pos: "G", cm: 193, country: "M\u1EF9", twoWay: false, pts: 1, reb: 0.3, ast: 0.4 },
    { id: 1642364, slug: "jamir-watkins", first: "Jamir", last: "Watkins", shirt: "5", pos: "F", cm: 196, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1642578, slug: "john-ukomadu", first: "John", last: "Ukomadu", shirt: "14", pos: "F", cm: 201, country: "M\u1EF9", twoWay: true, pts: null, reb: null, ast: null },
    { id: 1641774, slug: "tristan-vukcevic", first: "Tristan", last: "Vuk\u010Devi\u0107", shirt: "00", pos: "F", cm: 213, country: "\xDD", twoWay: false, pts: null, reb: null, ast: null }
  ] }
];

// nguon-goc/lib/nba-2026.ts
var nbaSeries = "nba-2627";
var five = "NBA 5";
var rosterUrl = (team) => "https://www.nba.com/team/" + team.team + "/" + team.slug + "/roster";
var nbaTeams = nba_2026_data_default.map((t) => ({
  id: "nba-" + t.abbr.toLowerCase(),
  name: t.name,
  short: t.abbr,
  color: t.color,
  secondary: t.trim,
  story: t.east ? "Mi\u1EC1n \u0110\xF4ng" : "Mi\u1EC1n T\xE2y"
}));
var espn = {
  1643022: 4683730,
  1643563: 5105462,
  1643539: 5105571
};
var notes = {
  1642578: "wizards",
  1643265: "jazz",
  1643572: "hawks"
};
var media = "https://www.nba.com/gamenotes/";
var nbaCards = nba_2026_data_default.flatMap(
  (t, i) => t.roster.map((p) => {
    const id = p.id, name = p.first + " " + p.last;
    const changed = id === 1629008 || id === 1629611;
    const fact = [
      name + " thi \u0111\u1EA5u cho " + t.name + " \u1EDF " + nbaTeams[i].story.toLowerCase() + (p.twoWay ? " theo h\u1EE3p \u0111\u1ED3ng hai chi\u1EC1u." : "."),
      changed ? "S\u1ED1 \xE1o theo danh b\u1EA1 NBA t\u1EA1i ng\xE0y ch\u1ED1t, c\xF3 th\u1EC3 thay \u0111\u1ED5i sau khi chuy\u1EC3n \u0111\u1ED9i." : ""
    ].join(" ").trim();
    return {
      collection: nbaSeries,
      id: nbaSeries + "-" + id,
      club: nbaTeams[i].id,
      name,
      short: p.last,
      number: p.shirt,
      position: p.pos,
      season: "2026/27",
      edition: "Base",
      rarity: "Base",
      country: p.country,
      fact,
      source: "https://www.nba.com/player/" + id + "/" + p.slug,
      portrait: espn[id] ? "https://a.espncdn.com/i/headshots/nba/players/full/" + espn[id] + ".png" : id === 1642578 ? media + "wizards.pdf#page=39" : "https://cdn.nba.com/headshots/nba/latest/1040x760/" + id + ".png",
      hoops: {
        cm: p.cm,
        twoWay: p.twoWay,
        pts: p.pts,
        reb: p.reb,
        ast: p.ast,
        changed,
        roster: notes[id] ? media + notes[id] + ".pdf" : rosterUrl(t),
        photoSource: espn[id] ? "ESPN" : id === 1642578 ? "Washington Wizards" : "NBA.com"
      }
    };
  })
);
var nbaById = (id) => nbaCards.find((c) => c.id === nbaSeries + "-" + id);
var nbaStars = [1629029, 1641705, 1630162].map(nbaById);
var sampleFive = [1629029, 1630162, 1628369, 203507, 1641705].map(
  (x) => nbaById(x).id
);

// nguon-goc/lib/epl-2026.ts
var countries = {
  ar: "Argentina",
  at: "\xC1o",
  ba: "Bosnia v\xE0 Herzegovina",
  be: "B\u1EC9",
  bf: "Burkina Faso",
  br: "Brazil",
  cd: "CHDC Congo",
  ch: "Th\u1EE5y S\u0129",
  ci: "B\u1EDD Bi\u1EC3n Ng\xE0",
  cm: "Cameroon",
  co: "Colombia",
  cz: "S\xE9c",
  de: "\u0110\u1EE9c",
  dk: "\u0110an M\u1EA1ch",
  dz: "Algeria",
  ec: "Ecuador",
  eg: "Ai C\u1EADp",
  es: "T\xE2y Ban Nha",
  fr: "Ph\xE1p",
  "gb-eng": "Anh",
  "gb-nir": "B\u1EAFc Ireland",
  "gb-sct": "Scotland",
  "gb-wls": "X\u1EE9 Wales",
  gh: "Ghana",
  gm: "Gambia",
  gr: "Hy L\u1EA1p",
  hr: "Croatia",
  ht: "Haiti",
  hu: "Hungary",
  ie: "Ireland",
  il: "Israel",
  it: "\xDD",
  jm: "Jamaica",
  jp: "Nh\u1EADt B\u1EA3n",
  ma: "Ma-r\u1ED1c",
  ml: "Mali",
  mz: "Mozambique",
  ng: "Nigeria",
  nl: "H\xE0 Lan",
  no: "Na Uy",
  nz: "New Zealand",
  pl: "Ba Lan",
  pt: "B\u1ED3 \u0110\xE0o Nha",
  py: "Paraguay",
  rs: "Serbia",
  se: "Th\u1EE5y \u0110i\u1EC3n",
  si: "Slovenia",
  sn: "Senegal",
  tr: "Th\u1ED5 Nh\u0129 K\u1EF3",
  ua: "Ukraina",
  us: "M\u1EF9",
  uy: "Uruguay",
  uz: "Uzbekistan"
};
var teams2 = [
  { id: "arsenal", short: "ARS", name: "Arsenal", color: "#C52A39", secondary: "#F2C8AA", players: [
    [223340, "Bukayo Saka", "bukayo-saka", 7, "FW", "gb-eng", 7, 596, 3, 0, 4, 0],
    [204480, "Declan Rice", "declan-rice", 41, "MF", "gb-eng", 12, 1031, 0, 6, 7, 0],
    [184029, "Martin \xD8degaard", "martin-degaard", 8, "MF", "no", 14, 1121, 3, 1, 7, 0],
    [224117, "Viktor Gy\xF6keres", "viktor-gy-keres", 14, "FW", "se", 2, 326, 0, 1, 2, 0],
    [226597, "Gabriel Magalh\xE3es", "gabriel-dos-santos-magalh-es", 6, "DF", "br", 14, 1260, 2, 0, 7, 0],
    [154561, "David Raya", "david-raya", 1, "GK", "es", 14, 1239, 0, 0, 7, 30],
    [462424, "William Saliba", "william-saliba", 2, "DF", "fr", 1, 90, 0, 0, 0, 0],
    [219847, "Kai Havertz", "kai-havertz", 29, "FW", "de", 12, 976, 4, 1, 6, 0],
    [445122, "Jurri\xEBn Timber", "jurri-n-timber", 12, "DF", "nl", 6, 634, 1, 0, 2, 0],
    [232413, "Eberechi Eze", "eberechi-eze", 10, "MF", "gb-eng", 5, 511, 2, 1, 1, 0],
    [208706, "Bruno Guimar\xE3es", "bruno-guimar-es-rodriguez-moura", 39, "MF", "br", 8, 685, 2, 0, 4, 0],
    [466075, "Riccardo Calafiori", "riccardo-calafiori", 33, "DF", "it", 12, 962, 1, 2, 6, 0],
    [481655, "Mart\xEDn Zubimendi", "mart-n-zubimendi", 36, "MF", "es", 0, 100, 0, 0, 0, 0],
    [199798, "Ezri Konsa", "ezri-konsa", 15, "DF", "gb-eng", 11, 1001, 1, 0, 5, 0],
    [248857, "Noni Madueke", "noni-madueke", 20, "FW", "gb-eng", 8, 744, 2, 1, 4, 0]
  ] },
  { id: "aston-villa", short: "AVL", name: "Aston Villa", color: "#79173d", secondary: "#9acfe1", players: [
    [122806, "John McGinn", "john-mcginn", 7, "MF", "gb-sct", 12, 1064, 2, 4, 2, 0],
    [517052, "Nicolas Jackson", "nicolas-jackson", 11, "FW", "sn", 13, 1008, 6, 1, 3, 0],
    [119090, "Leon Goretzka", "leon-goretzka", 27, "MF", "de", 3, 298, 1, 0, 1, 0],
    [226944, "Boubacar Kamara", "boubacar-kamara", 8, "MF", "fr", 13, 1106, 0, 1, 4, 0],
    [184667, "Victor Lindel\xF6f", "victor-lindel-f", 3, "DF", "se", 13, 1170, 0, 0, 2, 0],
    [433969, "Zion Suzuki", "zion-suzuki", 1, "GK", "jp", 13, 1170, 0, 0, 3, 41],
    [441302, "Ian Maatsen", "ian-maatsen", 22, "DF", "nl", 11, 965, 0, 0, 2, 0],
    [199796, "Matty Cash", "matty-cash", 2, "DF", "pl", 9, 813, 0, 1, 2, 0],
    [244954, "Pau Torres", "pau-torres", 14, "DF", "es", 10, 830, 0, 1, 1, 0],
    [449871, "Amadou Onana", "amadou-onana", 24, "MF", "be", 0, 0, 0, 0, 0, 0],
    [195546, "Emiliano Buend\xEDa", "emiliano-buend-a", 10, "MF", "ar", 9, 777, 1, 3, 2, 0],
    [149484, "Tyrone Mings", "tyrone-mings", 5, "DF", "gb-eng", 4, 441, 0, 0, 2, 0],
    [214590, "Aaron Wan-Bissaka", "aaron-wan-bissaka", 29, "DF", "cd", 4, 363, 0, 0, 2, 0],
    [493105, "Alejandro Garnacho", "alejandro-garnacho", 17, "FW", "ar", 0, 34, 0, 0, 0, 0],
    [173879, "Tammy Abraham", "tammy-abraham", 18, "FW", "gb-eng", 0, 71, 0, 0, 0, 0]
  ] },
  { id: "bournemouth", short: "BOU", name: "AFC Bournemouth", color: "#b31d38", secondary: "#252733", players: [
    [444102, "Evanilson", "francisco-evanilson-de-lima-barbosa", 9, "FW", "br", 14, 1179, 6, 5, 7, 0],
    [222683, "Justin Kluivert", "justin-kluivert", 19, "FW", "nl", 9, 706, 3, 2, 6, 0],
    [201658, "Marcus Tavernier", "marcus-tavernier", 16, "MF", "gb-eng", 13, 1123, 6, 1, 4, 0],
    [457569, "Djordje Petrovic", "djordje-petrovic", 1, "GK", "rs", 14, 1260, 0, 0, 5, 25],
    [463981, "James Hill", "james-hill", 5, "DF", "gb-eng", 14, 1260, 0, 1, 5, 0],
    [483067, "Ant\xF3nio Silva", "ant-nio-jo-o-pereira-de-albuquerque-tavares-da-silva", 14, "DF", "pt", 14, 1260, 0, 0, 5, 0],
    [494521, "Adrien Truffert", "adrien-truffert", 3, "DF", "fr", 14, 1253, 0, 1, 5, 0],
    [499604, "Rayan", "rayan-vitor-simpl-cio-rocha", 37, "FW", "br", 14, 1179, 1, 0, 5, 0],
    [54469, "Adam Smith", "adam-smith", 15, "DF", "gb-eng", 14, 1169, 0, 0, 5, 0],
    [200785, "Tyler Adams", "tyler-adams", 12, "MF", "us", 12, 1037, 0, 0, 5, 0],
    [503139, "Alex Scott", "alex-scott", 8, "MF", "gb-eng", 7, 626, 1, 3, 2, 0],
    [158499, "Ryan Christie", "ryan-christie", 10, "MF", "gb-sct", 7, 588, 0, 1, 4, 0],
    [155408, "Lewis Cook", "lewis-cook", 4, "MF", "gb-eng", 4, 425, 0, 1, 4, 0],
    [560262, "Junior Kroupi", "junior-kroupi", 22, "FW", "fr", 2, 215, 0, 1, 1, 0],
    [111317, "David Brooks", "david-brooks", 7, "MF", "gb-wls", 1, 144, 0, 0, 0, 0]
  ] },
  { id: "brentford", short: "BRE", name: "Brentford", color: "#b7203b", secondary: "#f6f0ec", players: [
    [502500, "Igor Thiago", "igor-thiago-nascimento-rodrigues", 9, "FW", "br", 11, 914, 3, 3, 3, 0],
    [513418, "Kevin Schade", "kevin-schade", 7, "MF", "de", 10, 951, 4, 2, 3, 0],
    [200720, "Caoimh\xEDn Kelleher", "caoimh-n-kelleher", 1, "GK", "ie", 14, 1260, 0, 0, 5, 48],
    [440089, "Mikkel Damsgaard", "mikkel-damsgaard", 24, "MF", "dk", 7, 685, 0, 1, 4, 0],
    [191866, "Kristoffer Ajer", "kristoffer-ajer", 20, "DF", "no", 14, 1260, 2, 0, 5, 0],
    [204580, "Vitaly Janelt", "vitaly-janelt", 27, "MF", "de", 13, 1150, 3, 0, 5, 0],
    [607464, "Michael Kayode", "michael-kayode", 33, "DF", "it", 13, 1101, 1, 1, 5, 0],
    [249231, "Keane Lewis-Potter", "keane-lewis-potter", 23, "FW", "gb-eng", 14, 1080, 4, 1, 5, 0],
    [513545, "Mamadou Sangar\xE9", "mamadou-sangar", 18, "MF", "ml", 10, 841, 0, 2, 3, 0],
    [444180, "Jaidon Anthony", "jaidon-anthony", 19, "FW", "gb-eng", 9, 783, 1, 4, 4, 0],
    [533463, "Dango Ouattara", "dango-ouattara", 11, "FW", "bf", 10, 771, 2, 4, 4, 0],
    [444765, "Sepp van den Berg", "sepp-van-den-berg", 4, "DF", "nl", 8, 678, 0, 0, 3, 0],
    [207283, "Mathias Jensen", "mathias-jensen", 8, "MF", "dk", 4, 373, 0, 2, 2, 0],
    [432830, "Nathan Collins", "nathan-collins", 22, "DF", "ie", 3, 241, 0, 0, 1, 0],
    [244858, "F\xE1bio Carvalho", "f-bio-leandro-freitas-gouveia-de-carvalho", 14, "MF", "pt", 0, 22, 2, 1, 0, 0]
  ] },
  { id: "brighton", short: "BHA", name: "Brighton & Hove Albion", color: "#1164bd", secondary: "#F4F9FF", players: [
    [451340, "Kaoru Mitoma", "kaoru-mitoma", 7, "MF", "jp", 0, 0, 0, 0, 0, 0],
    [83299, "Lewis Dunk", "lewis-dunk", 5, "DF", "gb-eng", 9, 839, 1, 0, 5, 0],
    [60307, "Pascal Gro\xDF", "pascal-gro", 13, "MF", "de", 14, 1240, 4, 6, 9, 0],
    [489639, "Bart Verbruggen", "bart-verbruggen", 1, "GK", "nl", 14, 1260, 0, 0, 9, 37],
    [610799, "Luka Vuskovic", "luka-vuskovic", 44, "DF", "hr", 14, 1200, 1, 2, 9, 0],
    [514254, "Diego G\xF3mez", "diego-g-mez", 25, "MF", "py", 14, 1175, 2, 3, 10, 0],
    [465730, "Maxim De Cuyper", "maxim-de-cuyper", 29, "DF", "be", 14, 1138, 2, 4, 9, 0],
    [509416, "Yasin Ayari", "yasin-ayari", 26, "MF", "se", 12, 997, 3, 1, 9, 0],
    [204120, "Olivier Boscagli", "olivier-boscagli", 21, "DF", "fr", 12, 893, 0, 1, 8, 0],
    [647850, "Charalampos Kostoulas", "charalampos-kostoulas", 19, "FW", "gr", 10, 843, 3, 4, 6, 0],
    [592984, "Chema Andr\xE9s", "jos-mar-a-andr-s-baixauli", 14, "MF", "es", 10, 810, 1, 1, 6, 0],
    [231416, "Ferdi Kad\u0131o\u011Flu", "ferdi-kad-o-lu", 24, "DF", "tr", 10, 750, 0, 0, 6, 0],
    [463067, "Georginio Rutter", "georginio-rutter", 10, "FW", "fr", 4, 415, 0, 2, 3, 0],
    [592031, "Yankuba Minteh", "yankuba-minteh", 11, "FW", "gm", 0, 76, 0, 0, 0, 0],
    [532529, "Jack Hinshelwood", "jack-hinshelwood", 8, "MF", "gb-eng", 2, 270, 3, 0, 2, 0]
  ] },
  { id: "chelsea", short: "CHE", name: "Chelsea", color: "#2454AF", secondary: "#A6CCEF", players: [
    [244851, "Cole Palmer", "cole-palmer", 10, "MF", "gb-eng", 14, 1230, 3, 5, 3, 0],
    [486672, "Mois\xE9s Caicedo", "mois-s-caicedo", 25, "MF", "ec", 9, 731, 1, 1, 3, 0],
    [225796, "Reece James", "reece-james", 24, "DF", "gb-eng", 3, 292, 0, 0, 0, 0],
    [244850, "Morgan Rogers", "morgan-rogers", 17, "MF", "gb-eng", 14, 1240, 5, 2, 3, 0],
    [475168, "Jo\xE3o Pedro", "jo-o-pedro-junqueira-de-jesus", 9, "FW", "br", 6, 521, 5, 3, 1, 0],
    [98980, "Emiliano Mart\xEDnez", "emiliano-mart-nez", 1, "GK", "ar", 10, 884, 0, 0, 2, 36],
    [247632, "Pedro Neto", "pedro-lomba-neto", 7, "FW", "pt", 12, 1026, 3, 4, 3, 0],
    [460028, "Levi Colwill", "levi-colwill", 6, "DF", "gb-eng", 12, 1050, 1, 0, 3, 0],
    [577016, "Josh Acheampong", "josh-acheampong", 34, "DF", "gb-eng", 9, 855, 0, 1, 3, 0],
    [514356, "Rom\xE9o Lavia", "rom-o-lavia", 45, "MF", "be", 10, 802, 1, 1, 2, 0],
    [444463, "Wesley Fofana", "wesley-fofana", 3, "DF", "fr", 8, 637, 0, 1, 1, 0],
    [437499, "Maxence Lacroix", "maxence-lacroix", 5, "DF", "fr", 7, 634, 0, 1, 1, 0],
    [482609, "Malo Gusto", "malo-gusto", 27, "DF", "fr", 4, 400, 0, 0, 0, 0],
    [624773, "Est\xEAv\xE3o", "est-v-o-willian-almeida-de-oliveira-gon-alves", 41, "FW", "br", 2, 276, 2, 0, 1, 0],
    [50175, "Danny Welbeck", "danny-welbeck", 18, "FW", "gb-eng", 3, 271, 0, 0, 1, 0]
  ] },
  { id: "coventry", short: "COV", name: "Coventry City", color: "#4481ae", secondary: "#C8E4F7", players: [
    [230730, "Brandon Thomas-Asante", "brandon-thomas-asante", 23, "FW", "gh", 7, 709, 2, 3, 3, 0],
    [480457, "Jack Rudoni", "jack-rudoni", 5, "MF", "gb-eng", 13, 1062, 4, 3, 3, 0],
    [472739, "Carl Rushworth", "carl-rushworth", 19, "GK", "gb-eng", 14, 1260, 0, 1, 2, 38],
    [451284, "Milan van Ewijk", "milan-van-ewijk", 27, "DF", "nl", 13, 1142, 0, 1, 1, 0],
    [231065, "Ethan Pinnock", "ethan-pinnock", 2, "DF", "jm", 12, 1092, 0, 0, 2, 0],
    [461102, "Bobby Thomas", "bobby-thomas", 4, "DF", "gb-eng", 12, 1036, 0, 0, 3, 0],
    [173878, "Jay Dasilva", "jay-dasilva", 3, "DF", "gb-wls", 11, 1029, 1, 1, 1, 0],
    [168144, "Matt Grimes", "matt-grimes", 6, "MF", "gb-eng", 11, 958, 0, 0, 2, 0],
    [501459, "Tatsuhiro Sakamoto", "tatsuhiro-sakamoto", 7, "MF", "jp", 8, 731, 2, 0, 1, 0],
    [566213, "Stephen Mfuni", "stephen-mfuni", 12, "DF", "gb-eng", 7, 667, 1, 0, 2, 0],
    [661888, "Caleb Yirenkyi", "caleb-yirenkyi", 8, "MF", "gh", 8, 647, 0, 0, 3, 0],
    [210156, "Taiwo Awoniyi", "taiwo-awoniyi", 14, "FW", "ng", 6, 487, 2, 0, 0, 0],
    [226965, "Victor Torp", "victor-torp", 29, "MF", "dk", 5, 476, 0, 1, 1, 0],
    [428580, "Frank Onyeka", "frank-onyeka", 16, "MF", "ng", 5, 473, 0, 0, 1, 0],
    [241293, "Ephron Mason-Clark", "ephron-mason-clark", 10, "MF", "jm", 5, 367, 0, 0, 1, 0]
  ] },
  { id: "crystal-palace", short: "CRY", name: "Crystal Palace", color: "#2144a0", secondary: "#d6485e", players: [
    [496221, "Adam Wharton", "adam-wharton", 20, "MF", "gb-eng", 14, 1240, 1, 1, 1, 0],
    [172649, "Dean Henderson", "dean-henderson", 1, "GK", "gb-eng", 9, 810, 0, 0, 0, 42],
    [209400, "Daichi Kamada", "daichi-kamada", 18, "MF", "jp", 14, 1218, 1, 3, 1, 0],
    [427623, "Chris Richards", "chris-richards", 26, "DF", "us", 14, 1260, 0, 0, 1, 0],
    [244723, "Tyrick Mitchell", "tyrick-mitchell", 3, "DF", "gb-eng", 13, 1098, 2, 0, 1, 0],
    [651426, "Jaydee Canvot", "jaydee-canvot", 6, "DF", "fr", 10, 917, 0, 0, 1, 0],
    [488024, "Y\xE9remy Pino", "y-remy-pino", 10, "MF", "es", 12, 906, 3, 4, 3, 0],
    [570794, "Anan Khalaili", "anan-khalaili", 25, "DF", "il", 9, 876, 1, 0, 1, 0],
    [247412, "J\xF8rgen Strand Larsen", "j-rgen-strand-larsen", 22, "FW", "no", 8, 712, 3, 2, 1, 0],
    [220362, "Axel Disasi", "axel-disasi", 5, "DF", "fr", 8, 679, 0, 1, 0, 0],
    [433154, "Dwight McNeil", "dwight-mcneil", 11, "FW", "gb-eng", 6, 536, 0, 0, 1, 0],
    [152551, "Jefferson Lerma", "jefferson-lerma", 8, "MF", "co", 4, 405, 1, 0, 0, 0],
    [205533, "Eddie Nketiah", "eddie-nketiah", 9, "FW", "gb-eng", 3, 316, 1, 1, 0, 0],
    [231747, "Jean-Philippe Mateta", "jean-philippe-mateta", 14, "FW", "fr", 5, 309, 3, 0, 2, 0],
    [223723, "Takehiro Tomiyasu", "takehiro-tomiyasu", 17, "DF", "jp", 2, 189, 0, 0, 0, 0]
  ] },
  { id: "everton", short: "EVE", name: "Everton", color: "#143c96", secondary: "#DAE4F7", players: [
    [111234, "Jordan Pickford", "jordan-pickford", 1, "GK", "gb-eng", 14, 1260, 0, 0, 4, 38],
    [114283, "Jack Grealish", "jack-grealish", 10, "MF", "gb-eng", 6, 617, 0, 0, 1, 0],
    [480455, "Jarrad Branthwaite", "jarrad-branthwaite", 4, "DF", "gb-eng", 13, 1159, 0, 1, 4, 0],
    [215413, "Kiernan Dewsbury-Hall", "kiernan-dewsbury-hall", 8, "MF", "gb-eng", 14, 1231, 4, 2, 4, 0],
    [586309, "Thierno Barry", "thierno-barry", 11, "FW", "fr", 14, 1180, 7, 2, 4, 0],
    [224967, "Vitalii Mykolenko", "vitalii-mykolenko", 16, "DF", "ua", 13, 1153, 0, 1, 4, 0],
    [232928, "James Garner", "james-garner", 37, "MF", "gb-eng", 13, 1132, 0, 0, 3, 0],
    [609873, "Harrison Armstrong", "harrison-armstrong", 45, "MF", "gb-eng", 11, 993, 0, 1, 4, 0],
    [17761, "James Tarkowski", "james-tarkowski", 6, "DF", "gb-eng", 11, 939, 1, 1, 4, 0],
    [513466, "Merlin R\xF6hl", "merlin-r-hl", 34, "MF", "de", 10, 836, 0, 0, 2, 0],
    [550615, "Tyrique George", "tyrique-george", 19, "FW", "gb-eng", 8, 705, 1, 1, 3, 0],
    [512462, "Jake O'Brien", "jake-o-brien", 15, "DF", "ie", 5, 486, 1, 0, 1, 0],
    [242898, "Brennan Johnson", "brennan-johnson", 22, "FW", "gb-wls", 5, 436, 0, 0, 2, 0],
    [154043, "Ainsley Maitland-Niles", "ainsley-maitland-niles", 2, "MF", "gb-eng", 5, 374, 1, 1, 2, 0],
    [106611, "Michael Keane", "michael-keane", 5, "DF", "gb-eng", 3, 323, 0, 0, 0, 0]
  ] },
  { id: "fulham", short: "FUL", name: "Fulham", color: "#272533", secondary: "#E6E7E8", players: [
    [153133, "Alex Iwobi", "alex-iwobi", 17, "FW", "ng", 13, 1058, 1, 1, 5, 0],
    [80201, "Bernd Leno", "bernd-leno", 1, "GK", "de", 14, 1260, 0, 0, 3, 37],
    [169528, "Antonee Robinson", "antonee-robinson", 33, "DF", "us", 11, 1019, 0, 1, 3, 0],
    [232892, "Calvin Bassey", "calvin-bassey", 3, "DF", "ng", 14, 1260, 0, 1, 3, 0],
    [207189, "Sander Berge", "sander-berge", 16, "MF", "no", 12, 1096, 0, 1, 3, 0],
    [463210, "Shea Charles", "shea-charles", 19, "MF", "gb-nir", 12, 1081, 0, 1, 4, 0],
    [577725, "Josh King", "josh-king", 24, "MF", "gb-eng", 13, 1063, 2, 2, 6, 0],
    [442299, "David Affengruber", "david-affengruber", 22, "DF", "at", 11, 990, 0, 0, 3, 0],
    [551466, "Gonzalo Garc\xEDa", "gonzalo-garc-a", 7, "FW", "es", 11, 910, 1, 0, 6, 0],
    [166477, "Timothy Castagne", "timothy-castagne", 21, "DF", "be", 10, 823, 0, 2, 5, 0],
    [477555, "Oscar Bobb", "oscar-bobb", 14, "MF", "no", 11, 805, 1, 1, 7, 0],
    [244042, "Rodrigo Muniz", "rodrigo-muniz-carvalho", 9, "FW", "br", 4, 429, 4, 1, 0, 0],
    [184349, "Ryan Sessegnon", "ryan-sessegnon", 30, "MF", "gb-eng", 5, 402, 1, 0, 0, 0],
    [174874, "Joachim Andersen", "joachim-andersen", 5, "DF", "dk", 2, 190, 0, 0, 0, 0],
    [209289, "Emile Smith Rowe", "emile-smith-rowe", 32, "MF", "gb-eng", 0, 41, 0, 0, 0, 0]
  ] },
  { id: "hull-city", short: "HUL", name: "Hull City", color: "#cb780b", secondary: "#1a1922", players: [
    [169432, "Oliver McBurnie", "oliver-mcburnie", 9, "FW", "gb-sct", 13, 1149, 6, 4, 5, 0],
    [473284, "Konstantinos Tzolakis", "konstantinos-tzolakis", 19, "GK", "gr", 14, 1260, 0, 0, 5, 61],
    [146426, "Semi Ajayi", "semi-ajayi", 6, "DF", "ng", 14, 1211, 1, 0, 6, 0],
    [243413, "Regan Slater", "regan-slater", 27, "MF", "gb-eng", 14, 1210, 1, 2, 6, 0],
    [108416, "John Egan", "john-egan", 15, "DF", "ie", 12, 1022, 0, 0, 4, 0],
    [540324, "Mohamed Belloumi", "mohamed-belloumi", 10, "FW", "dz", 11, 959, 4, 4, 5, 0],
    [193278, "Lewie Coyle", "lewie-coyle", 2, "DF", "gb-eng", 12, 905, 0, 0, 4, 0],
    [606930, "Nobel Mendy", "nobel-mendy", 32, "DF", "sn", 11, 879, 1, 1, 4, 0],
    [232351, "Ryan Giles", "ryan-giles", 3, "DF", "gb-eng", 9, 867, 0, 1, 4, 0],
    [608227, "Elliot Stroud", "elliot-stroud", 21, "MF", "se", 10, 700, 0, 1, 3, 0],
    [101282, "Matt Crooks", "matt-crooks", 25, "MF", "gb-eng", 8, 618, 0, 0, 3, 0],
    [243951, "Sorba Thomas", "sorba-thomas", 7, "FW", "gb-wls", 6, 552, 1, 1, 2, 0],
    [469266, "Lucas Gourna-Douath", "lucas-gourna-douath", 29, "MF", "fr", 4, 432, 1, 1, 3, 0],
    [490094, "Tim Iroegbunam", "tim-iroegbunam", 42, "MF", "gb-eng", 4, 405, 1, 1, 0, 0],
    [462635, "Joe Gelhardt", "joe-gelhardt", 11, "FW", "gb-eng", 1, 128, 1, 0, 0, 0]
  ] },
  { id: "ipswich", short: "IPS", name: "Ipswich Town", color: "#153d97", secondary: "#ec5a47", players: [
    [474120, "Julio Enciso", "julio-enciso", 10, "MF", "py", 14, 1158, 2, 3, 0, 0],
    [455084, "Leif Davis", "leif-davis", 3, "DF", "gb-eng", 14, 1252, 3, 2, 0, 0],
    [216616, "Dara O'Shea", "dara-o-shea", 26, "DF", "ie", 14, 1260, 1, 0, 0, 0],
    [219924, "Issa Diop", "issa-diop", 6, "DF", "ma", 14, 1260, 0, 0, 0, 0],
    [108813, "Christian Walton", "christian-walton", 28, "GK", "gb-eng", 10, 900, 0, 0, 0, 35],
    [572584, "Abdoul Ouattara", "abdoul-ouattara", 42, "DF", "ci", 10, 897, 1, 3, 0, 0],
    [543968, "Emersonn", "emersonn-correia-da-silva", 19, "FW", "br", 13, 885, 3, 1, 0, 0],
    [218543, "Exequiel Palacios", "exequiel-palacios", 25, "MF", "ar", 10, 868, 0, 0, 0, 0],
    [212314, "Sasa Lukic", "sasa-lukic", 23, "MF", "rs", 10, 829, 0, 1, 0, 0],
    [531442, "Abdul Fatawu Issahaku", "abdul-fatawu-issahaku", 7, "FW", "gh", 10, 814, 0, 2, 0, 0],
    [442967, "Daizen Maeda", "daizen-maeda", 38, "FW", "jp", 7, 591, 1, 0, 0, 0],
    [216055, "Florentino", "florentino-ibrain-morris-lu-s", 12, "MF", "pt", 6, 550, 2, 0, 0, 0],
    [449429, "Jacob Greaves", "jacob-greaves", 24, "DF", "gb-eng", 6, 544, 0, 0, 0, 0],
    [443261, "Jack Clarke", "jack-clarke", 47, "FW", "gb-eng", 3, 450, 2, 2, 0, 0],
    [481624, "Jaden Philogene", "jaden-philogene", 11, "FW", "gb-eng", 5, 368, 0, 0, 0, 0]
  ] },
  { id: "leeds", short: "LEE", name: "Leeds United", color: "#1d418b", secondary: "#f2cb35", players: [
    [177815, "Dominic Calvert-Lewin", "dominic-calvert-lewin", 9, "FW", "gb-eng", 14, 1209, 7, 2, 6, 0],
    [199598, "Ethan Ampadu", "ethan-ampadu", 4, "MF", "gb-wls", 14, 1260, 0, 3, 5, 0],
    [432720, "James Trafford", "james-trafford", 1, "GK", "gb-eng", 14, 1260, 0, 0, 5, 43],
    [522047, "Tarik Muharemovic", "tarik-muharemovic", 5, "DF", "ba", 14, 1260, 0, 2, 5, 0],
    [220627, "James Justin", "james-justin", 24, "DF", "gb-eng", 14, 1181, 1, 0, 5, 0],
    [226182, "Jayden Bogle", "jayden-bogle", 2, "DF", "gb-eng", 13, 1075, 2, 1, 7, 0],
    [173774, "Nico Elvedi", "nico-elvedi", 30, "DF", "ch", 11, 1028, 0, 1, 3, 0],
    [248056, "Ao Tanaka", "ao-tanaka", 22, "MF", "jp", 12, 907, 0, 2, 5, 0],
    [243526, "Gabriel Gudmundsson", "gabriel-gudmundsson", 3, "DF", "se", 11, 893, 0, 2, 4, 0],
    [466525, "Anton Stach", "anton-stach", 18, "MF", "de", 7, 771, 1, 0, 3, 0],
    [435997, "Noah Okafor", "noah-okafor", 19, "FW", "ch", 10, 735, 4, 0, 4, 0],
    [153682, "Harry Wilson", "harry-wilson", 10, "FW", "gb-wls", 3, 405, 0, 1, 2, 0],
    [180135, "Sean Longstaff", "sean-longstaff", 8, "MF", "gb-eng", 5, 402, 2, 1, 3, 0],
    [427637, "Brenden Aaronson", "brenden-aaronson", 11, "MF", "us", 3, 379, 1, 0, 2, 0],
    [200617, "Daniel James", "daniel-james", 7, "FW", "gb-wls", 1, 161, 0, 0, 0, 0]
  ] },
  { id: "liverpool", short: "LIV", name: "Liverpool", color: "#A71935", secondary: "#F0CC85", players: [
    [97032, "Virgil van Dijk", "virgil-van-dijk", 4, "DF", "nl", 14, 1260, 0, 0, 5, 0],
    [494595, "Florian Wirtz", "florian-wirtz", 7, "MF", "de", 14, 1141, 3, 7, 5, 0],
    [219168, "Alexander Isak", "alexander-isak", 9, "FW", "se", 13, 1074, 7, 1, 6, 0],
    [116535, "Alisson Becker", "alisson-rams-s-becker", 1, "GK", "br", 14, 1260, 0, 0, 5, 40],
    [243016, "Alexis Mac Allister", "alexis-mac-allister", 10, "MF", "ar", 11, 1007, 1, 1, 4, 0],
    [424876, "Dominik Szoboszlai", "dominik-szoboszlai", 8, "MF", "hu", 11, 931, 3, 1, 5, 0],
    [606702, "J\xE9r\xE9my Jacquet", "j-r-my-jacquet", 5, "DF", "fr", 14, 1222, 0, 0, 5, 0],
    [544877, "Milos Kerkez", "milos-kerkez", 6, "DF", "hu", 12, 1119, 0, 0, 4, 0],
    [445087, "Ronald Araujo", "ronald-araujo", 33, "DF", "uy", 11, 929, 0, 0, 6, 0],
    [482616, "Bradley Barcola", "bradley-barcola", 29, "FW", "fr", 10, 809, 1, 4, 5, 0],
    [551499, "V\xEDctor Mu\xF1oz", "v-ctor-mu-oz", 23, "FW", "es", 7, 656, 3, 2, 1, 0],
    [243298, "Cody Gakpo", "cody-gakpo", 18, "FW", "nl", 7, 601, 1, 3, 4, 0],
    [441266, "Ryan Gravenberch", "ryan-gravenberch", 38, "MF", "nl", 4, 341, 0, 1, 1, 0],
    [216094, "Jeremie Frimpong", "jeremie-frimpong", 30, "DF", "nl", 3, 289, 0, 0, 0, 0],
    [510663, "Hugo Ekitik\xE9", "hugo-ekitik", 22, "FW", "fr", 0, 0, 0, 0, 0, 0]
  ] },
  { id: "man-city", short: "MCI", name: "Manchester City", color: "#68B2D5", secondary: "#143556", players: [
    [223094, "Erling Haaland", "erling-haaland", 9, "FW", "no", 14, 1249, 12, 0, 4, 0],
    [209244, "Phil Foden", "phil-foden", 47, "MF", "gb-eng", 5, 488, 1, 2, 0, 0],
    [204936, "Gianluigi Donnarumma", "gianluigi-donnarumma", 1, "GK", "it", 14, 1260, 0, 0, 4, 36],
    [171314, "R\xFAben Dias", "r-ben-dos-santos-gato-alves-dias", 3, "DF", "pt", 12, 1080, 0, 0, 3, 0],
    [215379, "Elliot Anderson", "elliot-anderson", 5, "MF", "gb-eng", 13, 1130, 1, 1, 4, 0],
    [209036, "Marc Gu\xE9hi", "marc-gu-hi", 6, "DF", "gb-eng", 13, 1080, 1, 1, 4, 0],
    [440993, "Iliman Ndiaye", "iliman-ndiaye", 7, "FW", "sn", 13, 1034, 0, 5, 3, 0],
    [477424, "Josko Gvardiol", "josko-gvardiol", 24, "DF", "hr", 10, 916, 1, 5, 3, 0],
    [448047, "Enzo Fern\xE1ndez", "enzo-fern-ndez", 17, "MF", "ar", 10, 837, 3, 0, 5, 0],
    [578153, "Abdukodir Khusanov", "abdukodir-khusanov", 45, "DF", "uz", 9, 822, 0, 0, 2, 0],
    [465351, "Matheus Nunes", "matheus-luiz-nunes", 27, "MF", "pt", 8, 783, 0, 0, 3, 0],
    [248875, "J\xE9r\xE9my Doku", "j-r-my-doku", 11, "FW", "be", 7, 656, 1, 3, 1, 0],
    [437730, "Antoine Semenyo", "antoine-semenyo", 42, "FW", "gh", 7, 646, 2, 3, 4, 0],
    [466052, "Rayan Cherki", "rayan-cherki", 10, "MF", "fr", 7, 595, 5, 2, 2, 0],
    [472769, "Nico O'Reilly", "nico-o-reilly", 33, "DF", "gb-eng", 6, 543, 0, 1, 2, 0]
  ] },
  { id: "man-utd", short: "MUN", name: "Manchester United", color: "#A6242C", secondary: "#F4C36B", players: [
    [141746, "Bruno Fernandes", "bruno-miguel-borges-fernandes", 8, "MF", "pt", 13, 1170, 5, 4, 0, 0],
    [446008, "Bryan Mbeumo", "bryan-mbeumo", 19, "FW", "cm", 12, 1078, 4, 2, 0, 0],
    [430871, "Matheus Cunha", "matheus-santos-carneiro-da-cunha", 10, "FW", "br", 10, 872, 3, 4, 1, 0],
    [516895, "Kobbie Mainoo", "kobbie-mainoo", 37, "MF", "gb-eng", 9, 832, 0, 1, 0, 0],
    [176297, "Marcus Rashford", "marcus-rashford", 9, "FW", "gb-eng", 4, 352, 0, 0, 1, 0],
    [465247, "Senne Lammens", "senne-lammens", 1, "GK", "be", 14, 1260, 0, 0, 0, 48],
    [95658, "Harry Maguire", "harry-maguire", 5, "DF", "gb-eng", 12, 1089, 0, 1, 0, 0],
    [216051, "Diogo Dalot", "jos-diogo-dalot-teixeira", 2, "DF", "pt", 11, 997, 0, 1, 0, 0],
    [166989, "Youri Tielemans", "youri-tielemans", 18, "MF", "be", 13, 963, 1, 1, 0, 0],
    [221820, "Lisandro Mart\xEDnez", "lisandro-mart-nez", 6, "DF", "ar", 10, 791, 0, 0, 0, 0],
    [550864, "Leny Yoro", "leny-yoro", 15, "DF", "fr", 9, 630, 0, 0, 0, 0],
    [106760, "Luke Shaw", "luke-shaw", 23, "DF", "gb-eng", 7, 605, 1, 1, 0, 0],
    [493250, "Amad Diallo", "amad-diallo", 16, "FW", "ci", 7, 471, 0, 0, 0, 0],
    [209365, "Matthijs de Ligt", "matthijs-de-ligt", 4, "DF", "nl", 2, 256, 0, 0, 0, 0],
    [485711, "Benjamin Sesko", "benjamin-sesko", 30, "FW", "si", 0, 76, 1, 0, 0, 0]
  ] },
  { id: "newcastle", short: "NEW", name: "Newcastle United", color: "#252134", secondary: "#dcdde3", players: [
    [216646, "Yoane Wissa", "yoane-wissa", 9, "FW", "cd", 8, 761, 1, 1, 2, 0],
    [201666, "Harvey Barnes", "harvey-barnes", 11, "MF", "gb-eng", 14, 1246, 6, 3, 3, 0],
    [220237, "Sven Botman", "sven-botman", 4, "DF", "nl", 7, 631, 1, 0, 1, 0],
    [470551, "Luk\xE1s Horn\xEDcek", "luk-s-horn-cek", 21, "GK", "cz", 14, 1260, 0, 0, 3, 50],
    [487838, "Lewis Hall", "lewis-hall", 3, "DF", "gb-eng", 14, 1259, 1, 1, 3, 0],
    [465642, "Malick Thiaw", "malick-thiaw", 12, "DF", "de", 12, 1075, 1, 1, 2, 0],
    [547719, "Lewis Miley", "lewis-miley", 67, "MF", "gb-eng", 11, 933, 0, 0, 2, 0],
    [200089, "Joe Willock", "joe-willock", 28, "MF", "gb-eng", 11, 844, 2, 2, 4, 0],
    [538207, "William Osula", "william-osula", 10, "FW", "dk", 8, 651, 1, 2, 3, 0],
    [78916, "Dan Burn", "dan-burn", 33, "DF", "gb-eng", 7, 632, 0, 0, 2, 0],
    [449434, "Anthony Elanga", "anthony-elanga", 19, "FW", "se", 7, 629, 2, 1, 2, 0],
    [232653, "Jacob Ramsey", "jacob-ramsey", 41, "MF", "gb-eng", 3, 368, 1, 0, 2, 0],
    [114243, "Jacob Murphy", "jacob-murphy", 23, "MF", "gb-eng", 6, 531, 1, 1, 1, 0],
    [180974, "Joelinton", "joelinton-c-ssio-apolin-rio-de-lira", 7, "MF", "br", 3, 305, 0, 0, 1, 0],
    [441191, "Tino Livramento", "tino-livramento", 2, "DF", "gb-eng", 2, 183, 0, 1, 1, 0]
  ] },
  { id: "nottingham-forest", short: "NFO", name: "Nottingham Forest", color: "#b5202a", secondary: "#f9eceb", players: [
    [222531, "Morgan Gibbs-White", "morgan-gibbs-white", 10, "MF", "gb-eng", 13, 1170, 3, 4, 2, 0],
    [575476, "Murillo", "murillo-santiago-costa-dos-santos", 5, "DF", "br", 14, 1259, 0, 1, 2, 0],
    [85633, "Matz Sels", "matz-sels", 26, "GK", "be", 14, 1260, 0, 0, 2, 31],
    [215136, "Neco Williams", "neco-williams", 3, "DF", "gb-wls", 14, 1212, 1, 1, 2, 0],
    [575458, "Jair Cunha", "jair-paula-da-cunha-filho", 23, "DF", "br", 12, 1074, 1, 0, 2, 0],
    [204561, "Xaver Schlager", "xaver-schlager", 21, "MF", "at", 12, 1064, 0, 2, 2, 0],
    [432714, "James McAtee", "james-mcatee", 24, "MF", "gb-eng", 12, 995, 0, 0, 2, 0],
    [247348, "Daniel Mu\xF1oz", "daniel-mu-oz", 27, "DF", "co", 11, 987, 0, 2, 1, 0],
    [463034, "Liam Delap", "liam-delap", 19, "FW", "gb-eng", 11, 910, 3, 1, 1, 0],
    [456512, "Dan Ndoye", "dan-ndoye", 14, "FW", "ch", 11, 735, 2, 0, 2, 0],
    [227444, "Nikola Milenkovic", "nikola-milenkovic", 31, "DF", "rs", 8, 720, 0, 0, 1, 0],
    [482973, "Igor Jesus", "igor-jesus-maciel-da-cruz", 11, "FW", "br", 5, 526, 2, 0, 1, 0],
    [159506, "Ola Aina", "ola-aina", 34, "DF", "ng", 6, 441, 0, 0, 1, 0],
    [60689, "Chris Wood", "chris-wood", 9, "FW", "nz", 0, 198, 0, 0, 0, 0],
    [209046, "Callum Hudson-Odoi", "callum-hudson-odoi", 7, "FW", "gb-eng", 0, 56, 0, 0, 0, 0]
  ] },
  { id: "tottenham", short: "TOT", name: "Tottenham Hotspur", color: "#263653", secondary: "#B4C5DC", players: [
    [432422, "Sandro Tonali", "sandro-tonali", 16, "MF", "it", 13, 1147, 0, 1, 5, 0],
    [172780, "James Maddison", "james-maddison", 10, "MF", "gb-eng", 5, 396, 3, 0, 3, 0],
    [491279, "Micky van de Ven", "micky-van-de-ven", 37, "DF", "nl", 11, 1006, 0, 0, 5, 0],
    [485055, "Anton\xEDn Kinsky", "anton-n-kinsky", 31, "GK", "cz", 14, 1260, 0, 0, 6, 32],
    [469142, "Jan Paul van Hecke", "jan-paul-van-hecke", 6, "DF", "nl", 14, 1215, 2, 0, 6, 0],
    [547701, "Archie Gray", "archie-gray", 14, "MF", "gb-eng", 10, 894, 1, 0, 3, 0],
    [122798, "Andy Robertson", "andy-robertson", 3, "DF", "gb-sct", 10, 872, 0, 4, 4, 0],
    [438234, "Omar Marmoush", "omar-khaled-mohamed-abdelsalam-marmoush", 22, "FW", "eg", 10, 833, 1, 1, 6, 0],
    [460842, "Mohammed Kudus", "mohammed-kudus", 20, "MF", "gh", 8, 832, 1, 3, 5, 0],
    [154566, "Dominic Solanke", "dominic-solanke", 19, "FW", "gb-eng", 8, 730, 2, 1, 4, 0],
    [202993, "Rodrigo Bentancur", "rodrigo-bentancur", 30, "MF", "uy", 6, 586, 0, 0, 3, 0],
    [441164, "Pedro Porro", "pedro-porro", 23, "DF", "es", 7, 557, 0, 1, 3, 0],
    [232787, "Conor Gallagher", "conor-gallagher", 8, "MF", "gb-eng", 5, 470, 1, 0, 2, 0],
    [212319, "Richarlison", "richarlison-de-andrade", 9, "FW", "br", 1, 67, 0, 0, 0, 0],
    [493362, "Xavi Simons", "xavi-simons", 7, "MF", "nl", 0, 0, 0, 0, 0, 0]
  ] },
  { id: "sunderland", short: "SUN", name: "Sunderland", color: "#b81a30", secondary: "#F8D6CC", players: [
    [84450, "Granit Xhaka", "granit-xhaka", 34, "MF", "ch", 10, 813, 0, 1, 2, 0],
    [441264, "Brian Brobbey", "brian-brobbey", 9, "FW", "nl", 8, 619, 3, 1, 3, 0],
    [484420, "Enzo Le F\xE9e", "enzo-le-f-e", 28, "MF", "fr", 12, 1021, 3, 1, 4, 0],
    [498016, "Robin Roefs", "robin-roefs", 22, "GK", "nl", 14, 1260, 0, 0, 5, 37],
    [577669, "Noah Sadiki", "noah-sadiki", 27, "MF", "cd", 14, 1195, 0, 0, 5, 0],
    [434399, "Reinildo Mandava", "reinildo-isnard-mandava", 17, "DF", "mz", 13, 1152, 0, 0, 5, 0],
    [200834, "Nordi Mukiele", "nordi-mukiele", 20, "DF", "fr", 12, 1040, 0, 0, 4, 0],
    [487676, "Trai Hume", "trai-hume", 32, "DF", "gb-nir", 11, 1e3, 1, 1, 5, 0],
    [167512, "Luke O'Nien", "luke-o-nien", 13, "MF", "gb-eng", 8, 727, 0, 1, 4, 0],
    [93605, "Thomas Meunier", "thomas-meunier", 12, "DF", "be", 9, 635, 0, 1, 3, 0],
    [536661, "Nilson Angulo", "nilson-angulo", 10, "FW", "ec", 8, 591, 1, 1, 2, 0],
    [437505, "Wilson Isidor", "wilson-isidor", 18, "FW", "ht", 5, 584, 2, 2, 2, 0],
    [135720, "Kevin Danso", "kevin-danso", 4, "DF", "at", 7, 556, 0, 0, 1, 0],
    [549912, "Chemsdine Talbi", "chemsdine-talbi", 7, "FW", "ma", 5, 462, 0, 0, 3, 0],
    [223827, "Dan Ballard", "dan-ballard", 5, "DF", "gb-nir", 5, 450, 0, 0, 1, 0]
  ] }
];
var premierTeams = teams2.map(({ players, ...club }) => ({
  ...club,
  story: ""
}));
var premierCards = teams2.flatMap(
  ({ id: club, players }) => players.map(
    ([
      code,
      name,
      slug,
      number,
      position,
      flag,
      starts,
      minutes,
      goals,
      assists,
      cleanSheets,
      saves
    ]) => {
      const short = name.length <= 17 ? name : name[0] + ". " + name.slice(name.indexOf(" ") + 1);
      const play = starts ? "\u0111\xE1 ch\xEDnh " + starts + " tr\u1EADn, thi \u0111\u1EA5u " : "v\xE0o s\xE2n t\u1EEB gh\u1EBF d\u1EF1 b\u1ECB, thi \u0111\u1EA5u ";
      const contributions = [
        goals && "ghi " + goals + " b\xE0n",
        assists && "c\xF3 " + assists + " ki\u1EBFn t\u1EA1o"
      ].filter(Boolean);
      const impact = position === "GK" ? ", c\xF3 " + saves + " pha c\u1EE9u thua v\xE0 gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi " + cleanSheets + " tr\u1EADn" : contributions.length ? ", " + contributions.join(" v\xE0 ") : "";
      const fact = !minutes ? name + " ch\u01B0a c\xF3 ph\xFAt thi \u0111\u1EA5u t\u1EA1i Premier League m\xF9a n\xE0y t\xEDnh \u0111\u1EBFn h\u1EBFt v\xF2ng 14." : name + " \u0111\xE3 " + play + minutes.toLocaleString("vi-VN") + " ph\xFAt" + impact + ".";
      return {
        id: "epl-2627-" + code,
        collection: "epl-2627",
        club,
        season: "2026/27",
        edition: "Base",
        rarity: "Base",
        name,
        short,
        position,
        number,
        flag,
        country: countries[flag],
        portrait: "https://resources.premierleague.com/premierleague25/photos/players/" + (code === 243951 ? "110x140" : "500x500") + "/" + code + ".png",
        source: "https://www.premierleague.com/en/players/" + code + "/" + slug + "/overview",
        fact
      };
    }
  )
);

// nguon-goc/lib/catalog.ts
var eplClubs = [
  {
    id: "arsenal",
    name: "Arsenal",
    short: "ARS",
    color: "#C52A39",
    secondary: "#F2C8AA",
    story: "T\u1EEB pha \u0111\xE1nh \u0111\u1EA7u \u1EDF Luton \u0111\u1EBFn nh\u1EEFng tr\u1EADn gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi c\u1EE7a Raya, kh\xE1m ph\xE1 cu\u1ED9c \u0111ua v\xF4 \u0111\u1ECBch c\u1EE7a Arsenal m\xF9a 2023/24."
  },
  {
    id: "man-city",
    name: "Manchester City",
    short: "MCI",
    color: "#68B2D5",
    secondary: "#143556",
    story: "M\xF9a 2023/24 kh\xE9p l\u1EA1i \u1EDF Etihad khi Foden v\xE0 Rodri ghi b\xE0n \u0111\u01B0a City \u0111\u1EBFn ch\u1EE9c v\xF4 \u0111\u1ECBch Premier League th\u1EE9 t\u01B0 li\xEAn ti\u1EBFp."
  },
  {
    id: "liverpool",
    name: "Liverpool",
    short: "LIV",
    color: "#A71935",
    secondary: "#F0CC85",
    story: "M\xF9a cu\u1ED1i c\u1EE7a J\xFCrgen Klopp c\xF3 b\xE0n th\u1EAFng th\u1EE9 200 c\u1EE7a Salah, c\xFA s\xFAt xa \u1EDF Anfield v\xE0 chi\u1EBFc c\xFAp Van Dijk n\xE2ng t\u1EA1i Wembley."
  },
  {
    id: "chelsea",
    name: "Chelsea",
    short: "CHE",
    color: "#2454AF",
    secondary: "#A6CCEF",
    story: "Chi\u1EBFc \xE1o s\u1ED1 20 c\u1EE7a Palmer xu\u1EA5t hi\u1EC7n trong hai tr\u1EADn \u0111\xE1ng nh\u1EDB t\u1EA1i Stamford Bridge v\xE0o th\xE1ng 4 n\u0103m 2024."
  },
  {
    id: "man-utd",
    name: "Manchester United",
    short: "MUN",
    color: "#A6242C",
    secondary: "#F4C36B",
    story: "T\u1EEB c\xFA ng\u1EA3 b\xE0n \u0111\xE8n \u1EDF Goodison Park \u0111\u1EBFn tr\u1EADn chung k\u1EBFt FA Cup t\u1EA1i Wembley, Garnacho \u0111\u1EC3 l\u1EA1i d\u1EA5u \u1EA5n \u1EDF c\u1EA3 hai \u0111\u1EA7u m\xF9a gi\u1EA3i."
  },
  {
    id: "tottenham",
    name: "Tottenham Hotspur",
    short: "TOT",
    color: "#263653",
    secondary: "#B4C5DC",
    story: "Son nh\u1EADn b\u0103ng \u0111\u1ED9i tr\u01B0\u1EDFng m\xF9a h\xE8 2023. Maddison v\xE0 Romero l\xE0m \u0111\u1ED9i ph\xF3 trong m\xF9a \u0111\u1EA7u c\u1EE7a Ange Postecoglou t\u1EA1i Spurs."
  }
];
var season = "2023/24";
function makeClubCards(club, roster, hero) {
  const base = roster.map((row) => ({
    ...row,
    id: club + "-" + row.id,
    club,
    season,
    collection: "epl-2324",
    edition: "Base",
    rarity: "Base"
  }));
  const featured = base.find((row) => row.id === club + "-" + hero.player);
  if (!featured) throw new Error("Missing featured card for " + club);
  return [
    ...base,
    {
      ...featured,
      id: featured.id + "-heroes",
      edition: "Club Heroes",
      rarity: "Rare",
      fact: hero.fact,
      source: hero.source
    }
  ];
}
var mostMinutes = "https://www.premierleague.com/en/news/4025786/202324-rankings-who-played-the-most-minutes";
var cityFinalDay = "https://www.premierleague.com/en/news/4017087";
var cupFinal = "https://www.thefa.com/news/2024/may/25/manchester-united-manchester-city-fa-cup-final-20240525";
var spursCaptains = "https://www.tottenhamhotspur.com/news/988109/sonny-named-club-captain";
var eplCards = [
  ...makeClubCards(
    "arsenal",
    [
      {
        id: "saka",
        name: "Bukayo Saka",
        short: "Saka",
        position: "FW",
        number: 7,
        country: "Anh",
        fact: "Saka ghi 16 b\xE0n \u1EDF Premier League 2023/24. Anh v\xE0 Saliba c\xF9ng c\xF3 t\xEAn trong danh s\xE1ch \u0111\u1EC1 c\u1EED C\u1EA7u th\u1EE7 tr\u1EBB hay nh\u1EA5t m\xF9a.",
        source: "https://www.premierleague.com/en/news/3997092"
      },
      {
        id: "saliba",
        name: "William Saliba",
        short: "Saliba",
        position: "DF",
        number: 2,
        country: "Ph\xE1p",
        fact: "Saliba ch\u01A1i \u0111\u1EE7 t\u1EEBng ph\xFAt \u1EDF c\u1EA3 38 tr\u1EADn Premier League. Ch\u1EC9 m\u1ED9t c\u1EA7u th\u1EE7 ngo\xE0i v\u1ECB tr\xED th\u1EE7 m\xF4n kh\xE1c l\xE0m \u0111\u01B0\u1EE3c \u0111i\u1EC1u \u0111\xF3 trong m\xF9a 2023/24.",
        source: mostMinutes
      },
      {
        id: "raya",
        name: "David Raya",
        short: "Raya",
        position: "GK",
        number: 22,
        country: "T\xE2y Ban Nha",
        fact: "Trong m\xF9a \u0111\u1EA7u kho\xE1c \xE1o Arsenal, Raya gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi 16 tr\u1EADn \u1EDF Premier League v\xE0 gi\xE0nh G\u0103ng tay v\xE0ng.",
        source: "https://www.premierleague.com/en/news/4049944"
      },
      {
        id: "odegaard",
        name: "Martin \xD8degaard",
        short: "\xD8degaard",
        position: "MF",
        number: 8,
        country: "Na Uy",
        fact: "V\u1EDBi 102 c\u01A1 h\u1ED9i t\u1EA1o ra \u1EDF Premier League 2023/24, \u0111\u1ED9i tr\u01B0\u1EDFng Arsenal x\u1EBFp th\u1EE9 ba to\xE0n gi\u1EA3i v\u1EC1 ch\u1EC9 s\u1ED1 n\xE0y.",
        source: "https://www.premierleague.com/en/news/4025756"
      },
      {
        id: "rice",
        name: "Declan Rice",
        short: "Rice",
        position: "MF",
        number: 41,
        country: "Anh",
        fact: "Khi tr\u1EADn \u0111\u1EA5u tr\xEAn s\xE2n Luton b\u01B0\u1EDBc sang ph\xFAt b\xF9 gi\u1EDD th\u1EE9 b\u1EA3y, Rice \u0111\xE1nh \u0111\u1EA7u \u1EA5n \u0111\u1ECBnh chi\u1EBFn th\u1EAFng 4\u20133 cho Arsenal.",
        source: "https://www.premierleague.com/en/news/3808753"
      }
    ],
    {
      player: "saka",
      fact: "Ph\xFAt 12 tr\u1EADn t\u1EE9 k\u1EBFt l\u01B0\u1EE3t \u0111i Champions League g\u1EB7p Bayern, Saka m\u1EDF t\u1EF7 s\u1ED1 b\u1EB1ng c\xFA c\u1EE9a l\xF2ng ch\xE2n tr\xE1i. Tr\u1EADn \u0111\u1EA5u t\u1EA1i Emirates k\u1EBFt th\xFAc 2\u20132.",
      source: "https://www.uefa.com/uefachampionsleague/news/028c-1a9d3cf22106-146814ceec63-1000--report-arsenal-halt-bayern-turnaround/"
    }
  ),
  ...makeClubCards(
    "man-city",
    [
      {
        id: "haaland",
        name: "Erling Haaland",
        short: "Haaland",
        position: "FW",
        number: 9,
        country: "Na Uy",
        fact: "V\u1EDBi 27 b\xE0n \u1EDF Premier League 2023/24, Haaland gi\xE0nh Chi\u1EBFc gi\xE0y v\xE0ng n\u0103m th\u1EE9 hai li\xEAn ti\u1EBFp.",
        source: "https://www.premierleague.com/en/news/4021187"
      },
      {
        id: "dias",
        name: "R\xFAben Dias",
        short: "Dias",
        position: "DF",
        number: 3,
        country: "B\u1ED3 \u0110\xE0o Nha",
        fact: "Ch\u1EE9c v\xF4 \u0111\u1ECBch n\u0103m 2024 l\xE0 danh hi\u1EC7u Premier League th\u1EE9 t\u01B0 c\u1EE7a Dias trong b\u1ED1n m\xF9a \u0111\u1EA7u anh ch\u01A1i b\xF3ng t\u1EA1i Anh.",
        source: "https://www.mancity.com/news/mens/ruben-dias-season-overview-63854045"
      },
      {
        id: "ederson",
        name: "Ederson",
        short: "Ederson",
        position: "GK",
        number: 31,
        country: "Brazil",
        fact: "M\xF9a 2023/24 mang v\u1EC1 ch\u1EE9c v\xF4 \u0111\u1ECBch Anh th\u1EE9 s\xE1u trong b\u1EA3y m\xF9a cho th\u1EE7 m\xF4n ng\u01B0\u1EDDi Brazil mang \xE1o s\u1ED1 31.",
        source: "https://www.mancity.com/news/mens/ederson-season-overview-63853884"
      },
      {
        id: "rodri",
        name: "Rodri",
        short: "Rodri",
        position: "MF",
        number: 16,
        country: "T\xE2y Ban Nha",
        fact: "Rodri ghi b\xE0n \u1EA5n \u0111\u1ECBnh t\u1EF7 s\u1ED1 3\u20131 tr\u01B0\u1EDBc West Ham \u1EDF v\xF2ng cu\u1ED1i, gi\xFAp City b\u1EA3o v\u1EC7 ch\u1EE9c v\xF4 \u0111\u1ECBch Premier League.",
        source: cityFinalDay
      },
      {
        id: "foden",
        name: "Phil Foden",
        short: "Foden",
        position: "MF",
        number: 47,
        country: "Anh",
        fact: "T\u1EEB c\xE1nh v\xE0o trung l\u1ED9, Foden ch\u01A1i \u1EDF nhi\u1EC1u v\u1ECB tr\xED v\xE0 \u0111\u01B0\u1EE3c b\u1EA7u l\xE0 C\u1EA7u th\u1EE7 hay nh\u1EA5t Premier League m\xF9a 2023/24.",
        source: "https://www.mancity.com/news/mens/phil-foden-premier-league-player-of-the-season-2023-24-63851619"
      }
    ],
    {
      player: "foden",
      fact: "Trong tr\u1EADn quy\u1EBFt \u0111\u1ECBnh v\u1EDBi West Ham t\u1EA1i Etihad, Foden ghi c\u1EA3 hai b\xE0n \u0111\u1EA7u ti\xEAn ngay trong hi\u1EC7p m\u1ED9t.",
      source: cityFinalDay
    }
  ),
  ...makeClubCards(
    "liverpool",
    [
      {
        id: "salah",
        name: "Mohamed Salah",
        short: "Salah",
        position: "FW",
        number: 11,
        country: "Ai C\u1EADp",
        fact: "Pha l\u1EADp c\xF4ng tr\xEAn s\xE2n Crystal Palace th\xE1ng 12 n\u0103m 2023 \u0111\u01B0a Salah ch\u1EA1m m\u1ED1c 200 b\xE0n tr\xEAn m\u1ECDi \u0111\u1EA5u tr\u01B0\u1EDDng cho Liverpool.",
        source: "https://www.liverpoolfc.com/news/mohamed-salah-scores-200th-goal-liverpool-0"
      },
      {
        id: "van-dijk",
        name: "Virgil van Dijk",
        short: "Van Dijk",
        position: "DF",
        number: 4,
        country: "H\xE0 Lan",
        fact: "Sau khi Jordan Henderson r\u1EDDi Liverpool n\u0103m 2023, Van Dijk ti\u1EBFp qu\u1EA3n b\u0103ng \u0111\u1ED9i tr\u01B0\u1EDFng.",
        source: "https://www.premierleague.com/en/news/4288287"
      },
      {
        id: "alisson",
        name: "Alisson Becker",
        short: "Alisson",
        position: "GK",
        number: 1,
        country: "Brazil",
        fact: "Alisson b\u1EAFt ch\xEDnh trong tr\u1EADn khai m\xE0n Premier League 2023/24 c\u1EE7a Liverpool. Hai \u0111\u1ED9i h\xF2a 1\u20131 t\u1EA1i Stamford Bridge.",
        source: "https://www.premierleague.com/en/match/2367546"
      },
      {
        id: "mac-allister",
        name: "Alexis Mac Allister",
        short: "Mac Allister",
        position: "MF",
        number: 10,
        country: "Argentina",
        fact: "Khi Liverpool h\xF2a Sheffield United 1\u20131 \u1EDF Anfield, Mac Allister tung c\xFA s\xFAt xa \u0111\u01B0a \u0111\u1ED9i nh\xE0 v\u01B0\u1EE3t l\xEAn. Liverpool th\u1EAFng 3\u20131.",
        source: "https://www.premierleague.com/en/news/3949233"
      },
      {
        id: "alexander-arnold",
        name: "Trent Alexander-Arnold",
        short: "Alexander-Arnold",
        position: "DF",
        number: 66,
        country: "Anh",
        fact: "Nh\u1EADn b\xF3ng t\u1EEB Salah, Alexander-Arnold s\xFAt ch\xE9o g\xF3c g\u1EE1 h\xF2a 1\u20131 tr\xEAn s\xE2n Manchester City th\xE1ng 11 n\u0103m 2023.",
        source: "https://www.liverpoolfc.com/news/watch-every-angle-trent-alexander-arnolds-leveller-man-city"
      }
    ],
    {
      player: "van-dijk",
      fact: "\u1EDE ph\xFAt 118 tr\u1EADn chung k\u1EBFt C\xFAp Li\xEAn \u0111o\xE0n 2024, Van Dijk \u0111\xE1nh \u0111\u1EA7u t\u1EEB qu\u1EA3 ph\u1EA1t g\xF3c c\u1EE7a Tsimikas, mang c\xFAp v\u1EC1 Liverpool.",
      source: "https://www.efl.com/news/2024/february/25/carabao-cup--all-the-post-match-stats/"
    }
  ),
  ...makeClubCards(
    "chelsea",
    [
      {
        id: "palmer",
        name: "Cole Palmer",
        short: "Palmer",
        position: "MF",
        number: 20,
        country: "Anh",
        fact: "Trong tr\u1EADn th\u1EAFng Manchester United 4\u20133 th\xE1ng 4 n\u0103m 2024, Palmer ho\xE0n t\u1EA5t c\xFA hat-trick b\u1EB1ng b\xE0n quy\u1EBFt \u0111\u1ECBnh \u1EDF ph\xFAt b\xF9 gi\u1EDD th\u1EE9 11.",
        source: "https://www.chelseafc.com/en/news/article/match-report-chelsea-4-3-man-united"
      },
      {
        id: "sterling",
        name: "Raheem Sterling",
        short: "Sterling",
        position: "FW",
        number: 7,
        country: "Anh",
        fact: "Sau khi m\u1EB7c s\u1ED1 17 \u1EDF m\xF9a \u0111\u1EA7u t\u1EA1i Chelsea, Sterling \u0111\u1ED5i sang s\u1ED1 7 tr\u01B0\u1EDBc chi\u1EBFn d\u1ECBch 2023/24.",
        source: "https://www.chelseafc.com/en/news/article/chelsea-squad-numbers-23-24-confirmed"
      },
      {
        id: "petrovic",
        name: "\u0110or\u0111e Petrovi\u0107",
        short: "Petrovi\u0107",
        position: "GK",
        number: 28,
        country: "Serbia",
        fact: "Petrovi\u0107 c\u1EA3n c\xFA s\xFAt quy\u1EBFt \u0111\u1ECBnh c\u1EE7a Newcastle trong lo\u1EA1t lu\xE2n l\u01B0u, \u0111\u01B0a Chelsea v\xE0o b\xE1n k\u1EBFt C\xFAp Li\xEAn \u0111o\xE0n m\xF9a 2023/24.",
        source: "https://www.chelseafc.com/en/news/article/match-report-chelsea-1-1-newcastle-4-2-on-pens"
      },
      {
        id: "gallagher",
        name: "Conor Gallagher",
        short: "Gallagher",
        position: "MF",
        number: 23,
        country: "Anh",
        fact: "Gallagher l\u1EADp c\xFA \u0111\xFAp tr\xEAn s\xE2n Selhurst Park trong tr\u1EADn Chelsea th\u1EAFng ng\u01B0\u1EE3c Crystal Palace 3\u20131.",
        source: "https://www.chelseafc.com/en/news/article/match-report-crystal-palace-1-3-chelsea"
      },
      {
        id: "thiago-silva",
        name: "Thiago Silva",
        short: "Thiago Silva",
        position: "DF",
        number: 6,
        country: "Brazil",
        fact: "Sau b\u1ED1n m\xF9a kho\xE1c \xE1o Chelsea, trung v\u1EC7 ng\u01B0\u1EDDi Brazil chia tay Stamford Bridge v\xE0 tr\u1EDF l\u1EA1i Fluminense n\u0103m 2024.",
        source: "https://www.chelseafc.com/en/news/article/thiago-silva-to-join-fluminense"
      }
    ],
    {
      player: "palmer",
      fact: "Palmer ghi b\u1ED1n b\xE0n v\xE0o l\u01B0\u1EDBi Everton \u1EDF Stamford Bridge th\xE1ng 4 n\u0103m 2024. Chelsea th\u1EAFng 6\u20130.",
      source: "https://www.chelseafc.com/en/news/article/report-chelsea-6-0-everton"
    }
  ),
  ...makeClubCards(
    "man-utd",
    [
      {
        id: "fernandes",
        name: "Bruno Fernandes",
        short: "Fernandes",
        position: "MF",
        number: 8,
        country: "B\u1ED3 \u0110\xE0o Nha",
        fact: "\u0110\u1ED9i tr\u01B0\u1EDFng Fernandes ki\u1EBFn t\u1EA1o cho Kobbie Mainoo n\xE2ng t\u1EF7 s\u1ED1 l\xEAn 2\u20130 tr\u01B0\u1EDBc Manchester City trong chung k\u1EBFt FA Cup 2024.",
        source: cupFinal
      },
      {
        id: "dalot",
        name: "Diogo Dalot",
        short: "Dalot",
        position: "DF",
        number: 20,
        country: "B\u1ED3 \u0110\xE0o Nha",
        fact: "C\xF3 th\u1EC3 ch\u01A1i h\u1EADu v\u1EC7 \u1EDF c\u1EA3 hai c\xE1nh, Dalot \u0111\u01B0\u1EE3c \u0111\u1ED3ng \u0111\u1ED9i b\xECnh ch\u1ECDn l\xE0 C\u1EA7u th\u1EE7 hay nh\u1EA5t Manchester United m\xF9a 2023/24.",
        source: "https://www.manutd.com/en/news/every-winner-of-man-utd-players-player-of-the-year-award"
      },
      {
        id: "onana",
        name: "Andr\xE9 Onana",
        short: "Onana",
        position: "GK",
        number: 24,
        country: "Cameroon",
        fact: "Onana c\u1EA3n ph\u1EA1t \u0111\u1EC1n \u1EDF ph\xFAt b\xF9 gi\u1EDD \u0111\u1EC3 b\u1EA3o to\xE0n chi\u1EBFn th\u1EAFng 1\u20130 c\u1EE7a United tr\u01B0\u1EDBc FC Copenhagen t\u1EA1i Old Trafford.",
        source: "https://www.manutd.com/en/news/match-report-man-utd-v-fc-copenhagen-champions-league-24-october-2023"
      },
      {
        id: "rashford",
        name: "Marcus Rashford",
        short: "Rashford",
        position: "FW",
        number: 10,
        country: "Anh",
        fact: "Th\xE1ng 3 n\u0103m 2024, c\xFA s\xFAt xa m\u1EDF t\u1EF7 s\u1ED1 c\u1EE7a Rashford tr\xEAn s\xE2n Etihad \u0111\u01B0\u1EE3c \u0111\u1EC1 c\u1EED B\xE0n th\u1EAFng th\xE1ng \u1EDF Premier League.",
        source: "https://www.manutd.com/en/news/marcus-rashford-nominated-for-premier-league-goal-of-the-month-march-2024"
      },
      {
        id: "garnacho",
        name: "Alejandro Garnacho",
        short: "Garnacho",
        position: "FW",
        number: 17,
        country: "Argentina",
        fact: "Garnacho m\u1EDF t\u1EF7 s\u1ED1 \u1EDF Wembley tr\u01B0\u1EDBc khi Mainoo ghi b\xE0n th\u1EE9 hai trong tr\u1EADn chung k\u1EBFt FA Cup 2024.",
        source: cupFinal
      }
    ],
    {
      player: "garnacho",
      fact: "C\xFA ng\u1EA3 b\xE0n \u0111\xE8n tr\xEAn s\xE2n Everton th\xE1ng 11 n\u0103m 2023 gi\xFAp Garnacho gi\xE0nh gi\u1EA3i B\xE0n th\u1EAFng \u0111\u1EB9p nh\u1EA5t m\xF9a c\u1EE7a Manchester United.",
      source: "https://www.manutd.com/en/news/alejandro-garnacho-wins-man-utd-goal-of-the-season-award-2023-24"
    }
  ),
  ...makeClubCards(
    "tottenham",
    [
      {
        id: "son",
        name: "Son Heung-min",
        short: "Son",
        position: "FW",
        number: 7,
        country: "H\xE0n Qu\u1ED1c",
        fact: "Spurs trao b\u0103ng \u0111\u1ED9i tr\u01B0\u1EDFng cho Son v\xE0o th\xE1ng 8 n\u0103m 2023, ngay tr\u01B0\u1EDBc v\xF2ng khai m\u1EA1c Premier League.",
        source: spursCaptains
      },
      {
        id: "romero",
        name: "Cristian Romero",
        short: "Romero",
        position: "DF",
        number: 17,
        country: "Argentina",
        fact: "M\xF9a 2023/24, Romero c\xF9ng James Maddison gi\u1EEF vai tr\xF2 \u0111\u1ED9i ph\xF3, h\u1ED7 tr\u1EE3 \u0111\u1ED9i tr\u01B0\u1EDFng Son Heung-min.",
        source: spursCaptains
      },
      {
        id: "vicario",
        name: "Guglielmo Vicario",
        short: "Vicario",
        position: "GK",
        number: 13,
        country: "\xDD",
        fact: "Ngay m\xF9a \u0111\u1EA7u ch\u01A1i \u1EDF Anh, Vicario b\u1EAFt tr\u1ECDn t\u1EEBng ph\xFAt c\u1EE7a 38 tr\u1EADn Premier League cho Tottenham.",
        source: mostMinutes
      },
      {
        id: "maddison",
        name: "James Maddison",
        short: "Maddison",
        position: "MF",
        number: 10,
        country: "Anh",
        fact: "Maddison l\u1EA7n \u0111\u1EA7u kho\xE1c \xE1o s\u1ED1 10 cho Spurs m\xF9a 2023/24. C\xF9ng \u0111\u1EE3t c\xF4ng b\u1ED1 s\u1ED1 \xE1o, Vicario nh\u1EADn s\u1ED1 13.",
        source: "https://www.tottenhamhotspur.com/news/988283/202324-premier-league-squad-numbers-confirmed"
      },
      {
        id: "porro",
        name: "Pedro Porro",
        short: "Porro",
        position: "DF",
        number: 23,
        country: "T\xE2y Ban Nha",
        fact: "C\xFA s\xFAt xa h\u1EA1 Burnley \u1EDF FA Cup mang v\u1EC1 cho Porro gi\u1EA3i B\xE0n th\u1EAFng th\xE1ng 1 n\u0103m 2024 c\u1EE7a Tottenham.",
        source: "https://www.tottenhamhotspur.com/news/986991/porro-claims-clubs-goal-of-the-month-title-for-january"
      }
    ],
    {
      player: "son",
      fact: "Trong chi\u1EBFn th\u1EAFng 5\u20132 t\u1EA1i s\xE2n Burnley, Son l\u1EADp hat-trick c\xF2n hai \u0111\u1ED9i ph\xF3 Romero v\xE0 Maddison m\u1ED7i ng\u01B0\u1EDDi ghi m\u1ED9t b\xE0n.",
      source: "https://www.tottenhamhotspur.com/news/987845/sonny-on-romero-maddison-and-why-the-collective-is-everything"
    }
  )
];
var uclCards = uclTeams.flatMap(
  (team) => team.players.map((player) => ({
    ...player,
    club: team.id,
    season: "2026/27",
    collection: "ucl-2627",
    edition: "Base",
    rarity: "Base"
  }))
);
var cards = [...eplCards, ...uclCards, ...premierCards, ...nbaCards];
var knownClubs = new Map(eplClubs.map((club) => [club.id, club]));
var uclClubs = uclTeams.map(
  ({ id, name, short, color, secondary }) => knownClubs.get(id) ?? { id, name, short, color, secondary, story: "" }
);
for (const team of [...uclClubs, ...premierTeams, ...nbaTeams]) {
  if (!knownClubs.has(team.id)) knownClubs.set(team.id, team);
}
var clubs = Array.from(knownClubs.values());
var collections = {
  "nba-2627": {
    id: "nba-2627",
    league: "NBA",
    short: "NBA",
    season: "2026/27",
    cards: nbaCards,
    clubs: nbaTeams
  },
  "epl-2627": {
    id: "epl-2627",
    league: "Premier League",
    short: "EPL",
    season: "2026/27",
    cards: premierCards,
    clubs: premierTeams.map((team) => knownClubs.get(team.id))
  },
  "ucl-2627": {
    id: "ucl-2627",
    league: "UEFA Champions League",
    short: "C1",
    season: "2026/27",
    cards: uclCards,
    clubs: uclClubs
  },
  "epl-2324": {
    id: "epl-2324",
    league: "Premier League",
    short: "EPL",
    season: "2023/24",
    cards: eplCards,
    clubs: eplClubs
  }
};
var collectionList = Object.values(collections);
var isStarter = (card) => card.collection === "epl-2324" && card.edition === "Base";
var cardLabel = (card) => collections[card.collection].short + " " + card.season + (card.edition === "Base" ? "" : " \xB7 " + card.edition);
var questions = [
  {
    id: "arsenal-1",
    club: "arsenal",
    prompt: "David Raya gi\u1EEF s\u1EA1ch l\u01B0\u1EDBi bao nhi\xEAu tr\u1EADn khi \u0111o\u1EA1t G\u0103ng tay v\xE0ng Premier League 2023/24?",
    options: ["12 tr\u1EADn", "16 tr\u1EADn", "20 tr\u1EADn"],
    title: "G\u0103ng tay v\xE0ng"
  },
  {
    id: "arsenal-2",
    club: "arsenal",
    prompt: "Rice \u1EA5n \u0111\u1ECBnh chi\u1EBFn th\u1EAFng 4\u20133 \u1EDF Luton th\xE1ng 12 n\u0103m 2023 b\u1EB1ng c\xE1ch n\xE0o?",
    options: ["S\xFAt ph\u1EA1t tr\u1EF1c ti\u1EBFp", "V\xF4-l\xEA ch\xE2n tr\xE1i", "\u0110\xE1nh \u0111\u1EA7u"],
    title: "Ph\xFAt b\xF9 gi\u1EDD \u1EDF Luton"
  },
  {
    id: "arsenal-3",
    club: "arsenal",
    prompt: "Saka m\u1EDF t\u1EF7 s\u1ED1 tr\u1EADn t\u1EE9 k\u1EBFt l\u01B0\u1EE3t \u0111i Champions League th\xE1ng 4 n\u0103m 2024 tr\u01B0\u1EDBc \u0111\u1ED1i th\u1EE7 n\xE0o?",
    options: ["Bayern M\xFCnchen", "Porto", "Dortmund"],
    title: "T\u1EE9 k\u1EBFt Champions League"
  },
  {
    id: "man-city-1",
    club: "man-city",
    prompt: "Haaland ghi bao nhi\xEAu b\xE0n khi gi\xE0nh Chi\u1EBFc gi\xE0y v\xE0ng Premier League 2023/24?",
    options: ["27 b\xE0n", "31 b\xE0n", "36 b\xE0n"],
    title: "Chi\u1EBFc gi\xE0y v\xE0ng"
  },
  {
    id: "man-city-2",
    club: "man-city",
    prompt: "Ai \u0111\u01B0\u1EE3c b\u1EA7u l\xE0 C\u1EA7u th\u1EE7 hay nh\u1EA5t Premier League m\xF9a 2023/24?",
    options: ["Erling Haaland", "Phil Foden", "R\xFAben Dias"],
    title: "C\u1EA7u th\u1EE7 c\u1EE7a m\xF9a gi\u1EA3i"
  },
  {
    id: "man-city-3",
    club: "man-city",
    prompt: "Sau c\xFA \u0111\xFAp c\u1EE7a Foden, ai \u1EA5n \u0111\u1ECBnh t\u1EF7 s\u1ED1 3\u20131 tr\u01B0\u1EDBc West Ham \u1EDF v\xF2ng cu\u1ED1i m\xF9a 2023/24?",
    options: ["Kevin De Bruyne", "Bernardo Silva", "Rodri"],
    title: "Ng\xE0y n\xE2ng c\xFAp"
  },
  {
    id: "liverpool-1",
    club: "liverpool",
    prompt: "Salah c\xE1n m\u1ED1c 200 b\xE0n cho Liverpool v\xE0o th\xE1ng 12 n\u0103m 2023 ngay tr\xEAn s\xE2n \u0111\u1ED9i n\xE0o?",
    options: ["Chelsea", "Crystal Palace", "West Ham United"],
    title: "C\u1ED9t m\u1ED1c 200 b\xE0n"
  },
  {
    id: "liverpool-2",
    club: "liverpool",
    prompt: "Ai chuy\u1EC1n b\xF3ng cho Alexander-Arnold g\u1EE1 h\xF2a \u1EDF Etihad th\xE1ng 11 n\u0103m 2023?",
    options: ["Mohamed Salah", "Luis D\xEDaz", "Cody Gakpo"],
    title: "B\xE0n g\u1EE1 \u1EDF Etihad"
  },
  {
    id: "liverpool-3",
    club: "liverpool",
    prompt: "Trong chung k\u1EBFt C\xFAp Li\xEAn \u0111o\xE0n 2024, Van Dijk \u0111\xE1nh \u0111\u1EA7u ghi b\xE0n t\u1EEB pha b\xF3ng n\xE0o?",
    options: [
      "Qu\u1EA3 t\u1EA1t trong m\u1ED9t pha ph\u1EA3n c\xF4ng",
      "\u0110\u01B0\u1EDDng ph\u1EA5t d\xE0i t\u1EEB th\u1EE7 m\xF4n",
      "Qu\u1EA3 ph\u1EA1t g\xF3c c\u1EE7a Tsimikas"
    ],
    title: "\u0110\xEAm chung k\u1EBFt Wembley"
  },
  {
    id: "chelsea-1",
    club: "chelsea",
    prompt: "Sterling \u0111\u1ED5i t\u1EEB s\u1ED1 \xE1o 17 sang s\u1ED1 n\xE0o t\u1EA1i Chelsea v\xE0o \u0111\u1EA7u m\xF9a 2023/24?",
    options: ["S\u1ED1 11", "S\u1ED1 20", "S\u1ED1 7"],
    title: "S\u1ED1 \xE1o m\u1EDBi"
  },
  {
    id: "chelsea-2",
    club: "chelsea",
    prompt: "Thiago Silva tr\u1EDF v\u1EC1 c\xE2u l\u1EA1c b\u1ED9 Brazil n\xE0o sau khi r\u1EDDi Chelsea n\u0103m 2024?",
    options: ["Fluminense", "Santos", "Palmeiras"],
    title: "Ng\xE0y tr\u1EDF v\u1EC1 Brazil"
  },
  {
    id: "chelsea-3",
    club: "chelsea",
    prompt: "Trong tr\u1EADn Chelsea th\u1EAFng Everton 6\u20130 th\xE1ng 4 n\u0103m 2024, Palmer ghi bao nhi\xEAu b\xE0n?",
    options: ["Ba b\xE0n", "B\u1ED1n b\xE0n", "N\u0103m b\xE0n"],
    title: "M\xE0n tr\xECnh di\u1EC5n c\u1EE7a Palmer"
  },
  {
    id: "man-utd-1",
    club: "man-utd",
    prompt: "Ai \u0111\u01B0\u1EE3c ch\xEDnh c\xE1c \u0111\u1ED3ng \u0111\u1ED9i b\u1EA7u l\xE0 C\u1EA7u th\u1EE7 hay nh\u1EA5t Manchester United m\xF9a 2023/24?",
    options: ["Diogo Dalot", "Marcus Rashford", "Bruno Fernandes"],
    title: "L\xE1 phi\u1EBFu c\u1EE7a \u0111\u1ED3ng \u0111\u1ED9i"
  },
  {
    id: "man-utd-2",
    club: "man-utd",
    prompt: "Ai ghi b\xE0n c\xF2n l\u1EA1i cho United sau pha m\u1EDF t\u1EF7 s\u1ED1 c\u1EE7a Garnacho \u1EDF chung k\u1EBFt FA Cup 2024?",
    options: ["Scott McTominay", "Marcus Rashford", "Kobbie Mainoo"],
    title: "Chung k\u1EBFt FA Cup"
  },
  {
    id: "man-utd-3",
    club: "man-utd",
    prompt: "Garnacho th\u1EF1c hi\u1EC7n c\xFA ng\u1EA3 b\xE0n \u0111\xE8n \u0111o\u1EA1t gi\u1EA3i B\xE0n th\u1EAFng m\xF9a c\u1EE7a United tr\xEAn s\xE2n \u0111\u1ED9i n\xE0o?",
    options: ["Fulham", "Everton", "Brentford"],
    title: "C\xFA ng\u1EA3 b\xE0n \u0111\xE8n"
  },
  {
    id: "tottenham-1",
    club: "tottenham",
    prompt: "Son nh\u1EADn b\u0103ng \u0111\u1ED9i tr\u01B0\u1EDFng m\xF9a h\xE8 2023. C\u1EB7p c\u1EA7u th\u1EE7 n\xE0o \u0111\u01B0\u1EE3c ch\u1ECDn l\xE0m \u0111\u1ED9i ph\xF3?",
    options: ["Vicario v\xE0 Porro", "Romero v\xE0 Maddison", "Porro v\xE0 Udogie"],
    title: "Ban c\xE1n s\u1EF1 m\u1EDBi"
  },
  {
    id: "tottenham-2",
    club: "tottenham",
    prompt: "Pha s\xFAt xa c\u1EE7a Pedro Porro h\u1EA1 Burnley th\xE1ng 1 n\u0103m 2024 di\u1EC5n ra \u1EDF gi\u1EA3i n\xE0o?",
    options: ["Premier League", "C\xFAp Li\xEAn \u0111o\xE0n", "FA Cup"],
    title: "C\xFA s\xFAt xa c\u1EE7a Porro"
  },
  {
    id: "tottenham-3",
    club: "tottenham",
    prompt: "Son \u0111\xF3ng g\xF3p bao nhi\xEAu b\xE0n trong chi\u1EBFn th\u1EAFng 5\u20132 c\u1EE7a Spurs t\u1EA1i Burnley m\xF9a 2023/24?",
    options: ["Ba b\xE0n", "M\u1ED9t b\xE0n", "Hai b\xE0n"],
    title: "C\u01A1n m\u01B0a b\xE0n th\u1EAFng \u1EDF Burnley"
  }
];

// nguon-goc/lib/card-shop.ts
var shopSeries = ["epl-2627", "ucl-2627", "nba-2627"];
var shopPrice = 1500;
var bidStep = 50;
var holdWindow = 3 * 6e4;
var lockWindow = 30 * 6e4;
var shopLaunch = Date.parse("2026-12-13T00:00:00+07:00");
var shopSpan = 6 * 36e5;
function shopStart(now) {
  return shopLaunch + Math.max(0, Math.floor((now - shopLaunch) / shopSpan)) * shopSpan;
}

// nguon-goc/lib/rules.ts
var milestones = [7, 14, 21, 28];
var baseReward = (day) => (/* @__PURE__ */ new Date(day + "T00:00:00Z")).getUTCDay() === 0 ? 500 : 100;
var vietnamDay = (now = Date.now()) => new Date(now + 7 * 36e5).toISOString().slice(0, 10);
var dayStart = (day) => Date.parse(day + "T00:00:00+07:00");
function weekDay(day) {
  const start = dayStart(day);
  return vietnamDay(
    start - ((/* @__PURE__ */ new Date(day + "T12:00:00Z")).getUTCDay() + 6) % 7 * 864e5
  );
}

// nguon-goc/lib/card-shop-server.ts
function selectShopCards() {
  const names = /* @__PURE__ */ new Set();
  const result = [];
  for (const series of shopSeries) {
    const pool = collections[series].cards.filter(
      (c) => !names.has(athlete(c.name))
    );
    for (let n = 0; n < 3; ) {
      const [card] = pool.splice(Math.floor(Math.random() * pool.length), 1);
      const key = athlete(card.name);
      if (names.has(key)) continue;
      names.add(key);
      result.push(card.id);
      n++;
    }
  }
  return result;
}
function athlete(name) {
  return name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]/g, "");
}
var byId = new Map(cards.map((c) => [c.id, c]));
async function settleAuctions(db, now) {
  await settleMarket(db, now, false);
  await settleMarket(db, now, true);
}
async function settleMarket(db, now, decor) {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock", bidTable = decor ? "cam_decor_bids" : "cam_card_bids";
  const due = (await db.prepare(
    `SELECT starts,item,closes FROM ${stockTable}
   WHERE leader IS NOT NULL AND buyer IS NULL AND closes<=? ORDER BY closes,starts,position LIMIT 24`
  ).bind(now).all()).results;
  if (!due.length) return;
  const q = (sql, ...v) => db.prepare(sql).bind(...v);
  await db.batch(
    due.flatMap(({ starts, item, closes }) => {
      const receipt = crypto.randomUUID();
      const card = decor ? piece(item) : byId.get(item);
      if (!card) throw Error("Missing auction card");
      return [
        q(
          `UPDATE ${stockTable} SET buyer=leader,receipt=?1,sold_at=min(closes,starts+${shopSpan}-1),
    duplicate=EXISTS(SELECT 1 FROM cam_items i WHERE i.player=${stockTable}.leader AND i.item=${stockTable}.item)
    WHERE starts=?2 AND item=?3 AND buyer IS NULL AND leader IS NOT NULL AND closes=?4 AND closes<=?5`,
          receipt,
          starts,
          item,
          closes,
          now
        ),
        q(
          `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
    SELECT buyer,'auction/'||starts||'/'||item,?1,closes,-100*price,0
    FROM ${stockTable} WHERE receipt=?2`,
          vietnamDay(closes),
          receipt
        ),
        q(
          `INSERT INTO cam_items(player,item,kind,club,source,stamp)
    SELECT buyer,item,'${decor ? "gear" : "card"}',?1,'${decor ? "\u0110\u1EA5u gi\xE1 v\u1EADt ph\u1EA9m" : "\u0110\u1EA5u gi\xE1 th\u1EBB"}',closes
    FROM ${stockTable} WHERE receipt=?2 AND duplicate=0`,
          "club" in card ? card.club : null,
          receipt
        )
      ];
    })
  );
  if (due.length === 24) await settleMarket(db, now, decor);
}
async function shopWindow(db, uid, now, decor = false) {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock", bidTable = decor ? "cam_decor_bids" : "cam_card_bids";
  await settleAuctions(db, now);
  const starts = shopStart(now), ends = starts + shopSpan;
  const q = (sql, ...v) => db.prepare(sql).bind(...v);
  const read = q(
    `SELECT item,buyer IS NOT NULL AS sold,buyer=?2 AS mine,
   buyer IS NULL AND leader=?2 AS leading,price,
   COALESCE((SELECT max(b.price) FROM ${bidTable} b WHERE b.player=?2 AND b.starts=?1 AND b.item=s.item),0) AS last,
   coalesce(closes,?3) AS closes
   FROM ${stockTable} s WHERE starts=?1 ORDER BY position`,
    starts,
    uid,
    ends - lockWindow
  );
  const [lots, wallet, history] = await db.batch([
    read,
    q("SELECT hundredths,held FROM cam_funds WHERE player=?", uid),
    q(
      `SELECT b.starts,b.item,max(b.price) AS price,s.buyer=?1 AS won,s.buyer IS NOT NULL AS closed,
       s.buyer IS NULL AND s.leader=?1 AS leading
       FROM ${bidTable} b JOIN ${stockTable} s ON s.starts=b.starts AND s.item=b.item
       WHERE b.player=?1 GROUP BY b.starts,b.item ORDER BY b.starts DESC,max(b.placed) DESC LIMIT 24`,
      uid
    )
  ]);
  let rows = lots.results;
  if (!rows.length) {
    const insert = q(
      `INSERT INTO ${stockTable}(starts,item,position)
      SELECT ?1,value,key FROM json_each(?2)
      WHERE NOT EXISTS(SELECT 1 FROM ${stockTable} WHERE starts=?1)`,
      starts,
      JSON.stringify(decor ? decorLots() : selectShopCards())
    );
    rows = (await db.batch([insert, read]))[1].results;
  }
  return {
    starts,
    ends,
    now,
    balance: wallet.results.length ? Number(wallet.results[0].hundredths) / 100 : null,
    held: Number(wallet.results[0]?.held ?? 0) / 100,
    stock: rows.map((r) => ({
      item: r.item,
      sold: !!r.sold,
      mine: !!r.mine,
      leading: !!r.leading,
      price: r.price || (r.sold ? 1e3 : 0),
      next: r.price ? r.price + bidStep : shopPrice,
      closes: r.closes,
      last: r.last
    })),
    history: history.results.map((r) => ({
      starts: Number(r.starts),
      item: String(r.item),
      price: Number(r.price),
      won: !!r.won,
      closed: !!r.closed,
      leading: !!r.leading
    }))
  };
}
async function bidShopCard(db, uid, starts, item, amount, now, fail2, decor = false) {
  const stockTable = decor ? "cam_decor_stock" : "cam_shop_stock", bidTable = decor ? "cam_decor_bids" : "cam_card_bids";
  if (now < shopLaunch || typeof starts !== "number" || starts !== shopStart(now))
    return fail2("Phi\xEAn \u0111\xE3 \u0111\u1ED5i. H\xE3y t\u1EA3i l\u1EA1i qu\u1EA7y.");
  const card = typeof item === "string" && (decor ? piece(item) : byId.get(item));
  if (!card) return fail2("M\xF3n kh\xF4ng h\u1EE3p l\u1EC7.");
  if (typeof amount !== "number" || !Number.isSafeInteger(amount) || amount < shopPrice || (amount - shopPrice) % bidStep !== 0)
    return fail2("Gi\xE1 ch\u01B0a h\u1EE3p l\u1EC7. M\u1ED7i b\u01B0\u1EDBc t\u0103ng 50 b\xE1nh bao.");
  const token2 = crypto.randomUUID(), ends = starts + shopSpan;
  const stamp = "max(?6,cast(unixepoch('subsec')*1000 AS INTEGER))";
  const [accepted] = await db.batch([
    db.prepare(
      `UPDATE ${stockTable} SET leader=?1,price=?2,bid_token=?3,bid_at=${stamp},
    closes=min(?7,max(?8,${stamp}+${holdWindow}))
    WHERE starts=?4 AND item=?5 AND buyer IS NULL AND leader IS NOT ?1
    AND ${stamp} < COALESCE(closes,?8)
    AND ?2=CASE WHEN leader IS NULL THEN ${shopPrice} ELSE price+${bidStep} END
    AND EXISTS(SELECT 1 FROM cam_funds WHERE player=?1 AND hundredths>=100*?2)`
    ).bind(uid, amount, token2, starts, card.id, now, ends, ends - lockWindow),
    db.prepare(
      `INSERT INTO ${bidTable}(starts,item,price,player,placed)
       SELECT starts,item,price,leader,bid_at FROM ${stockTable} WHERE starts=? AND item=? AND bid_token=?`
    ).bind(starts, card.id, token2)
  ]);
  if (!accepted.meta.changes) {
    const state = await db.prepare(
      `SELECT buyer IS NOT NULL OR coalesce(closes,?4)<=max(?5,cast(unixepoch('subsec')*1000 AS INTEGER)) AS closed,
   leader=?1 AS mine,price FROM ${stockTable} WHERE starts=?2 AND item=?3`
    ).bind(uid, starts, card.id, ends - lockWindow, now).first();
    if (!state) return fail2("M\xF3n n\xE0y kh\xF4ng c\xF3 trong phi\xEAn.");
    if (state.closed)
      return fail2("Phi\xEAn \u0111\xE3 ch\u1ED1t. Gi\xE1 c\u1EE7a b\u1EA1n kh\xF4ng \u0111\u01B0\u1EE3c ghi nh\u1EADn.");
    if (state.mine) return fail2("B\u1EA1n \u0111ang d\u1EABn gi\xE1.");
    if ((state.price ? state.price + bidStep : shopPrice) !== amount)
      return fail2("Gi\xE1 \u0111\xE3 \u0111\u1ED5i. Xem l\u1EA1i m\u1EE9c m\u1EDBi tr\u01B0\u1EDBc khi x\xE1c nh\u1EADn.");
    return fail2("Kh\xF4ng \u0111\u1EE7 b\xE1nh bao kh\u1EA3 d\u1EE5ng. Ki\u1EC3m tra s\u1ED1 \u0111ang \u0111\u01B0\u1EE3c gi\u1EEF.");
  }
  return "B\u1EA1n \u0111ang d\u1EABn gi\xE1 " + card.name + ". \u0110\xE3 gi\u1EEF " + amount.toLocaleString("vi-VN") + " b\xE1nh bao.";
}

// nguon-goc/lib/free-picks.ts
var once = "NOT EXISTS (SELECT 1 FROM cam_release WHERE id='cam-free-picks')";
var packCase = "CASE league WHEN 'epl' THEN 'epl-2627' WHEN 'c1' THEN 'ucl-2627' WHEN 'nba' THEN 'nba-2627' END";
async function retireTickets(db, now) {
  const day = vietnamDay(now);
  if (await db.prepare("SELECT 1 FROM cam_release WHERE id='cam-free-picks'").first())
    return;
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  await db.batch([
    q(`INSERT INTO cam_album_packs(player,code,series,received,opened,receipt,card,buns,duplicate)
    SELECT player,code,series,received,opened,receipt,card,buns,duplicate FROM cam_packs WHERE ${once}`),
    q(
      `WITH usage_by_day AS (
      SELECT p.player,p.day,count(*) AS n FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture
      WHERE f.status NOT IN ('cancelled','postponed') GROUP BY p.player,p.day
     ), used AS (
       SELECT player,sum(max(n-5,0)) AS extra,sum(CASE WHEN day=?1 THEN n ELSE 0 END) AS today
       FROM usage_by_day GROUP BY player
     ), pack AS (SELECT player,sum(tickets) AS n FROM cam_packs WHERE opened IS NOT NULL GROUP BY player),
     promo AS (SELECT player,sum(tickets) AS n FROM cam_redemptions WHERE day=?1 GROUP BY player),
     remaining AS (
      SELECT m.player,max(0,coalesce(pack.n,0)-coalesce(used.extra,0)) AS packs,
      min(coalesce(promo.n,0),max(0,5-coalesce(used.today,0))) AS codes
      FROM cam_members m LEFT JOIN pack USING(player) LEFT JOIN used USING(player) LEFT JOIN promo USING(player)
     )
     INSERT INTO cam_ticket_exchange(player,from_packs,from_codes,credit,stamp)
     SELECT player,packs,codes,100*(packs+codes),?2 FROM remaining WHERE packs+codes>0 AND ${once}`,
      day,
      now
    ),
    q(
      `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
      SELECT player,'ticket-exchange/v1',?1,stamp,credit*100,0 FROM cam_ticket_exchange WHERE ${once}`,
      day
    ),
    // Include choices awaiting results. A match already decided at cutover stays historical.
    q(`UPDATE cam_picks SET pack_series=(SELECT ${packCase} FROM cam_matches f
       WHERE f.id=cam_picks.fixture AND (f.status IN ('scheduled','live','postponed') OR (f.status='final' AND f.outcome IS NULL)))
       WHERE ${once}`),
    q(
      `INSERT INTO cam_release(id,opened,existing_accounts,matching_balances)
      SELECT 'cam-free-picks',?1,(SELECT count(*) FROM cam_ticket_exchange),
      (SELECT count(*) FROM cam_ticket_exchange t JOIN cam_entries e USING(player) WHERE e.entry='ticket-exchange/v1' AND e.delta=100*t.credit)
      WHERE ${once}`,
      now
    )
  ]);
}
async function issueMatchRewards(db, now, uid) {
  const params = uid === void 0 ? [now] : [now, uid];
  const winners = `FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id
      WHERE f.status='final' AND f.outcome=p.choice
      AND p.stamp<f.kickoff AND f.kickoff<=?1 ${uid === void 0 ? "" : "AND p.player=?2"}`;
  const packs = `${winners} AND p.pack_series IS NOT NULL AND p.pack_series=${packCase}
    AND NOT EXISTS(SELECT 1 FROM cam_album_packs a WHERE a.player=p.player AND a.code='match/'||p.fixture)`;
  const chests = `${winners} AND p.stamp>=(SELECT opened FROM cam_release WHERE id='cam-free-picks')
    AND NOT EXISTS(SELECT 1 FROM cam_chests a WHERE a.player=p.player AND a.code='match/'||p.fixture)`;
  if (uid !== void 0 && !await db.prepare(
    `SELECT 1 WHERE EXISTS(SELECT 1 ${packs}) OR EXISTS(SELECT 1 ${chests})`
  ).bind(...params).first())
    return;
  await db.batch([
    db.prepare(
      `INSERT INTO cam_album_packs(player,code,series,received)
       SELECT p.player,'match/'||p.fixture,p.pack_series,?1 ${packs}
       ON CONFLICT(player,code) DO NOTHING`
    ).bind(...params),
    db.prepare(
      `INSERT INTO cam_chests(player,code,box,item,received)
       SELECT p.player,'match/'||p.fixture,(random() & 7),'',?1 ${chests}
       ON CONFLICT(player,code) DO NOTHING`
    ).bind(...params)
  ]);
}

// nguon-goc/lib/pack.ts
var welcome = {
  version: "1.1",
  code: "welcome-1.1",
  series: "ucl-2627"
};
var premierGift = {
  series: "epl-2627",
  codes: ["epl-2627-gift-1", "epl-2627-gift-2", "epl-2627-gift-3"]
};
var nbaGift = {
  series: "nba-2627",
  code: "nba-2627-welcome"
};
function packName(id) {
  return "Pack " + collections[id].short + " " + collections[id].season;
}
var majorClubs = /* @__PURE__ */ new Set([
  "man-city",
  "arsenal",
  "liverpool",
  "barcelona",
  "man-utd",
  "chelsea",
  "real-madrid",
  "bayern-munchen",
  "paris",
  "inter",
  "atleti",
  "b-dortmund",
  "tottenham"
]);
var headliners = /* @__PURE__ */ new Set([
  "Kylian Mbapp\xE9",
  "Lamine Yamal",
  "Erling Haaland",
  "Bukayo Saka",
  "Mohamed Salah",
  "Harry Kane",
  "Phil Foden",
  "Vin\xEDcius J\xFAnior",
  "Jude Bellingham",
  "Ousmane Demb\xE9l\xE9",
  "Viktor Gy\xF6keres",
  "Bruno Fernandes",
  "Cole Palmer",
  "Son Heung-min",
  "Rodri",
  "Florian Wirtz",
  "Virgil van Dijk"
]);
function cardWeight(c) {
  if (c.edition === "Club Heroes") return 1;
  if (majorClubs.has(c.club)) {
    if (headliners.has(c.name) || (c.stats?.rating ?? 0) >= 7.6) return 2;
    return (c.stats?.rating ?? 0) >= 7.2 ? 4 : 6;
  }
  return 8;
}
function totalWeight(series) {
  return collections[series].cards.reduce((sum, c) => sum + cardWeight(c), 0);
}
function cardForIndex(series, index) {
  if (!Number.isInteger(index) || index < 0) throw RangeError("Invalid index");
  for (const c of collections[series].cards) {
    index -= cardWeight(c);
    if (index < 0) return c;
  }
  throw RangeError("Invalid index");
}

// nguon-goc/lib/launch.ts
var ready = false;
var giftRows = JSON.stringify([
  ...premierGift.codes.map((code) => [code, premierGift.series]),
  [nbaGift.code, nbaGift.series]
]);
function issueSeasonGifts(db, now, uid) {
  const members = uid === void 0 ? "cam_members" : "(SELECT ?3 AS player)";
  return db.prepare(
    `INSERT INTO cam_album_packs(player,code,series,received)
       SELECT m.player,json_extract(g.value,'$[0]'),json_extract(g.value,'$[1]'),?1
       FROM ${members} m CROSS JOIN json_each(?2) g
       WHERE NOT EXISTS (
         SELECT 1 FROM cam_album_packs p WHERE p.player=m.player AND p.code=json_extract(g.value,'$[0]')
       ) ON CONFLICT(player,code) DO NOTHING`
  ).bind(now, giftRows, ...uid === void 0 ? [] : [uid]);
}
async function ensureLaunch(db, now) {
  if (ready) return;
  const key = "cam-collection-v1";
  if (!await db.prepare("SELECT id FROM cam_release WHERE id=?").bind(key).first()) {
    await db.batch([
      db.prepare(
        `INSERT INTO cam_members(player,public_id,joined,nickname,nickname_key,opening_hundredths,legacy)
        SELECT w.player,lower(hex(randomblob(10))),p.joined,n.name,n.name_key,w.hundredths,1
        FROM game_wallets w JOIN players p ON p.id=w.player LEFT JOIN room_names n ON n.player=w.player
        WHERE NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?)
        ON CONFLICT(player) DO NOTHING`
      ).bind(key),
      db.prepare(
        `INSERT OR IGNORE INTO cam_matches(id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo)
        SELECT id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo FROM football_fixtures
        WHERE kickoff BETWEEN ? AND ? AND NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?)`
      ).bind(now - 7 * 864e5, now + 7 * 864e5, key),
      db.prepare(
        `INSERT INTO cam_release(id,opened,existing_accounts,matching_balances)
        SELECT ?1,?2,(SELECT COUNT(*) FROM players),(SELECT COUNT(*) FROM cam_members m JOIN game_wallets w ON w.player=m.player WHERE m.legacy=1 AND m.opening_hundredths=w.hundredths)
        WHERE NOT EXISTS(SELECT 1 FROM cam_release WHERE id=?1)`
      ).bind(key, now)
    ]);
  }
  await retireTickets(db, now);
  await issueSeasonGifts(db, now).run();
  await ensureCases(db, now);
  await issueMatchRewards(db, now);
  ready = true;
}

// nguon-goc/lib/open-pack.ts
function randomBelow(limit) {
  const bound = 4294967296 - 4294967296 % limit;
  const value = new Uint32Array(1);
  do
    crypto.getRandomValues(value);
  while (value[0] >= bound);
  return value[0] % limit;
}
function drawCard(series) {
  return cardForIndex(series, randomBelow(totalWeight(series)));
}
async function openPack(db, uid, code, day, now) {
  const row = await db.prepare(
    "SELECT series,opened FROM cam_album_packs WHERE player=? AND code=?"
  ).bind(uid, code).first();
  if (!row || !Object.hasOwn(collections, row.series)) return false;
  if (row.opened !== null) return true;
  const selected = drawCard(row.series), nonce = crypto.randomUUID(), buns = 100 + randomBelow(101);
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  await db.batch([
    q(
      `UPDATE cam_album_packs SET opened=?3,receipt=?4,buns=?5,
    card=?6, duplicate=EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?6)
    WHERE player=?1 AND code=?2 AND opened IS NULL`,
      uid,
      code,
      now,
      nonce,
      buns,
      selected.id
    ),
    q(
      `INSERT INTO cam_entries(player,entry,day,stamp,delta,xp)
     SELECT player,'pack/'||code,?3,opened,100*buns,0 FROM cam_album_packs WHERE player=?1 AND receipt=?2`,
      uid,
      nonce,
      day
    ),
    q(
      `INSERT INTO cam_items(player,item,kind,club,source,stamp)
     SELECT player,card,'card',?3,?4,opened
     FROM cam_album_packs WHERE player=?1 AND receipt=?2 AND duplicate=0`,
      uid,
      nonce,
      selected.club,
      packName(row.series)
    )
  ]);
  return true;
}

// nguon-goc/lib/avatar.ts
function decodePhoto(raw) {
  const prefix = "data:image/jpeg;base64,";
  if (typeof raw !== "string" || !raw.startsWith(prefix) || raw.length > 200024)
    return null;
  let bytes;
  try {
    bytes = Uint8Array.from(
      atob(raw.slice(prefix.length)),
      (x) => x.charCodeAt(0)
    );
  } catch {
    return null;
  }
  const n = bytes.length;
  if (n > 15e4 || n < 128 || bytes[0] !== 255 || bytes[1] !== 216 || bytes[n - 2] !== 255 || bytes[n - 1] !== 217)
    return null;
  let offset = 2, ok = false;
  while (offset + 4 < n && bytes[offset] === 255) {
    const marker = bytes[offset + 1], size = bytes[offset + 2] * 256 + bytes[offset + 3];
    if (size < 2 || offset + 2 + size > n) return null;
    if (marker === 218) return ok ? bytes : null;
    if (marker === 192 || marker === 194) {
      if (ok || size < 8 || bytes[offset + 5] * 256 + bytes[offset + 6] !== 360 || bytes[offset + 7] * 256 + bytes[offset + 8] !== 360)
        return null;
      ok = true;
    } else if (![224, 219, 196, 221, 226, 238].includes(marker))
      return null;
    offset += size + 2;
  }
  return null;
}
async function saveAvatar(db, uid, b) {
  const frame = b.frame;
  if (typeof frame !== "string") return false;
  if (frame) {
    if (!cards.some((c) => c.id === frame) && !goods.some((g) => g.slot === "frame" && g.id === frame))
      return false;
    if (!await db.prepare("SELECT 1 FROM cam_items WHERE player=? AND item=?").bind(uid, frame).first())
      return false;
  }
  const changes = [
    frame ? db.prepare(
      "INSERT INTO cam_equipped(player,slot,item) VALUES(?,'frame',?) ON CONFLICT(player,slot) DO UPDATE SET item=excluded.item"
    ).bind(uid, frame) : db.prepare("DELETE FROM cam_equipped WHERE player=? AND slot='frame'").bind(uid)
  ];
  if (b.photo === null)
    changes.push(
      db.prepare("DELETE FROM cam_avatars WHERE player=?").bind(uid)
    );
  else if (b.photo !== void 0) {
    const photo = decodePhoto(b.photo);
    if (!photo) return false;
    changes.push(
      db.prepare(
        "INSERT INTO cam_avatars(player,version,photo) VALUES(?,?,?) ON CONFLICT(player) DO UPDATE SET version=excluded.version,photo=excluded.photo"
      ).bind(uid, crypto.randomUUID(), photo)
    );
  }
  await db.batch(changes);
  return true;
}
async function loadPhoto(db, viewer, id, version) {
  return db.prepare(
    `SELECT a.photo FROM cam_avatars a JOIN cam_members m ON a.player=m.player
    WHERE m.public_id=?1 AND a.version=?2 AND (m.visible=1 OR m.player=?3 OR
      (EXISTS(SELECT 1 FROM cam_chat_profiles p WHERE p.player=m.player AND p.show_photo=1)
      AND EXISTS(SELECT 1 FROM cam_chat_messages c WHERE c.player=m.player AND c.removed=0)))`
  ).bind(id, version, viewer).first();
}

// nguon-goc/lib/album-rewards.ts
function albumRewards(series) {
  const size = collections[series].cards.length;
  const goals = Array.from({ length: Math.floor((size - 1) / 10) }, (_, i) => ({
    target: (i + 1) * 10,
    buns: (i + 1) * 100
  }));
  goals.push({
    target: size,
    buns: series === "nba-2627" ? Math.ceil(size / 10) * 100 : series === "epl-2627" ? 3e3 : series === "ucl-2627" ? 1e3 : 500
  });
  return goals.map((g) => ({ ...g, key: "album/" + series + "/" + g.target }));
}

// nguon-goc/lib/collection-rules.ts
var baseDays = 3;
var heroDays = 6;
var unlockDays = (card) => card.edition === "Base" ? baseDays : heroDays;
var requiredBase = (card) => card.edition === "Base" ? [] : cards.filter(
  (c) => c.collection === card.collection && c.club === card.club && c.edition === "Base"
).map((c) => c.id);

// nguon-goc/lib/quiz-keys.ts
var answers = {
  "arsenal-1": 1,
  "arsenal-2": 2,
  "arsenal-3": 0,
  "man-city-1": 0,
  "man-city-2": 1,
  "man-city-3": 2,
  "liverpool-1": 1,
  "liverpool-2": 0,
  "liverpool-3": 2,
  "chelsea-1": 2,
  "chelsea-2": 0,
  "chelsea-3": 1,
  "man-utd-1": 0,
  "man-utd-2": 2,
  "man-utd-3": 1,
  "tottenham-1": 1,
  "tottenham-2": 2,
  "tottenham-3": 0
};

// nguon-goc/lib/football.ts
var leagues = {
  epl: {
    name: "Premier League",
    path: "47/fixtures/premier-league",
    espn: "eng.1"
  },
  c1: {
    name: "Champions League",
    path: "42/fixtures/champions-league",
    espn: "uefa.champions"
  },
  fa: { name: "FA Cup", path: "132/fixtures/fa-cup", espn: "eng.fa" },
  c2: {
    name: "Europa League",
    path: "73/fixtures/europa-league",
    espn: "uefa.europa"
  },
  laliga: { name: "La Liga", path: "87/fixtures/laliga", espn: "esp.1" },
  bundesliga: {
    name: "Bundesliga",
    path: "54/fixtures/bundesliga",
    espn: "ger.1"
  },
  seriea: { name: "Serie A", path: "55/fixtures/serie-a", espn: "ita.1" },
  ligue1: { name: "Ligue 1", path: "53/fixtures/ligue-1", espn: "fra.1" },
  vl: { name: "V.League 1", path: "9088/fixtures/v-league", espn: "vie.1" },
  nba: { name: "NBA", path: "", espn: "nba" }
};
var leagueIds = Object.keys(leagues);
var next48h = 48 * 36e5;

// nguon-goc/lib/account.ts
var Notice = class extends Error {
};
var fail = (msg) => {
  throw new Notice(msg);
};
var idOf = (v) => typeof v === "string" ? v : "";
var validClub = (id) => clubs.some((c) => c.id === id);
var cardById = new Map(cards.map((c) => [c.id, c]));
var gearById = new Map(goods.map((g) => [g.id, g]));
var progressSql = "SELECT day,ordinal,base,bonus FROM daily_claims WHERE player=?1 AND day>=?2 AND day<?3 UNION ALL SELECT day,ordinal,base,bonus FROM cam_attendance WHERE player=?1 AND day>=?2 AND day<?3";
var availableDays = "(SELECT COUNT(*) FROM cam_attendance WHERE player=?1) - (SELECT COALESCE(SUM(collection_days),0) FROM cam_items WHERE player=?1)";
var itemGrant = (db, uid, item, source, now, condition = "1", params = []) => {
  const c = cardById.get(item);
  if (!c && !gearById.has(item)) throw Error("Unknown item");
  return db.prepare(
    "INSERT OR IGNORE INTO cam_items(player,item,kind,club,source,stamp) SELECT ?,?,?,?,?,? WHERE " + condition
  ).bind(
    uid,
    item,
    c ? "card" : "gear",
    c?.club ?? null,
    source,
    now,
    ...params
  );
};
async function beginVisit(db, uid, now) {
  await ensureLaunch(db, now);
  const day = vietnamDay(now);
  await db.batch([
    db.prepare(
      "INSERT OR IGNORE INTO cam_members(player,public_id,joined,opening_hundredths) VALUES(?,lower(hex(randomblob(10))),?,100000)"
    ).bind(uid, day),
    db.prepare("INSERT OR IGNORE INTO cam_activity VALUES(?,?,'login','',?)").bind(uid, day, now),
    db.prepare(
      "INSERT OR IGNORE INTO cam_album_packs(player,code,series,received) VALUES(?,?,?,?)"
    ).bind(uid, welcome.code, welcome.series, now),
    issueSeasonGifts(db, now, uid)
  ]);
  await ensureCases(db, now, uid);
}
async function getAccount(db, uid, now) {
  const day = vietnamDay(now), month = day.slice(0, 7), week = weekDay(day);
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  await settleAuctions(db, now);
  await issueMatchRewards(db, now, uid);
  const rows = await db.batch([
    q(
      `SELECT public_id,nickname,favorite,joined,visible,pins,starter,legacy,b.hundredths,b.held, (SELECT version FROM cam_avatars WHERE player=?1) AS avatar,
      (SELECT COALESCE(SUM(xp),0) FROM cam_entries WHERE player=?1) AS xp, ${availableDays} AS collectionDays
      FROM cam_members m JOIN cam_funds b USING(player) WHERE m.player=?1`,
      uid
    ),
    q(progressSql + " ORDER BY day", uid, month + "-01", month + "-32"),
    q(
      `SELECT item,kind,club,source,stamp,
       (SELECT COUNT(*) FROM cam_shop_stock s WHERE s.buyer=i.player AND s.item=i.item AND s.duplicate=1) +
       (SELECT COUNT(*) FROM cam_decor_stock s WHERE s.buyer=i.player AND s.item=i.item AND s.duplicate=1) +
       (SELECT COUNT(*) FROM cam_chests c WHERE c.player=i.player AND c.item=i.item AND c.duplicate=1) AS shopCopies
       FROM cam_items i WHERE player=? ORDER BY stamp DESC,item`,
      uid
    ),
    q("SELECT slot,item FROM cam_equipped WHERE player=?", uid),
    q("SELECT question FROM cam_quizzes WHERE player=?", uid),
    q(
      "SELECT kind,ref,day FROM cam_activity WHERE player=? AND day>=?",
      uid,
      week
    ),
    q(
      "SELECT entry,day FROM cam_entries WHERE player=? AND day>=? AND (entry LIKE 'task/%' OR entry LIKE 'week/%')",
      uid,
      week
    ),
    q(
      "SELECT from_packs AS packs,from_codes AS codes,credit,stamp FROM cam_ticket_exchange WHERE player=?",
      uid
    ),
    q(
      "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? ORDER BY slot",
      uid
    ),
    q(
      "SELECT code,stamp FROM cam_redemptions WHERE player=? ORDER BY stamp DESC LIMIT 25",
      uid
    ),
    q(
      `SELECT f.id,f.league,f.kickoff,f.home,f.away,f.home_logo AS homeLogo,f.away_logo AS awayLogo,f.status,f.outcome,f.home_score AS homeScore,f.away_score AS awayScore,p.choice,p.stamp,p.day,p.pack_series AS packSeries,
       EXISTS(SELECT 1 FROM cam_album_packs a WHERE a.player=p.player AND a.code='match/'||p.fixture) AS awarded
       FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture WHERE p.player=? ORDER BY f.kickoff DESC, f.id`,
      uid
    ),
    q(
      "SELECT f.status,f.outcome,p.choice,f.league FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture WHERE p.player=? AND f.status='final' AND f.outcome IS NOT NULL ORDER BY f.kickoff DESC,f.id",
      uid
    ),
    q(
      "SELECT code,series,received,opened,card,buns,duplicate FROM cam_album_packs WHERE player=? ORDER BY received DESC,code",
      uid
    ),
    q(
      "SELECT entry FROM cam_entries WHERE player=? AND entry LIKE 'album/%'",
      uid
    ),
    q("SELECT slot,layout,revision FROM cam_studios WHERE player=?", uid),
    q(
      `SELECT code,box,CASE WHEN opened IS NOT NULL OR code LIKE 'order/%' THEN item END AS item,
             item<>'' AS assigned,received,opened FROM cam_chests WHERE player=? ORDER BY opened IS NOT NULL,received DESC,box,code`,
      uid
    )
  ]);
  const packs = rows[12].results;
  const extras = /* @__PURE__ */ new Map();
  for (const pack of packs) {
    if (pack.card && pack.duplicate)
      extras.set(pack.card, (extras.get(pack.card) ?? 0) + 1);
  }
  const owned = rows[2].results.map(({ shopCopies, ...o }) => ({
    ...o,
    copies: 1 + shopCopies + (extras.get(o.item) ?? 0)
  }));
  const m = rows[0].results[0];
  const active = rows[5].results;
  const entries = new Set(rows[6].results.map((r) => r.entry));
  const tasks = dailyTasks.map((t) => ({
    ...t,
    done: t.id === "all" ? dailyTasks.slice(0, 4).every((d) => entries.has("task/" + day + "/" + d.id)) : active.some((a) => a.day === day && a.kind === t.id),
    claimed: entries.has("task/" + day + "/" + t.id)
  }));
  const weeklyProgress = {
    visits: active.filter((a) => a.kind === "login").length,
    tasks: [...entries].filter((e) => e.startsWith("task/")).length,
    quizzes: active.filter((a) => a.kind === "quiz").length,
    clubs: new Set(
      active.filter((a) => a.kind === "discover").map((a) => a.ref)
    ).size,
    journey: active.filter((a) => a.kind === "journey").length
  };
  const weekly = weeklyTasks.map((t) => ({
    ...t,
    progress: weeklyProgress[t.id],
    done: weeklyProgress[t.id] >= t.goal,
    claimed: entries.has("week/" + week + "/" + t.id)
  }));
  const outcomes = rows[11].results;
  let current = 0, best = 0, run = 0;
  for (const r of outcomes) {
    if (r.choice === r.outcome) {
      run++;
      best = Math.max(best, run);
    } else run = 0;
  }
  for (const r of outcomes) {
    if (r.choice !== r.outcome) break;
    current++;
  }
  const correct = outcomes.filter((r) => r.choice === r.outcome).length;
  return {
    studio: readStudio(
      rows[14].results,
      rows[15].results,
      Object.fromEntries(
        rows[3].results.map((r) => [String(r.slot), String(r.item)])
      ),
      JSON.parse(m.pins)
    ),
    id: m.public_id,
    avatar: m.avatar,
    packs,
    claimedAlbums: rows[13].results.map((r) => String(r.entry)),
    name: m.nickname ?? "C\u0110V " + m.public_id.slice(0, 5).toUpperCase(),
    favorite: m.favorite,
    joined: m.joined,
    visible: !!m.visible,
    pins: JSON.parse(m.pins),
    starter: !!m.starter,
    legacy: !!m.legacy,
    balance: m.hundredths / 100,
    held: m.held / 100,
    xp: m.xp,
    collectionDays: m.collectionDays,
    day,
    attendance: rows[1].results,
    owned,
    equipped: Object.fromEntries(
      rows[3].results.map((r) => [String(r.slot), String(r.item)])
    ),
    solved: rows[4].results.map((r) => String(r.question)),
    tasks,
    weekly,
    exchange: rows[7].results[0] ?? null,
    squads: rows[8].results.map((r) => ({
      ...r,
      cards: JSON.parse(String(r.cards))
    })),
    gifts: rows[9].results,
    picks: rows[10].results,
    stats: { settled: outcomes.length, correct, current, best }
  };
}
var offers = {
  CAMKHAIMAC: {
    buns: 100,
    items: ["frame-launch"],
    until: "2027-06-30",
    limit: 1e4
  },
  FANROOM: {
    buns: 0,
    items: ["wall-pennant", "arsenal-saka"],
    until: "2027-06-30",
    limit: 1e4
  }
};
async function giftPreview(db, uid, raw, now) {
  const code = idOf(raw).trim().toUpperCase(), g = Object.hasOwn(offers, code) ? offers[code] : null;
  const day = vietnamDay(now);
  if (!g) return fail("M\xE3 qu\xE0 t\u1EB7ng kh\xF4ng t\u1ED3n t\u1EA1i.");
  if (day > g.until) return fail("M\xE3 qu\xE0 t\u1EB7ng \u0111\xE3 h\u1EBFt h\u1EA1n.");
  const r = await db.prepare(
    `SELECT EXISTS(SELECT 1 FROM cam_redemptions WHERE player=? AND code=?) AS used,
    (SELECT COUNT(*) FROM cam_redemptions WHERE code=?) AS total`
  ).bind(uid, code, code).first();
  if (r?.used) return fail("T\xE0i kho\u1EA3n \u0111\xE3 nh\u1EADn m\xE3 n\xE0y.");
  if ((r?.total ?? 0) >= g.limit) return fail("M\xE3 \u0111\xE3 h\u1EBFt l\u01B0\u1EE3t s\u1EED d\u1EE5ng.");
  return { code, buns: g.buns, items: g.items, until: g.until };
}
async function mutate(db, uid, b, now) {
  const day = vietnamDay(now), month = day.slice(0, 7), week = weekDay(day);
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  const run = async (sql, ...args) => (await q(sql, ...args).run()).meta.changes;
  const activity = (kind, ref = "") => q(
    "INSERT OR IGNORE INTO cam_activity VALUES(?,?,?,?,?)",
    uid,
    day,
    kind,
    ref,
    now
  );
  switch (b.action) {
    case "claimAlbum": {
      const season2 = collectionList.find((s) => s.id === b.series);
      if (!season2) return fail("M\xF9a th\u1EBB kh\xF4ng h\u1EE3p l\u1EC7.");
      const prize = albumRewards(season2.id).find((g) => g.target === b.target);
      if (!prize) return fail("M\u1ED1c s\u01B0u t\u1EADp kh\xF4ng h\u1EE3p l\u1EC7.");
      const paid = await run(
        `INSERT OR IGNORE INTO cam_entries(player,entry,day,stamp,delta,xp)
        SELECT ?1,?2,?3,?4,?5,0 WHERE (SELECT count(*) FROM cam_items
        WHERE player=?1 AND kind='card' AND item IN (SELECT value FROM json_each(?6)))>=?7`,
        uid,
        prize.key,
        day,
        now,
        prize.buns * 100,
        JSON.stringify(season2.cards.map((c) => c.id)),
        prize.target
      );
      if (!paid) return fail("Ch\u01B0a \u0111\u1EE7 th\u1EBB kh\xE1c nhau ho\u1EB7c b\u1EA1n \u0111\xE3 nh\u1EADn m\u1ED1c n\xE0y.");
      return "\u0110\xE3 nh\u1EADn " + prize.buns.toLocaleString("vi-VN") + " b\xE1nh bao t\u1EEB m\u1ED1c " + prize.target + " th\u1EBB " + season2.short + " " + season2.season + ".";
    }
    case "openPack": {
      if (!await openPack(db, uid, idOf(b.code), day, now))
        return fail("Pack n\xE0y kh\xF4ng c\xF3 trong t\xFAi \u0111\u1ED3.");
      return "\u0110\xE3 l\u01B0u qu\xE0 v\xE0 th\u1EBB v\xE0o t\xE0i kho\u1EA3n.";
    }
    case "avatar": {
      if (!await saveAvatar(db, uid, b))
        return fail("\u1EA2nh kh\xF4ng h\u1EE3p l\u1EC7 ho\u1EB7c b\u1EA1n ch\u01B0a s\u1EDF h\u1EEFu khung n\xE0y.");
      return "\u0110\xE3 c\u1EADp nh\u1EADt \u1EA3nh v\xE0 khung \u0111\u1EA1i di\u1EC7n.";
    }
    case "profile": {
      const name = idOf(b.name).normalize("NFC").trim().replace(/\s+/g, " "), favorite = idOf(b.favorite);
      if (!/^[\p{L}\p{N} ._'’-]{2,28}$/u.test(name))
        return fail("Bi\u1EC7t danh c\u1EA7n t\u1EEB 2 \u0111\u1EBFn 28 k\xFD t\u1EF1.");
      if (favorite && !validClub(favorite))
        return fail("CLB ch\u01B0a c\xF3 trong album.");
      const key = name.toLocaleLowerCase("vi");
      const changed = await run(
        "UPDATE cam_members SET nickname=?1,nickname_key=?2,favorite=?3,visible=?4 WHERE player=?5 AND NOT EXISTS(SELECT 1 FROM cam_members WHERE nickname_key=?2 AND player<>?5)",
        name,
        key,
        favorite,
        b.visible === true ? 1 : 0,
        uid
      );
      if (!changed) return fail("Bi\u1EC7t danh n\xE0y \u0111\xE3 c\xF3 ng\u01B0\u1EDDi d\xF9ng.");
      return "\u0110\xE3 l\u01B0u h\u1ED3 s\u01A1.";
    }
    case "starter": {
      const club = idOf(b.club), ids = b.cards;
      if (!validClub(club) || !Array.isArray(ids) || ids.length !== 3 || new Set(ids).size !== 3 || !ids.every(
        (v) => typeof v === "string" && cardById.get(v)?.club === club && isStarter(cardById.get(v))
      ))
        return fail("Ch\u1ECDn ba th\u1EBB Base EPL 2023/24 kh\xE1c nhau c\u1EE7a c\xF9ng CLB.");
      const flag = "starter";
      const batch = await db.batch([
        q(
          "INSERT OR IGNORE INTO cam_entries(player,entry,day,stamp,delta,xp) VALUES(?,?,?,?,0,0)",
          uid,
          flag,
          day,
          now
        ),
        ...[...ids, "shirt-basic"].map(
          (id) => itemGrant(
            db,
            uid,
            id,
            "B\u1ED9 kh\u1EDFi \u0111\u1EA7u",
            now,
            "EXISTS(SELECT 1 FROM cam_members WHERE player=? AND starter=0)",
            [uid]
          )
        ),
        q(
          "UPDATE cam_members SET starter=1,favorite=CASE WHEN favorite='' THEN ? ELSE favorite END WHERE player=? AND starter=0",
          club,
          uid
        )
      ]);
      if (!batch.at(-1).meta.changes) return fail("B\u1EA1n \u0111\xE3 nh\u1EADn b\u1ED9 kh\u1EDFi \u0111\u1EA7u.");
      return "\u0110\xE3 th\xEAm ba th\u1EBB v\xE0 \xE1o kh\xE1n \u0111\xE0i v\xE0o b\u1ED9 s\u01B0u t\u1EADp.";
    }
    case "checkin": {
      const bonus = milestones.map((v, i) => "WHEN " + v + " THEN " + (i + 1) * 500).join(" ");
      const r = await db.batch([
        q(
          `WITH progress(n) AS (SELECT COUNT(*)+1 FROM (${progressSql})) INSERT OR IGNORE INTO cam_attendance(player,day,ordinal,base,bonus)
          SELECT ?1,?4,n,?5,CASE n ${bonus} ELSE 0 END FROM progress WHERE NOT EXISTS(SELECT 1 FROM daily_claims WHERE player=?1 AND day=?4)`,
          uid,
          month + "-01",
          month + "-32",
          day,
          baseReward(day)
        ),
        q(
          "INSERT OR IGNORE INTO cam_entries SELECT player,?1,day,?2,100*(base+bonus),0 FROM cam_attendance WHERE player=?3 AND day=?4",
          "checkin/" + day,
          now,
          uid,
          day
        )
      ]);
      if (!r[0].meta.changes) return fail("B\u1EA1n \u0111\xE3 \u0111i\u1EC3m danh h\xF4m nay.");
      return "\u0110\xE3 \u0111i\u1EC3m danh v\xE0 c\u1ED9ng b\xE1nh bao.";
    }
    case "pick": {
      if ([
        "amount",
        "rate",
        "stake",
        "bet",
        "price",
        "tickets",
        "wager",
        "buns"
      ].some((k) => k in b))
        return fail("L\u1EF1a ch\u1ECDn kh\xF4ng h\u1EE3p l\u1EC7.");
      const choice = idOf(b.choice), fixture = idOf(b.fixture);
      if (!["home", "draw", "away"].includes(choice))
        return fail("Ch\u1ECDn m\u1ED9t k\u1EBFt qu\u1EA3 h\u1EE3p l\u1EC7.");
      const r = await db.batch([
        q(
          `INSERT OR IGNORE INTO cam_picks(player,fixture,choice,day,stamp,pack_series) SELECT ?1,id,?3,?2,?4,${packCase} FROM cam_matches WHERE id=?5
          AND status='scheduled' AND kickoff>?4 AND kickoff>unixepoch('subsec')*1000 AND kickoff<=?6 AND (league<>'nba' OR ?3<>'draw')`,
          uid,
          day,
          choice,
          now,
          fixture,
          now + next48h
        ),
        q(
          "INSERT OR IGNORE INTO cam_activity SELECT ?1,?2,'match',?3,?4 WHERE EXISTS(SELECT 1 FROM cam_picks WHERE player=?1 AND day=?2 AND fixture=?3)",
          uid,
          day,
          fixture,
          now
        )
      ]);
      if (!r[0].meta.changes)
        return fail("Ch\u1EC9 \u0111\u01B0\u1EE3c ch\u1ECDn m\u1ED9t l\u1EA7n cho m\u1ED7i tr\u1EADn tr\u01B0\u1EDBc gi\u1EDD b\u1EAFt \u0111\u1EA7u.");
      return "\u0110\xE3 l\u01B0u l\u1EF1a ch\u1ECDn c\u1EE7a b\u1EA1n.";
    }
    case "discover": {
      const c = cardById.get(idOf(b.item));
      if (!c) return fail("Th\u1EBB ch\u01B0a c\xF3 trong album.");
      await activity("discover", c.club).run();
      return "\u0110\xE3 ghi nh\u1EADn l\u01B0\u1EE3t kh\xE1m ph\xE1.";
    }
    case "quiz": {
      const id = idOf(b.question), z = questions.find((x) => x.id === id);
      if (!z) return fail("C\xE2u h\u1ECFi kh\xF4ng t\u1ED3n t\u1EA1i.");
      if (!Number.isInteger(b.answer) || answers[id] !== b.answer)
        return fail(
          "Ch\u01B0a ch\xEDnh x\xE1c. B\u1EA1n c\xF3 th\u1EC3 \u0111\u1ECDc th\xF4ng tin th\u1EBB r\u1ED3i th\u1EED l\u1EA1i."
        );
      const stages = questions.filter((x) => x.club === z.club), index = stages.findIndex((x) => x.id === id), prev = stages[index - 1];
      if (prev && !await q(
        "SELECT 1 FROM cam_quizzes WHERE player=? AND question=?",
        uid,
        prev.id
      ).first())
        return fail("Ho\xE0n th\xE0nh ch\u1EB7ng tr\u01B0\u1EDBc \u0111\u1EC3 m\u1EDF ch\u1EB7ng n\xE0y.");
      await db.batch([
        q(
          "INSERT OR IGNORE INTO cam_quizzes VALUES(?,?,?,?)",
          uid,
          id,
          z.club,
          now
        ),
        activity("quiz", id),
        q(
          "INSERT OR IGNORE INTO cam_activity SELECT ?1,?2,'journey',?3,?4 WHERE (SELECT stamp FROM cam_quizzes WHERE player=?1 AND question=?3)=?4",
          uid,
          day,
          id,
          now
        )
      ]);
      return "Ch\xEDnh x\xE1c! \u0110\xE3 ghi nh\u1EADn ch\u1EB7ng ki\u1EBFn th\u1EE9c.";
    }
    case "collect": {
      const c = cardById.get(idOf(b.item));
      if (!c) return fail("Th\u1EBB ch\u01B0a c\xF3 trong album.");
      const required = requiredBase(c);
      const cost = unlockDays(c);
      const gate = required.length ? " AND (SELECT COUNT(*) FROM cam_items WHERE player=?1 AND item IN (" + required.map((_, i) => "?" + (6 + i)).join(",") + "))=" + required.length : "";
      const added = await run(
        `INSERT OR IGNORE INTO cam_items(player,item,kind,club,source,stamp,collection_days)
        SELECT ?1,?2,'card',?3,'\u0110i\u1EC3m danh t\xEDch l\u0169y',?4,?5 WHERE (${availableDays})>=?5${gate}`,
        uid,
        c.id,
        c.club,
        now,
        cost,
        ...required
      );
      if (!added) return fail("Th\u1EBB \u0111\xE3 c\xF3 ho\u1EB7c b\u1EA1n ch\u01B0a \u0111\u1EE7 \u0111i\u1EC1u ki\u1EC7n m\u1EDF th\u1EBB.");
      return "\u0110\xE3 th\xEAm " + c.name + " \xB7 " + cardLabel(c) + " v\xE0o album.";
    }
    case "task": {
      const s = await getAccount(db, uid, now), weekly = b.period === "week", id = idOf(b.id), task = (weekly ? s.weekly : s.tasks).find((t) => t.id === id);
      if (!task?.done) return fail("B\u1EA1n ch\u01B0a ho\xE0n th\xE0nh nhi\u1EC7m v\u1EE5 n\xE0y.");
      const key = (weekly ? "week/" + week : "task/" + day) + "/" + id;
      if (!await run(
        "INSERT OR IGNORE INTO cam_entries VALUES(?,?,?,?,?,?)",
        uid,
        key,
        day,
        now,
        task.buns * 100,
        task.xp
      ))
        return fail("B\u1EA1n \u0111\xE3 nh\u1EADn th\u01B0\u1EDFng nhi\u1EC7m v\u1EE5 n\xE0y.");
      return "\u0110\xE3 nh\u1EADn " + task.buns + " b\xE1nh bao v\xE0 " + task.xp + " EXP.";
    }
    case "saveStudio":
    case "openChest":
      return studioAction(db, uid, b, now, fail);
    case "bidDecor":
      return bidShopCard(db, uid, b.starts, b.item, b.price, now, fail, true);
    case "bidCard":
      return bidShopCard(db, uid, b.starts, b.item, b.price, now, fail);
    case "buyChest":
      return fail("R\u01B0\u01A1ng ch\u1EC9 \u0111\u01B0\u1EE3c t\u1EB7ng mi\u1EC5n ph\xED. Xem r\u01B0\u01A1ng trong T\xFAi \u0111\u1ED3.");
    case "buyCard":
      return fail("Qu\u1EA7y th\u1EBB \u0111\xE3 chuy\u1EC3n sang \u0111\u1EA5u gi\xE1. Vui l\xF2ng t\u1EA3i l\u1EA1i trang.");
    case "buy": {
      const gear = gearById.get(idOf(b.item));
      if (!gear || gear.price !== 0)
        return fail(
          "C\u1EEDa h\xE0ng ch\u1EC9 c\xF2n \u0111\u1EA5u gi\xE1. V\u1EADt ph\u1EA9m \u0111\xE3 c\xF3 v\u1EABn n\u1EB1m trong T\xFAi \u0111\u1ED3."
        );
      const result = await itemGrant(db, uid, gear.id, "Qu\xE0 c\u01A1 b\u1EA3n", now).run();
      if (!result.meta.changes) return fail("B\u1EA1n \u0111\xE3 s\u1EDF h\u1EEFu m\xF3n n\xE0y.");
      return "\u0110\xE3 th\xEAm " + gear.name + " v\xE0o t\xFAi \u0111\u1ED3.";
    }
    case "equip": {
      const item = idOf(b.item), g = gearById.get(item);
      if (!g) return fail("V\u1EADt ph\u1EA9m kh\xF4ng h\u1EE3p l\u1EC7.");
      const remove = b.remove === true;
      const writes = [
        q(
          remove ? "DELETE FROM cam_equipped WHERE player=? AND slot=? AND item=?" : "INSERT INTO cam_equipped SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?3) ON CONFLICT(player,slot) DO UPDATE SET item=excluded.item",
          uid,
          g.slot,
          item
        )
      ];
      const slot = legacySlots[g.slot];
      if (slot)
        writes.push(
          q(
            remove ? "UPDATE cam_studios SET layout=json_remove(layout,?2),revision=revision+1 WHERE player=?1 AND slot='active' AND json_extract(layout,?2)=?3" : "UPDATE cam_studios SET layout=json_set(layout,?2,?3),revision=revision+1 WHERE player=?1 AND slot='active' AND EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?3)",
            uid,
            "$." + slot,
            item
          )
        );
      const changes = await db.batch(writes);
      if (remove) return "\u0110\xE3 th\xE1o v\u1EADt ph\u1EA9m.";
      if (!changes[0].meta.changes)
        return fail("B\u1EA1n ch\u01B0a s\u1EDF h\u1EEFu v\u1EADt ph\u1EA9m n\xE0y.");
      return "\u0110\xE3 trang b\u1ECB " + g.name + ".";
    }
    case "redeem": {
      const pv = await giftPreview(db, uid, b.code, now), g = offers[pv.code];
      const nonce = crypto.randomUUID();
      const guard = "EXISTS(SELECT 1 FROM cam_redemptions WHERE player=? AND nonce=?)";
      const marker = "gift/" + pv.code;
      const r = await db.batch([
        q(
          `INSERT OR IGNORE INTO cam_redemptions(player,code,stamp,day,tickets,nonce)
           SELECT ?1,?2,?3,?4,0,?6 WHERE (SELECT COUNT(*) FROM cam_redemptions WHERE code=?2)<?5`,
          uid,
          pv.code,
          now,
          day,
          g.limit,
          nonce
        ),
        q(
          "INSERT OR IGNORE INTO cam_entries SELECT ?,?,?,?,?,0 WHERE " + guard,
          uid,
          marker,
          day,
          now,
          g.buns * 100,
          uid,
          nonce
        ),
        ...g.items.map(
          (id) => itemGrant(db, uid, id, "M\xE3 " + pv.code, now, guard, [uid, nonce])
        )
      ]);
      if (!r[0].meta.changes) return fail("M\xE3 \u0111\xE3 nh\u1EADn ho\u1EB7c \u0111\xE3 h\u1EBFt l\u01B0\u1EE3t.");
      return "\u0110\xE3 nh\u1EADn qu\xE0 t\u1EEB m\xE3 " + pv.code + ".";
    }
    case "pins": {
      const ids = b.cards;
      if (!Array.isArray(ids) || ids.length > 5 || ids.some((i) => !cardById.has(i)))
        return fail("Ch\u1ECDn t\u1ED1i \u0111a n\u0103m th\u1EBB \u0111\xE3 s\u1EDF h\u1EEFu.");
      const owned = new Set(
        (await q("SELECT item FROM cam_items WHERE player=?", uid).all()).results.map((r) => r.item)
      );
      if (ids.some((i) => !owned.has(i)))
        return fail("B\u1EA1n ch\u01B0a s\u1EDF h\u1EEFu th\u1EBB n\xE0y.");
      const unique = [...new Set(ids)];
      await db.batch([
        q(
          "UPDATE cam_members SET pins=? WHERE player=?",
          JSON.stringify(unique),
          uid
        ),
        q(
          "UPDATE cam_studios SET layout=json_patch(json_remove(layout,'$.card1','$.card2','$.card3','$.card4','$.card5'),?),revision=revision+1 WHERE slot='active' AND player=?",
          JSON.stringify(pinLook(unique)),
          uid
        )
      ]);
      return "\u0110\xE3 l\u01B0u th\u1EBB tr\u01B0ng b\xE0y.";
    }
    case "squad": {
      const ids = b.cards, slot = Number(b.slot), title = idOf(b.title).trim(), formation = idOf(b.formation), captain = idOf(b.captain), basketball = formation === five;
      if (!(basketball ? [4, 5, 6] : [1, 2, 3]).includes(slot) || !title || title.length > 40 || !basketball && !Object.hasOwn(formations, formation) || !Array.isArray(ids) || ids.length !== (basketball ? 5 : 16) || !ids.every((x) => typeof x === "string"))
        return fail("\u0110\u1ED9i h\xECnh ch\u01B0a h\u1EE3p l\u1EC7.");
      const owned = new Set(
        (await q(
          "SELECT item FROM cam_items WHERE player=? AND kind='card'",
          uid
        ).all()).results.map((r) => r.item)
      );
      const field = ids.filter(Boolean);
      if (field.some(
        (i) => !cardById.has(i) || cardById.get(i)?.collection === nbaSeries !== basketball
      ))
        return fail("H\xE3y ch\u1ECDn th\u1EBB \u0111\xFAng m\xF4n cho \u0111\u1ED9i h\xECnh.");
      if (field.some((i) => !owned.has(i)) || new Set(field.map((i) => cardById.get(i)?.name)).size !== field.length || captain && !ids.slice(0, basketball ? 5 : 11).includes(captain))
        return fail(
          "M\u1ED7i c\u1EA7u th\u1EE7 ch\u1EC9 v\xE0o s\xE2n m\u1ED9t l\u1EA7n. \u0110\u1ED9i tr\u01B0\u1EDFng ph\u1EA3i c\xF3 m\u1EB7t trong \u0111\u1ED9i h\xECnh ch\xEDnh."
        );
      await run(
        "INSERT INTO cam_squads VALUES(?,?,?,?,?,?,?) ON CONFLICT(player,slot) DO UPDATE SET title=excluded.title,formation=excluded.formation,cards=excluded.cards,captain=excluded.captain,updated=excluded.updated",
        uid,
        slot,
        title,
        formation,
        JSON.stringify(ids),
        captain,
        now
      );
      return "\u0110\xE3 l\u01B0u \u0111\u1ED9i h\xECnh.";
    }
    case "social": {
      const target = idOf(b.target), kind = idOf(b.kind);
      if (!["follow", "room", "squad"].includes(kind))
        return fail("L\u1EF1a ch\u1ECDn kh\xF4ng h\u1EE3p l\u1EC7.");
      const other = await q(
        "SELECT player FROM cam_members WHERE public_id=? AND visible=1 AND player<>?",
        target,
        uid
      ).first("player");
      if (!other) return fail("H\u1ED3 s\u01A1 n\xE0y kh\xF4ng kh\u1EA3 d\u1EE5ng.");
      if (b.on === true)
        await run(
          "INSERT OR IGNORE INTO cam_social VALUES(?,?,?,?)",
          uid,
          other,
          kind,
          now
        );
      else
        await run(
          "DELETE FROM cam_social WHERE player=? AND target=? AND kind=?",
          uid,
          other,
          kind
        );
      return "\u0110\xE3 c\u1EADp nh\u1EADt.";
    }
    default:
      return fail("Thao t\xE1c ch\u01B0a \u0111\u01B0\u1EE3c h\u1ED7 tr\u1EE3.");
  }
}

// nguon-goc/lib/community.ts
var named = "COALESCE(m.nickname,'C\u0110V '||upper(substr(m.public_id,1,5)))";
var sets = JSON.stringify(
  collectionList.flatMap(
    (book) => book.clubs.flatMap((club) => {
      const members = book.cards.filter((c) => c.club === club.id);
      return members.map((c) => [
        c.id,
        book.id + "/" + club.id,
        members.length
      ]);
    })
  )
);
async function rankings(db, metric, period, now) {
  const day = vietnamDay(now), year = Number(day.slice(0, 4)), season2 = (Number(day.slice(5, 7)) >= 7 ? year : year - 1) + "-07-01";
  const start = dayStart(
    {
      today: day,
      week: weekDay(day),
      month: day.slice(0, 7) + "-01",
      season: season2,
      all: "1970-01-01"
    }[period] ?? "1970-01-01"
  );
  const sources = {
    cards: "SELECT player,count(*) AS score FROM cam_items WHERE kind='card' AND stamp>=? GROUP BY player",
    albums: `SELECT player,count(*) AS score FROM (
        SELECT i.player,json_extract(s.value,'$[1]') AS album
        FROM json_each(?2) s JOIN cam_items i ON i.item=json_extract(s.value,'$[0]')
        WHERE i.kind='card'
        GROUP BY i.player,album HAVING COUNT(*)=MAX(json_extract(s.value,'$[2]')) AND MAX(i.stamp)>=?1
      ) GROUP BY player`,
    quiz: "SELECT player,count(*) AS score FROM cam_quizzes WHERE stamp>=? GROUP BY player",
    right: "SELECT player,sum(p.choice=f.outcome) AS score FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=? GROUP BY p.player",
    streak: `SELECT player,max(run) AS score FROM (
      SELECT player,grp,count(*) AS run FROM (
        SELECT p.player,p.choice=f.outcome AS ok,
        sum(p.choice<>f.outcome) OVER (PARTITION BY p.player ORDER BY f.kickoff DESC,f.id ROWS UNBOUNDED PRECEDING) AS grp
        FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=?
      ) WHERE ok=1 GROUP BY player,grp
    ) GROUP BY player`,
    accuracy: "SELECT player,round(100.0*sum(p.choice=f.outcome)/count(*),1) AS score FROM cam_picks p JOIN cam_matches f ON p.fixture=f.id WHERE f.status='final' AND f.outcome IS NOT NULL AND f.kickoff>=? GROUP BY p.player HAVING count(*)>=5",
    xp: "SELECT player,sum(xp) AS score FROM cam_entries WHERE stamp>=? GROUP BY player",
    room: "SELECT target AS player,count(*) AS score FROM cam_social WHERE kind='room' AND stamp>=? GROUP BY target",
    squad: "SELECT target AS player,count(*) AS score FROM cam_social WHERE kind='squad' AND stamp>=? GROUP BY target"
  };
  const key = Object.hasOwn(sources, metric) ? metric : "cards";
  return (await db.prepare(
    `WITH scores AS (${sources[key]}) SELECT m.public_id AS id,${named} AS name,m.visible,s.score,dense_rank() OVER(ORDER BY s.score DESC) AS rank
    FROM scores s JOIN cam_members m ON s.player=m.player WHERE s.score>0 ${["room", "squad"].includes(key) ? "AND m.visible=1" : ""} ORDER BY s.score DESC,name,id LIMIT 100`
  ).bind(...key === "albums" ? [start, sets] : [start]).all()).results;
}
async function people(db, uid, search) {
  return (await db.prepare(
    `SELECT m.public_id AS id,${named} AS name,m.favorite,(SELECT COUNT(*) FROM cam_items WHERE player=m.player AND kind='card') AS cards,
    EXISTS(SELECT 1 FROM cam_social WHERE player=?1 AND target=m.player AND kind='follow') AS following,
    EXISTS(SELECT 1 FROM cam_social WHERE target=?1 AND player=m.player AND kind='follow') AS followsMe
    FROM cam_members m WHERE m.visible=1 AND instr(lower(${named}),lower(?2))>0 ORDER BY following DESC,cards DESC,name LIMIT 60`
  ).bind(uid, search.slice(0, 40)).all()).results;
}
async function publicFan(db, uid, id) {
  const m = await db.prepare(
    `SELECT player,public_id AS id,${named} AS name,favorite,pins,(SELECT version FROM cam_avatars WHERE player=m.player) AS avatar FROM cam_members m WHERE visible=1 AND public_id=?`
  ).bind(id).first();
  if (!m) return null;
  const r = await db.batch([
    db.prepare("SELECT slot,item FROM cam_equipped WHERE player=?").bind(m.player),
    db.prepare(
      "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? ORDER BY slot LIMIT 1"
    ).bind(m.player),
    db.prepare(
      "SELECT kind,COUNT(*) AS n,MAX(CASE WHEN player=? THEN 1 ELSE 0 END) AS mine FROM cam_social WHERE target=? GROUP BY kind"
    ).bind(uid, m.player),
    db.prepare(
      "SELECT club,count(*) AS n FROM cam_items WHERE kind='card' AND player=? GROUP BY club"
    ).bind(m.player),
    db.prepare(
      "SELECT layout FROM cam_studios WHERE player=? AND slot='active'"
    ).bind(m.player)
  ]);
  const raw = r[1].results[0];
  return {
    id: m.id,
    avatar: m.avatar,
    name: m.name,
    favorite: m.favorite,
    room: r[4].results[0] ? JSON.parse(String(r[4].results[0].layout)) : null,
    pins: JSON.parse(m.pins),
    equipped: Object.fromEntries(
      r[0].results.map((x) => [String(x.slot), String(x.item)])
    ),
    squad: raw ? { ...raw, cards: JSON.parse(String(raw.cards)) } : null,
    reactions: r[2].results,
    albums: r[3].results
  };
}

// nguon-goc/app/api/cam/route.ts
var dynamic = "force-dynamic";
var dbSession = () => env.DB.withSession("first-primary");
var reply = (data, status = 200) => Response.json(data, {
  status,
  headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
});
async function GET(req) {
  const url = new URL(req.url), scope = url.searchParams.get("scope"), uid = req.headers.get("oai-authenticated-user-id"), db = dbSession(), now = Date.now();
  await ensureLaunch(db, now);
  if (scope === "cardShop" || scope === "decorShop")
    return reply(await shopWindow(db, uid, Date.now(), scope === "decorShop"));
  if (scope === "rank" || scope === "people" || scope === "fan")
    await settleAuctions(db, now);
  if (scope === "rank")
    return reply({
      rows: await rankings(
        db,
        url.searchParams.get("metric") ?? "",
        url.searchParams.get("period") ?? "all",
        now
      )
    });
  if (scope === "people")
    return reply({
      rows: await people(db, uid, url.searchParams.get("q") ?? "")
    });
  if (scope === "fan") {
    const fan = await publicFan(db, uid, url.searchParams.get("id") ?? "");
    return reply({ fan }, fan ? 200 : 404);
  }
  if (!uid) return reply({ account: null });
  await beginVisit(db, uid, now);
  return reply({ account: await getAccount(db, uid, now) });
}
async function POST(req) {
  const uid = req.headers.get("oai-authenticated-user-id");
  if (!uid) return reply({ message: "\u0110\u0103ng nh\u1EADp \u0111\u1EC3 l\u01B0u ho\u1EA1t \u0111\u1ED9ng." }, 401);
  const origin = req.headers.get("origin");
  if (origin && origin !== new URL(req.url).origin) return reply({}, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return reply({}, 415);
  if (Number(req.headers.get("content-length")) > 21e4)
    return reply({ message: "\u1EA2nh qu\xE1 l\u1EDBn. H\xE3y ch\u1ECDn \u1EA3nh nh\u1ECF h\u01A1n." }, 413);
  const b = await req.json().catch(() => null);
  if (!b || Array.isArray(b) || typeof b.action !== "string")
    return reply({}, 400);
  const db = dbSession(), now = Date.now();
  try {
    await beginVisit(db, uid, now);
    if (b.action === "preview")
      return reply({ gift: await giftPreview(db, uid, b.code, now) });
    const message = await mutate(
      db,
      uid,
      b,
      ["bidCard", "bidDecor"].includes(b.action) ? Date.now() : now
    );
    return reply({ message, account: await getAccount(db, uid, Date.now()) });
  } catch (e) {
    if (e instanceof Notice) return reply({ message: e.message }, 409);
    throw e;
  }
}

// nguon-goc/app/api/stand/route.ts
var route_exports2 = {};
__export(route_exports2, {
  GET: () => GET2,
  POST: () => POST2,
  dynamic: () => dynamic2
});

// nguon-goc/lib/stand.ts
var badges = {
  rookie: ["\u{1F331}", "T\xE2n binh", "C\xF3 s\u1EB5n khi tham gia"],
  collector: ["\u{1F3B4}", "Nh\xE0 s\u01B0u t\u1EA7m", "S\u1EDF h\u1EEFu 30 th\u1EBB kh\xE1c nhau"],
  elite: ["\u{1F48E}", "\u0110\u1EA1i gia th\u1EBB", "S\u1EDF h\u1EEFu 100 th\u1EBB kh\xE1c nhau"],
  king: ["\u{1F451}", "\xD4ng vua s\u01B0u t\u1EA7m", "S\u1EDF h\u1EEFu 300 th\u1EBB kh\xE1c nhau"],
  basketball: ["\u{1F3C0}", "NBA Fan", "S\u1EDF h\u1EEFu 20 th\u1EBB NBA kh\xE1c nhau"],
  champions: ["\u{1F3C6}", "Champions", "S\u01B0u t\u1EA7m tr\u1ECDn m\u1ED9t m\xF9a th\u1EBB"],
  loyal: ["\u{1F525}", "Fan c\u1EE9ng", "\u0110i\u1EC3m danh \u0111\u1EE7 30 ng\xE0y"],
  founder: ["\u2B50", "Nh\xE0 s\xE1ng l\u1EADp", "Ch\u1EE7 s\u1EDF h\u1EEFu C\u1EA3m."]
};
var badgeKeys = Object.keys(badges);
var emojis = ["\u2764\uFE0F", "\u{1F602}", "\u{1F525}", "\u{1F62D}", "\u{1F410}"];
var reportReasons = [
  "Spam ho\u1EB7c qu\u1EA3ng c\xE1o",
  "Qu\u1EA5y r\u1ED1i, x\xFAc ph\u1EA1m",
  "L\u1ED9 th\xF4ng tin c\xE1 nh\xE2n",
  "N\u1ED9i dung kh\xF4ng ph\xF9 h\u1EE3p"
];
var clipChat = (v, len = 72) => Array.from(v).length > len ? Array.from(v).slice(0, len).join("") + "\u2026" : v;

// nguon-goc/lib/stand-server.ts
var ChatError = class extends Error {
  constructor(message, status = 400) {
    super(message);
    this.status = status;
  }
};
function reject(reason, status = 400) {
  throw new ChatError(reason, status);
}
var display = (m) => `COALESCE(${m}.nickname,'C\u0110V '||upper(substr(${m}.public_id,1,5)))`;
var allowed = (sender, viewer = "?1") => `NOT EXISTS(SELECT 1 FROM cam_chat_blocks b WHERE (b.player=${viewer} AND b.target=${sender}) OR (b.player=${sender} AND b.target=${viewer}))`;
var cardMap = new Map(cards.map((c) => [c.id, c]));
var isFounder = (id, owner) => !!owner && id === owner;
var actualTitle = (title, admin) => badgeKeys.find((k) => k === title && (k !== "founder" || admin)) ?? (admin ? "founder" : "rookie");
async function chatViewer(db, uid, owner, now) {
  const m = uid && await db.prepare(
    "SELECT m.public_id AS id,p.muted_until AS until FROM cam_members m LEFT JOIN cam_chat_profiles p ON p.player=m.player WHERE m.player=?"
  ).bind(uid).first();
  return {
    uid: m ? uid : null,
    admin: !!m && isFounder(m.id, owner),
    muted: !!m && m.until > now
  };
}
function member(v) {
  if (!v.uid) reject("\u0110\u0103ng nh\u1EADp \u0111\u1EC3 tham gia Kh\xE1n \u0111\xE0i.", 401);
  return { ...v, uid: v.uid };
}
async function readStand(db, viewer, owner, requested, after) {
  const size = Math.min(200, Math.max(0, Math.trunc(requested) || 0));
  const seen = Number.isSafeInteger(after) && after >= 0 ? after : -1;
  const summary = db.prepare(
    `SELECT
 (SELECT coalesce(MAX(id),0) FROM cam_chat_messages c WHERE removed=0 AND ${allowed("c.player")}) AS latest,
 (SELECT count(*) FROM (SELECT id FROM cam_chat_messages c WHERE ?2>=0 AND c.id>?2 AND removed=0 AND c.player IS NOT ?1 AND ${allowed("c.player")} LIMIT 100)) AS unread`
  ).bind(viewer.uid, seen);
  const query = db.prepare(
    `WITH recent AS (
 SELECT id FROM cam_chat_messages c WHERE removed=0 AND ${allowed("c.player")} ORDER BY id DESC LIMIT ?2
 ), chosen AS (SELECT id FROM recent UNION SELECT id FROM cam_chat_messages c WHERE pinned=1 AND removed=0 AND ${allowed("c.player")})
 SELECT c.id,c.sent,c.body,c.card,c.squad,c.pinned,m.public_id AS author,${display("m")} AS name,m.visible,
 CASE WHEN m.visible=1 OR p.show_photo=1 OR c.player=?1 THEN av.version END AS avatar,
 f.item AS frame,p.title,
 (SELECT coalesce(sum(xp),0) FROM cam_entries e WHERE e.player=c.player) AS xp,
 c.reply,CASE WHEN parent.id IS NOT NULL THEN ${display("pm")} END AS parentName,
 coalesce(nullif(parent.body,''),CASE WHEN parent.card IS NOT NULL THEN 'Th\u1EBB c\u1EA7u th\u1EE7' ELSE '\u0110\u1ED9i h\xECnh' END) AS snippet,
 (SELECT json_group_array(json_object('emoji',emoji,'total',total,'mine',mine)) FROM
 (SELECT r.emoji,count(*) AS total,max(r.player IS ?1) AS mine FROM cam_chat_reactions r WHERE r.message=c.id AND ${allowed("r.player")} GROUP BY r.emoji)) AS reactions
 FROM chosen JOIN cam_chat_messages c ON c.id=chosen.id JOIN cam_members m ON m.player=c.player
 LEFT JOIN cam_chat_profiles p ON p.player=c.player
 LEFT JOIN cam_avatars av ON av.player=c.player
 LEFT JOIN cam_equipped f ON f.player=c.player AND f.slot='frame'
 LEFT JOIN cam_chat_messages parent ON parent.id=c.reply AND parent.removed=0 AND ${allowed("parent.player")}
 LEFT JOIN cam_members pm ON pm.player=parent.player ORDER BY c.id DESC`
  ).bind(viewer.uid, size + 1);
  const [info, rows] = await db.batch([summary, ...size ? [query] : []]);
  const counts2 = info.results[0];
  const list = (rows?.results ?? []).map(
    (r) => {
      const admin = isFounder(r.author, owner);
      return {
        id: r.id,
        sent: r.sent,
        body: r.body,
        card: r.card,
        squad: r.squad ? JSON.parse(r.squad) : null,
        pinned: !!r.pinned,
        author: {
          id: r.author,
          name: r.name,
          visible: !!r.visible,
          avatar: r.avatar,
          equipped: { frame: r.frame ?? "" },
          title: actualTitle(r.title, admin),
          level: fanTitle(r.xp).level,
          admin
        },
        parent: r.reply ? {
          id: r.reply,
          name: r.parentName ?? "",
          body: r.parentName ? clipChat(r.snippet ?? "") : "Tin nh\u1EAFn kh\xF4ng c\xF2n hi\u1EC3n th\u1ECB"
        } : null,
        reactions: JSON.parse(r.reactions).map((x) => ({ ...x, mine: !!x.mine }))
      };
    }
  );
  return {
    ...counts2,
    admin: viewer.admin,
    muted: viewer.muted,
    pinned: list.find((r) => r.pinned) ?? null,
    older: list.length > size,
    messages: list.slice(0, size).reverse()
  };
}
async function standPreferences(db, user) {
  const q = (sql) => db.prepare(sql).bind(user.uid);
  const [settings, items, attendance, blocks] = await db.batch([
    q("SELECT title,show_photo AS photo FROM cam_chat_profiles WHERE player=?"),
    q("SELECT item FROM cam_items WHERE player=? AND kind='card'"),
    q(
      "SELECT count(*) AS days FROM (SELECT day FROM cam_attendance WHERE player=?1 UNION SELECT day FROM daily_claims WHERE player=?1)"
    ),
    q(
      `SELECT m.public_id AS id,${display("m")} AS name FROM cam_chat_blocks b JOIN cam_members m ON b.target=m.player WHERE b.player=? ORDER BY name`
    )
  ]);
  const ids = new Set(items.results.map((x) => String(x.item)));
  const unlocked = ["rookie"];
  if (ids.size >= 30) unlocked.push("collector");
  if (ids.size >= 100) unlocked.push("elite");
  if (ids.size >= 300) unlocked.push("king");
  if ([...ids].filter((id) => cardMap.get(id)?.hoops).length >= 20)
    unlocked.push("basketball");
  if (collectionList.some(
    (s) => s.cards.length && s.cards.every((c) => ids.has(c.id))
  ))
    unlocked.push("champions");
  if (Number(attendance.results[0].days) >= 30) unlocked.push("loyal");
  if (user.admin) unlocked.push("founder");
  const title = actualTitle(
    String(settings.results[0]?.title ?? ""),
    user.admin
  );
  return {
    title: unlocked.includes(title) ? title : "rookie",
    unlocked,
    photo: !!settings.results[0]?.photo,
    blocked: blocks.results,
    admin: user.admin
  };
}
async function moderation(db, user, now) {
  if (!user.admin) reject("Ch\u1EC9 qu\u1EA3n tr\u1ECB vi\xEAn m\u1EDBi \u0111\u01B0\u1EE3c xem b\xE1o c\xE1o.", 403);
  const [queue, muted] = await db.batch([
    db.prepare(`SELECT r.message AS id,${display("m")} AS name,m.public_id AS author,r.reason,r.stamp,
 coalesce(nullif(c.body,''),CASE WHEN c.card IS NOT NULL THEN 'Th\u1EBB c\u1EA7u th\u1EE7' ELSE '\u0110\u1ED9i h\xECnh' END) AS text
 FROM cam_chat_reports r JOIN cam_chat_messages c ON c.id=r.message JOIN cam_members m ON m.player=c.player WHERE r.resolved=0 AND c.removed=0 ORDER BY r.stamp DESC LIMIT 100`),
    db.prepare(
      `SELECT m.public_id AS id,${display("m")} AS name,p.muted_until AS until FROM cam_chat_profiles p JOIN cam_members m USING(player) WHERE p.muted_until>? ORDER BY name`
    ).bind(now)
  ]);
  return {
    reports: queue.results,
    muted: muted.results
  };
}
var clean = (value) => typeof value === "string" ? value.normalize("NFC").replace(
  /[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g,
  ""
).trim() : "";
function checkText(body) {
  if (Array.from(body).length > 250) reject("M\u1ED7i tin nh\u1EAFn t\u1ED1i \u0111a 250 k\xFD t\u1EF1.");
  const text = body.normalize("NFKC").replace(/[\u200c-\u200f]/g, "");
  if (/(?:https?:\/\/|www\.|(?:t|zalo)\.me\/|discord\.gg\/|[\w.+-]+@[\w.-]+\.\w{2,}|(?:\+?84|0)(?:[ .-]?\d){9,10}(?!\d))/iu.test(
    text
  ))
    reject("\u0110\u1EEBng \u0111\u0103ng li\xEAn k\u1EBFt, s\u1ED1 \u0111i\u1EC7n tho\u1EA1i ho\u1EB7c email trong Kh\xE1n \u0111\xE0i.");
  if (/(\S)\1{12,}/iu.test(text) || text.split("\n").length > 6)
    reject("H\xE3y r\xFAt g\u1ECDn n\u1ED9i dung b\u1ECB l\u1EB7p ho\u1EB7c qu\xE1 nhi\u1EC1u d\xF2ng.");
}
async function send(db, user, b, now) {
  if (user.muted) reject("T\xE0i kho\u1EA3n \u0111ang b\u1ECB h\u1EA1n ch\u1EBF g\u1EEDi tin.", 403);
  const uid = user.uid, body = clean(b.body), card = clean(b.card), receipt = clean(b.receipt);
  if (!/^[a-zA-Z0-9_-]{12,64}$/.test(receipt))
    reject("Kh\xF4ng nh\u1EADn \u0111\u01B0\u1EE3c m\xE3 tin nh\u1EAFn.");
  if (!body && !card && !b.slot)
    reject("H\xE3y vi\u1EBFt tin nh\u1EAFn ho\u1EB7c ch\u1ECDn th\u1EBB hay \u0111\u1ED9i h\xECnh.");
  checkText(body);
  if (b.slot && card) reject("M\u1ED7i l\u1EA7n ch\u1EC9 chia s\u1EBB m\u1ED9t th\u1EBB ho\u1EB7c m\u1ED9t \u0111\u1ED9i h\xECnh.");
  if (card && !cardMap.has(card)) reject("Kh\xF4ng t\xECm th\u1EA5y th\u1EBB n\xE0y.");
  let squad = null;
  if (b.slot != null) {
    if (!Number.isSafeInteger(b.slot)) reject("\u0110\u1ED9i h\xECnh kh\xF4ng h\u1EE3p l\u1EC7.");
    const row = await db.prepare(
      "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? AND slot=?"
    ).bind(uid, b.slot).first();
    if (!row) reject("H\xE3y l\u01B0u \u0111\u1ED9i h\xECnh tr\u01B0\u1EDBc khi chia s\u1EBB.");
    const ids = JSON.parse(row.cards);
    if (!ids.some(Boolean)) reject("\u0110\u1ED9i h\xECnh ch\u01B0a c\xF3 c\u1EA7u th\u1EE7.");
    checkText(row.title);
    squad = JSON.stringify({ ...row, cards: ids });
  }
  const reply4 = b.reply ?? null;
  if (reply4 !== null && !Number.isSafeInteger(reply4))
    reject("Tin tr\u1EA3 l\u1EDDi kh\xF4ng h\u1EE3p l\u1EC7.");
  const write = await db.prepare(
    `INSERT INTO cam_chat_messages(player,sent,receipt,body,reply,card,squad)
 SELECT ?1,?2,?3,?4,?5,?6,?7
 WHERE NOT EXISTS(SELECT 1 FROM cam_chat_profiles WHERE player=?1 AND muted_until>?2)
 AND NOT EXISTS(SELECT 1 FROM cam_chat_messages c WHERE c.player=?1 AND c.sent>?2-30000 AND
 (c.sent>?2-3000 OR (lower(trim(c.body))=lower(trim(?4)) AND c.card IS ?6 AND c.squad IS ?7)))
 AND (?6 IS NULL OR EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND kind='card' AND item=?6))
 AND (?5 IS NULL OR EXISTS(SELECT 1 FROM cam_chat_messages a WHERE a.id=?5 AND a.removed=0 AND ${allowed("a.player")}))
 ON CONFLICT(player,receipt) DO NOTHING`
  ).bind(uid, now, receipt, body, reply4, card || null, squad).run();
  if (!write.meta.changes) {
    const check = await db.prepare(
      `SELECT
  EXISTS(SELECT 1 FROM cam_chat_messages WHERE player=?1 AND receipt=?2) AS sent,
  EXISTS(SELECT 1 FROM cam_chat_messages WHERE player=?1 AND sent>?3-3000) AS fast,
  EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?4 AND kind='card') AS owns,
  EXISTS(SELECT 1 FROM cam_chat_messages a WHERE a.id=?5 AND a.removed=0 AND ${allowed("a.player")}) AS parent`
    ).bind(uid, receipt, now, card, reply4).first();
    if (check?.sent) return;
    if (check?.fast) reject("M\u1ED7i tin nh\u1EAFn c\u1EA7n c\xE1ch nhau 3 gi\xE2y.", 429);
    if (card && !check?.owns) reject("Ch\u1EC9 c\xF3 th\u1EC3 chia s\u1EBB th\u1EBB b\u1EA1n s\u1EDF h\u1EEFu.");
    if (reply4 && !check?.parent)
      reject("Tin nh\u1EAFn \u0111\u01B0\u1EE3c tr\u1EA3 l\u1EDDi kh\xF4ng c\xF2n hi\u1EC3n th\u1ECB.");
    reject("H\xE3y ch\u1EDD 30 gi\xE2y tr\u01B0\u1EDBc khi g\u1EEDi l\u1EA1i n\u1ED9i dung gi\u1ED1ng nhau.", 429);
  }
}
async function updateStand(db, user, owner, b, now) {
  const uid = user.uid;
  const q = (sql, ...args) => db.prepare(sql).bind(...args);
  if (b.action === "send") return send(db, user, b, now);
  if (b.action === "profile") {
    const prefs = await standPreferences(db, user);
    const title = prefs.unlocked.find((k) => k === b.title);
    if (!title) reject("B\u1EA1n ch\u01B0a m\u1EDF kh\xF3a danh hi\u1EC7u n\xE0y.", 403);
    await q(
      `INSERT INTO cam_chat_profiles(player,title,show_photo) VALUES(?,?,?)
      ON CONFLICT(player) DO UPDATE SET title=excluded.title,show_photo=excluded.show_photo`,
      uid,
      title,
      b.photo === true ? 1 : 0
    ).run();
    return;
  }
  if (["mute", "unmute", "pin", "unpin", "resolve"].includes(String(b.action)) && !user.admin)
    reject("Ch\u1EC9 qu\u1EA3n tr\u1ECB vi\xEAn m\u1EDBi th\u1EF1c hi\u1EC7n \u0111\u01B0\u1EE3c thao t\xE1c n\xE0y.", 403);
  if (["block", "unblock", "mute", "unmute"].includes(String(b.action))) {
    const id2 = clean(b.target), other = await q(
      "SELECT player FROM cam_members WHERE public_id=?",
      id2
    ).first();
    if (!other || other.player === uid) reject("T\xE0i kho\u1EA3n kh\xF4ng h\u1EE3p l\u1EC7.");
    if (b.action === "block")
      await q(
        "INSERT OR IGNORE INTO cam_chat_blocks(player,target) VALUES(?,?)",
        uid,
        other.player
      ).run();
    else if (b.action === "unblock")
      await q(
        "DELETE FROM cam_chat_blocks WHERE player=? AND target=?",
        uid,
        other.player
      ).run();
    else {
      if (!user.admin || isFounder(id2, owner))
        reject("Kh\xF4ng th\u1EC3 h\u1EA1n ch\u1EBF t\xE0i kho\u1EA3n n\xE0y.", 403);
      const until = b.action === "unmute" ? 0 : b.period === "day" ? now + 864e5 : 864e13;
      await q(
        "INSERT INTO cam_chat_profiles(player,muted_until) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET muted_until=excluded.muted_until",
        other.player,
        until
      ).run();
    }
    return;
  }
  if (!Number.isSafeInteger(b.id)) reject("Tin nh\u1EAFn kh\xF4ng h\u1EE3p l\u1EC7.");
  const id = Number(b.id);
  const post = await q(
    `SELECT c.player FROM cam_chat_messages c WHERE id=?2 AND c.removed=0 AND (${allowed("c.player")} OR ?3=1)`,
    uid,
    id,
    user.admin ? 1 : 0
  ).first();
  if (!post) reject("Tin nh\u1EAFn kh\xF4ng c\xF2n hi\u1EC3n th\u1ECB.", 404);
  const resolve = q(
    "UPDATE cam_chat_reports SET resolved=? WHERE message=? AND resolved=0",
    now,
    id
  );
  switch (b.action) {
    case "delete":
      if (post.player !== uid && !user.admin)
        reject("B\u1EA1n kh\xF4ng c\xF3 quy\u1EC1n x\xF3a tin nh\u1EAFn n\xE0y.", 403);
      await db.batch([
        q(
          "UPDATE cam_chat_messages SET removed=?,pinned=0 WHERE id=?",
          now,
          id
        ),
        resolve,
        q("DELETE FROM cam_chat_reactions WHERE message=?", id)
      ]);
      return;
    case "react": {
      if (user.muted) reject("T\xE0i kho\u1EA3n \u0111ang b\u1ECB h\u1EA1n ch\u1EBF t\u01B0\u01A1ng t\xE1c.", 403);
      if (b.emoji === "") {
        await q(
          "DELETE FROM cam_chat_reactions WHERE message=? AND player=?",
          id,
          uid
        ).run();
        return;
      }
      const emoji = emojis.find((x) => x === b.emoji);
      if (!emoji) reject("C\u1EA3m x\xFAc kh\xF4ng h\u1EE3p l\u1EC7.");
      await q(
        `INSERT INTO cam_chat_reactions(message,player,emoji)
     SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM cam_chat_messages WHERE id=?1 AND removed=0)
     ON CONFLICT(message,player) DO UPDATE SET emoji=excluded.emoji`,
        id,
        uid,
        emoji
      ).run();
      return;
    }
    case "report": {
      const reason = reportReasons.find((r) => r === b.reason);
      if (post.player === uid || !reason) reject("H\xE3y ch\u1ECDn l\xFD do b\xE1o c\xE1o.");
      await q(
        "INSERT OR IGNORE INTO cam_chat_reports(message,player,reason,stamp) VALUES(?,?,?,?)",
        id,
        uid,
        reason,
        now
      ).run();
      return;
    }
    case "resolve":
      await resolve.run();
      return;
    case "pin":
      await db.batch([
        q(
          "UPDATE cam_chat_messages SET pinned=0 WHERE pinned=1 AND EXISTS(SELECT 1 FROM cam_chat_messages WHERE id=? AND removed=0)",
          id
        ),
        q("UPDATE cam_chat_messages SET pinned=1 WHERE id=? AND removed=0", id)
      ]);
      return;
    case "unpin":
      await q("UPDATE cam_chat_messages SET pinned=0 WHERE id=?", id).run();
      return;
    default:
      reject("Thao t\xE1c kh\xF4ng h\u1EE3p l\u1EC7.");
  }
}

// nguon-goc/app/api/stand/route.ts
var dynamic2 = "force-dynamic";
var reply2 = (body, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
});
async function handle(req, write) {
  try {
    const { DB, CAM_FOUNDER_ID: owner = "" } = env;
    const url = new URL(req.url), db = DB.withSession("first-primary");
    if (write && (req.headers.get("origin") && req.headers.get("origin") !== url.origin || req.headers.get("sec-fetch-site") === "cross-site"))
      return reply2({ message: "Kh\xF4ng th\u1EC3 th\u1EF1c hi\u1EC7n t\u1EEB trang ngo\xE0i." }, 403);
    const viewer = await chatViewer(
      db,
      req.headers.get("oai-authenticated-user-id"),
      owner,
      Date.now()
    );
    if (write) {
      const actor = member(viewer);
      if (!req.headers.get("content-type")?.startsWith("application/json"))
        return reply2({}, 415);
      if (Number(req.headers.get("content-length")) > 6e3)
        return reply2({ message: "N\u1ED9i dung qu\xE1 d\xE0i." }, 413);
      const raw = await req.text();
      if (raw.length > 6e3)
        return reply2({ message: "N\u1ED9i dung qu\xE1 d\xE0i." }, 413);
      let body;
      try {
        body = JSON.parse(raw);
      } catch {
      }
      if (!body || typeof body.action !== "string")
        return reply2({ message: "N\u1ED9i dung kh\xF4ng h\u1EE3p l\u1EC7." }, 400);
      await updateStand(db, actor, owner, body, Date.now());
      return reply2({ ok: true });
    }
    switch (url.searchParams.get("mode")) {
      case "profile":
        return reply2(await standPreferences(db, member(viewer)));
      case "moderate":
        return reply2(await moderation(db, member(viewer), Date.now()));
      default:
        return reply2(
          await readStand(
            db,
            viewer,
            owner,
            Number(url.searchParams.get("size") ?? 3),
            Number(url.searchParams.get("after") ?? -1)
          )
        );
    }
  } catch (e) {
    if (e instanceof ChatError) return reply2({ message: e.message }, e.status);
    throw e;
  }
}
var GET2 = (req) => handle(req, false);
var POST2 = (req) => handle(req, true);

// nguon-goc/app/api/avatar/route.ts
var route_exports3 = {};
__export(route_exports3, {
  GET: () => GET3,
  dynamic: () => dynamic3
});
var dynamic3 = "force-dynamic";
async function GET3(req) {
  const q = new URL(req.url).searchParams, viewer = req.headers.get("oai-authenticated-user-id");
  const db = env.DB.withSession(
    "first-primary"
  );
  const row = await loadPhoto(db, viewer, q.get("id") ?? "", q.get("v") ?? "");
  const headers = {
    "Cache-Control": "private, no-store",
    Vary: "Cookie",
    "X-Content-Type-Options": "nosniff",
    "Cross-Origin-Resource-Policy": "same-origin",
    "Content-Security-Policy": "default-src 'none'; sandbox"
  };
  if (!row) return new Response(null, { status: 404, headers });
  return new Response(
    Array.isArray(row.photo) ? new Uint8Array(row.photo) : row.photo,
    { headers: { ...headers, "Content-Type": "image/jpeg" } }
  );
}

// nguon-goc/app/api/football/route.ts
var route_exports4 = {};
__export(route_exports4, {
  GET: () => GET4,
  POST: () => POST3,
  dynamic: () => dynamic4
});

// nguon-goc/lib/nba-feed.ts
var DAY = 24 * 36e5;
var states = {
  pre_game: "scheduled",
  in_progress: "live",
  final: "final",
  postponed: "postponed",
  cancelled: "cancelled",
  canceled: "cancelled"
};
function readGame(game) {
  const { home_team: home, away_team: away } = game;
  const kickoff = Date.parse(game.game_date);
  const status = states[game.event_status];
  if (!status || !Number.isSafeInteger(game.id) || !Number.isFinite(kickoff) || !home?.id || !away?.id || !home.full_name || !away.full_name || home.id === away.id) return null;
  const scores = game.box_score?.score;
  const homeScore = status === "final" ? scores?.home?.score : null;
  const awayScore = status === "final" ? scores?.away?.score : null;
  if (status === "final" && (!Number.isInteger(homeScore) || !Number.isInteger(awayScore) || homeScore === awayScore)) return null;
  const outcome = homeScore == null || awayScore == null ? null : homeScore > awayScore ? "home" : "away";
  return {
    id: "nba-score-" + game.id,
    league: "nba",
    kickoff,
    home: home.full_name,
    away: away.full_name,
    homeId: "nba-score-" + home.id,
    awayId: "nba-score-" + away.id,
    homeLogo: home.logos?.large ?? null,
    awayLogo: away.logos?.large ?? null,
    status,
    outcome,
    homeScore: homeScore ?? null,
    awayScore: awayScore ?? null
  };
}
function parseNBA(data) {
  if (!Array.isArray(data)) throw new Error("Ngu\u1ED3n theScore \u0111\xE3 \u0111\u1ED5i \u0111\u1ECBnh d\u1EA1ng l\u1ECBch NBA.");
  const matches = data.map(readGame).filter((match) => match !== null);
  if (data.length && !matches.length) throw new Error("Ngu\u1ED3n theScore ch\u01B0a c\xF3 l\u1ECBch NBA h\u1EE3p l\u1EC7.");
  return matches;
}
async function fetchNBA(now) {
  const day = Math.floor(now / DAY) * DAY;
  const dateRange = [day - 7 * DAY, day + 4 * DAY].map((time) => new Date(time).toISOString()).join(",");
  const url = new URL("https://api.thescore.com/nba/events");
  url.searchParams.set("game_date.in", dateRange);
  const response = await fetch(url, { signal: AbortSignal.timeout(9500), headers: { Accept: "application/json" } });
  if (!response.ok) throw new Error("Ngu\u1ED3n theScore tr\u1EA3 v\u1EC1 HTTP " + response.status);
  return parseNBA(await response.json());
}

// nguon-goc/lib/football-feed.ts
var crest = (team) => "https://images.fotmob.com/image_resources/logo/teamlogo/" + team + ".png";
function readMatch(raw, league) {
  const { id, home, away, status } = raw;
  if (!id || !home?.name || !away?.name || !status?.utcTime || !/^\d+$/.test(id) || !/^\d+$/.test(home.id ?? "") || !/^\d+$/.test(away.id ?? ""))
    return null;
  const kickoff = Date.parse(status.utcTime);
  if (!Number.isFinite(kickoff)) return null;
  const reason = (status.reason?.short ?? "") + " " + (status.reason?.longKey ?? "");
  const extraTime = /afterextra|penalt|aet|\bap\b|\bpens?\b/i.test(reason);
  let state = "scheduled";
  let outcome = null, homeScore = null, awayScore = null;
  if (status.postponed || /postp/i.test(reason)) state = "postponed";
  else if (status.cancelled || status.awarded || /abandon|cancel|award|walkover/i.test(reason))
    state = "cancelled";
  else if (status.finished) {
    const score = /^(\d+)\s*[-–]\s*(\d+)$/.exec(status.scoreStr ?? "");
    if (extraTime) {
      state = "final";
      outcome = "draw";
    } else if (score) {
      state = "final";
      homeScore = Number(score[1]);
      awayScore = Number(score[2]);
      outcome = homeScore === awayScore ? "draw" : homeScore > awayScore ? "home" : "away";
    } else state = "live";
  } else if (status.started) state = "live";
  return {
    id: league + "-" + id,
    league,
    kickoff,
    home: home.name,
    away: away.name,
    homeId: home.id,
    awayId: away.id,
    homeLogo: crest(home.id),
    awayLogo: crest(away.id),
    status: state,
    homeScore,
    awayScore,
    outcome
  };
}
function parseFotMob(html, league) {
  const data = /<script\s+id="__NEXT_DATA__"[^>]*>([\s\S]*?)<\/script>/.exec(
    html
  );
  if (!data) throw new Error("Thi\u1EBFu d\u1EEF li\u1EC7u l\u1ECBch thi \u0111\u1EA5u.");
  const rows = JSON.parse(data[1])?.props?.pageProps?.fixtures?.allMatches;
  if (!Array.isArray(rows)) throw new Error("Ngu\u1ED3n \u0111\xE3 \u0111\u1ED5i \u0111\u1ECBnh d\u1EA1ng l\u1ECBch.");
  const fixtures = rows.map((raw) => readMatch(raw, league)).filter((row) => row !== null);
  if (rows.length && !fixtures.length)
    throw new Error("Ngu\u1ED3n ch\u01B0a c\xF3 gi\u1EDD v\xE0 \u0111\u1ED9i thi \u0111\u1EA5u h\u1EE3p l\u1EC7.");
  return fixtures;
}
async function primaryLeague(league, now) {
  if (league === "nba") return fetchNBA(now);
  const url = "https://www.fotmob.com/leagues/" + leagues[league].path;
  const response = await fetch(url, {
    signal: AbortSignal.timeout(6500),
    headers: { Accept: "text/html", "Accept-Language": "en" }
  });
  if (!response.ok)
    throw new Error("Ngu\u1ED3n l\u1ECBch tr\u1EA3 v\u1EC1 HTTP " + response.status);
  return parseFotMob(await response.text(), league);
}
async function backupLeague(league, now) {
  const compact = (ms) => new Date(ms).toISOString().slice(0, 10).replaceAll("-", "");
  const path = league === "nba" ? "basketball/nba" : "soccer/" + leagues[league].espn;
  const url = "https://site.api.espn.com/apis/site/v2/sports/" + path + "/scoreboard?limit=200&dates=" + compact(now - 5 * 864e5) + "-" + compact(now + 3 * 864e5);
  const r = await fetch(url, {
    signal: AbortSignal.timeout(7e3),
    headers: { Accept: "application/json" }
  });
  if (!r.ok) throw Error("Ngu\u1ED3n l\u1ECBch t\u1EA1m th\u1EDDi gi\xE1n \u0111o\u1EA1n.");
  const data = await r.json();
  if (!Array.isArray(data.events))
    throw Error("Ngu\u1ED3n l\u1ECBch ch\u01B0a tr\u1EA3 v\u1EC1 tr\u1EADn \u0111\u1EA5u.");
  return data.events.flatMap((event) => {
    const c = event.competitions?.[0], st = c?.status?.type;
    const h = c?.competitors?.find((t) => t.homeAway === "home"), a = c?.competitors?.find((t) => t.homeAway === "away");
    const kickoff = Date.parse(event.date ?? "");
    if (!event.id || !h?.team?.displayName || !a?.team?.displayName || !Number.isFinite(kickoff))
      return [];
    const reason = (st?.name ?? "") + " " + (st?.detail ?? "");
    const status = /cancel|abandon/i.test(reason) ? "cancelled" : /postpon|suspend/i.test(reason) ? "postponed" : st?.completed ? "final" : st?.state === "in" ? "live" : "scheduled";
    const asScore = (value) => value !== void 0 && /^\d+$/.test(value) ? Number(value) : null;
    const homeScore = status === "final" || status === "live" ? asScore(h.score) : null, awayScore = status === "final" || status === "live" ? asScore(a.score) : null;
    const outcome = status !== "final" || homeScore === null || awayScore === null ? null : league !== "nba" && /penalt|extra time|\bAET\b/i.test(reason) ? "draw" : homeScore === awayScore ? "draw" : homeScore > awayScore ? "home" : "away";
    return [
      {
        id: league + "-espn-" + event.id,
        league,
        kickoff,
        home: h.team.displayName,
        away: a.team.displayName,
        status,
        outcome,
        homeScore,
        awayScore,
        homeId: h.team.id ?? "",
        awayId: a.team.id ?? "",
        homeLogo: h.team.logo ?? h.team.logos?.[0]?.href ?? null,
        awayLogo: a.team.logo ?? a.team.logos?.[0]?.href ?? null
      }
    ];
  });
}
async function fetchLeague(league, now) {
  try {
    return await primaryLeague(league, now);
  } catch {
    return backupLeague(league, now);
  }
}

// nguon-goc/lib/football-server.ts
async function footballStatus(db) {
  const rows = (await db.prepare("SELECT league,attempt,refreshed,error FROM cam_feed").all()).results;
  return leagueIds.map(
    (league) => rows.find((r) => r.league === league) ?? {
      league,
      attempt: 0,
      refreshed: 0,
      error: null
    }
  );
}
var normalize = (name) => name.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/\b(?:a?fc|cf|afc|club|football)\b/g, "").replace(/[^a-z0-9]/g, "");
var fixtureCols = "id,league,kickoff,home,away,home_logo AS homeLogo,away_logo AS awayLogo,status,outcome,home_score AS homeScore,away_score AS awayScore";
async function updateLeague(db, league, now) {
  const feed = await fetchLeague(league, now);
  const old = (await db.prepare(
    "SELECT id,kickoff,home,away FROM cam_matches WHERE league=? AND kickoff BETWEEN ? AND ?"
  ).bind(league, now - 7 * 864e5, now + 7 * 864e5).all()).results;
  const key = (m) => normalize(m.home) + "/" + normalize(m.away);
  const past = new Map(old.map((m) => [key(m), m]));
  const seen = /* @__PURE__ */ new Set();
  const matches = [];
  for (const m of feed) {
    if (m.kickoff < now - 6 * 864e5 || m.kickoff > now + 4 * 864e5)
      continue;
    const prior = past.get(key(m));
    const id = prior && Math.abs(prior.kickoff - m.kickoff) < 4 * 864e5 ? prior.id : m.id;
    if (seen.has(id)) continue;
    seen.add(id);
    matches.push({ ...m, id });
  }
  const save = (m) => db.prepare(
    `INSERT INTO cam_matches(id,league,kickoff,home,away,status,outcome,home_score,away_score,home_logo,away_logo) VALUES(?,?,?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET kickoff=excluded.kickoff,home=excluded.home,away=excluded.away,status=excluded.status,outcome=excluded.outcome,home_score=excluded.home_score,away_score=excluded.away_score,
    home_logo=COALESCE(NULLIF(excluded.home_logo,''),cam_matches.home_logo),away_logo=COALESCE(NULLIF(excluded.away_logo,''),cam_matches.away_logo) WHERE cam_matches.status<>'final' OR excluded.status='final'`
  ).bind(
    m.id,
    m.league,
    m.kickoff,
    m.home,
    m.away,
    m.status,
    m.outcome,
    m.homeScore,
    m.awayScore,
    m.homeLogo,
    m.awayLogo
  );
  for (let i = 0; i < matches.length; i += 40)
    await db.batch(matches.slice(i, i + 40).map(save));
  await db.prepare(
    "UPDATE cam_feed SET refreshed=?,error=NULL WHERE league=? AND attempt=?"
  ).bind(now, league, now).run();
}
async function refreshFootball(db, now) {
  await ensureLaunch(db, now);
  const rows = await footballStatus(db);
  const due = rows.filter(
    (r) => now - r.attempt >= 18e4 && (now - r.refreshed >= 25 * 6e4 || vietnamDay(r.refreshed) !== vietnamDay(now))
  );
  if (!due.length) {
    await issueMatchRewards(db, now);
    return rows;
  }
  const locks = await db.batch(
    due.map(
      (r) => db.prepare(
        `INSERT INTO cam_feed(league,attempt) VALUES(?,?) ON CONFLICT(league) DO UPDATE SET attempt=excluded.attempt WHERE cam_feed.attempt=?`
      ).bind(r.league, now, r.attempt)
    )
  );
  const selected = due.filter((_, i) => locks[i].meta.changes);
  for (let i = 0; i < selected.length; i += 5)
    await Promise.all(
      selected.slice(i, i + 5).map(async (r) => {
        try {
          await updateLeague(db, r.league, now);
        } catch {
          await db.prepare("UPDATE cam_feed SET error=? WHERE league=? AND attempt=?").bind("\u0110ang ch\u1EDD ngu\u1ED3n l\u1ECBch c\u1EADp nh\u1EADt.", r.league, now).run();
        }
      })
    );
  await issueMatchRewards(db, now);
  return footballStatus(db);
}
async function readFixtures(db, now) {
  await ensureLaunch(db, now);
  const [rows, feeds] = await Promise.all([
    db.prepare(
      "SELECT " + fixtureCols + " FROM cam_matches WHERE kickoff BETWEEN ? AND ? ORDER BY kickoff,id"
    ).bind(now - 2 * 864e5, now + next48h).all(),
    footballStatus(db)
  ]);
  return {
    matches: rows.results.filter(
      (m) => m.status !== "scheduled" || m.kickoff >= now
    ),
    feeds: feeds.map(({ league, refreshed, error }) => ({
      league,
      refreshed,
      delayed: !!error
    }))
  };
}

// nguon-goc/app/api/football/route.ts
var dynamic4 = "force-dynamic";
async function GET4() {
  const db = env.DB.withSession(
    "first-primary"
  );
  return Response.json(await readFixtures(db, Date.now()), {
    headers: { "Cache-Control": "no-store" }
  });
}
function POST3() {
  return Response.json({ message: "H\xE3y t\u1EA3i l\u1EA1i trang C\u1EA3m." }, { status: 410 });
}

// nguon-goc/app/api/football/refresh/route.ts
var route_exports5 = {};
__export(route_exports5, {
  GET: () => GET5,
  dynamic: () => dynamic5
});
var dynamic5 = "force-dynamic";
async function GET5() {
  const db = env.DB.withSession("first-primary");
  const leagues2 = await refreshFootball(db, Date.now());
  return Response.json({ leagues: leagues2 }, { headers: { "Cache-Control": "no-store" } });
}

// server/handler.mjs
var routes = /* @__PURE__ */ new Map([
  ["/api/cam", route_exports],
  ["/api/stand", route_exports2],
  ["/api/avatar", route_exports3],
  ["/api/football", route_exports4],
  ["/api/football/refresh", route_exports5]
]);
var reply3 = (value, status = 200) => Response.json(value, {
  status,
  headers: { "Cache-Control": "private, no-store", Vary: "Cookie" }
});
async function dispatch(request, ctx) {
  const url = new URL(request.url), path = url.pathname.replace(/\/+$/, ""), method = request.method;
  const route = routes.get(path);
  const isAuth = path === "/api/auth";
  if (!route && path !== "/api/session" && !isAuth)
    return reply3({ message: "Kh\xF4ng t\xECm th\u1EA5y." }, 404);
  if (route ? !["GET", "POST"].includes(method) || typeof route[method] !== "function" : method !== (isAuth ? "POST" : "GET"))
    return reply3({}, 405);
  const post = method === "POST", h = request.headers;
  if (post && (h.get("origin") !== url.origin || h.get("sec-fetch-site") === "cross-site"))
    return reply3({}, 403);
  if (post && !/^application\/json(?:\s*;|$)/i.test(h.get("content-type") || ""))
    return reply3({}, 415);
  const cap = isAuth ? 2500 : path === "/api/stand" ? 6e3 : 21e4;
  if (post && Number(h.get("content-length")) > cap) return reply3({}, 413);
  const body = post ? await request.text() : void 0;
  if (post && Buffer.byteLength(body) > cap) return reply3({}, 413);
  return transact(ctx, async (raw, db) => {
    if (isAuth) return auth(raw, request, body, reply3);
    const id = ctx.user?.id || sessionUser(raw, request);
    const player = id ? createHash2("sha256").update("vercel:" + id).digest("hex") : null;
    if (post && !player)
      return reply3({ message: "\u0110\u0103ng nh\u1EADp \u0111\u1EC3 ti\u1EBFp t\u1EE5c." }, 401);
    if (path === "/api/session") return reply3({ signed: !!player });
    const headers = new Headers();
    if (player) headers.set("oai-authenticated-user-id", player);
    if (post) {
      headers.set("content-type", "application/json");
      headers.set("origin", url.origin);
    }
    const replyFromRoute = await scoped(
      db,
      ctx.founder || "",
      () => route[method](new Request(url, { method, headers, body }))
    );
    if (path === "/api/football/refresh" && replyFromRoute.ok)
      await settleAuctions(db, Date.now());
    replyFromRoute.headers.set("Cache-Control", "private, no-store");
    replyFromRoute.headers.set("Vary", "Cookie");
    return replyFromRoute;
  });
}
async function handle2(req) {
  try {
    if (!process.env.BLOB_READ_WRITE_TOKEN)
      return reply3(
        { message: "D\u1EF1 \xE1n c\u1EA7n k\u1EBFt n\u1ED1i Vercel Blob \u1EDF ch\u1EBF \u0111\u1ED9 Private." },
        503
      );
    const preview = process.env.VERCEL_ENV !== "production";
    const project = process.env.VERCEL_PROJECT_ID || "cam";
    const ctx = {
      store: blobStore(project + (preview ? "/preview/" : "/live/")),
      founder: preview ? "" : process.env.CAM_FOUNDER_ID?.trim() || ""
    };
    return await dispatch(req, ctx);
  } catch (error) {
    console.error("Cam: request not committed.", error?.name ?? "Error");
    return reply3(
      {
        message: "Ch\u01B0a k\u1EBFt n\u1ED1i \u0111\u01B0\u1EE3c d\u1EEF li\u1EC7u C\u1EA3m. Ki\u1EC3m tra c\u1EA5u h\xECnh m\xE1y ch\u1EE7 r\u1ED3i th\u1EED l\u1EA1i."
      },
      503
    );
  }
}
export {
  dispatch,
  handle2 as handle
};
