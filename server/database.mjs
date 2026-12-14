import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { setTimeout as delay } from "node:timers/promises";
import { gzipSync, gunzipSync } from "node:zlib";
import { schema } from "../.cam-build/schema.mjs";
const currentKey = "world-v1.cam";
// SQLite numbered placeholders are not treated as anonymous by node:sqlite.
// Map them without altering quoted identifiers, literal strings or comments.
class Query {
  constructor(db, sql, values = []) {
    this.db = db;
    this.sql = sql;
    this.values = values;
  }
  bind(...values) {
    return new Query(this.db, this.sql, values);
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
      },
    );
    if (count !== this.values.length || params.includes(undefined))
      throw Error("Parameter count mismatch");
    const sql = this.db.prepare(text);
    if (sql.columns().length)
      return {
        results: sql.all(...params),
        success: true,
        meta: { changes: 0 },
      };
    const r = sql.run(...params);
    return {
      results: [],
      success: true,
      meta: {
        changes: Number(r.changes),
        last_row_id: Number(r.lastInsertRowid),
      },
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
}
export function session(db) {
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
    },
  };
}

// A separate temporary database per invocation, never a shared /tmp database.
// Re-read and replay on ETag conflicts. Do not acknowledge a write until saved.
// An existing store always wins over initialization.
export async function transact({ store }, run) {
  for (let n = 0; n < 7; n++) {
    const saved = await store.getWithMetadata(currentKey, {
      type: "arrayBuffer",
      consistency: "strong",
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
            maxOutputLength: 256 * 1024 * 1024,
          }),
          { mode: 0o600 },
        );
      db = new DatabaseSync(path, {
        enableForeignKeyConstraints: true,
        enableDoubleQuotedStringLiterals: false,
      });
      db.exec(
        "PRAGMA trusted_schema=OFF; PRAGMA temp_store=MEMORY; PRAGMA journal_mode=DELETE;",
      );
      if (!saved) {
        db.exec(schema);
        for (const id of ["cam-collection-v1", "cam-free-picks"])
          db.prepare("INSERT INTO cam_release VALUES(?,?,0,0)").run(
            id,
            Date.now(),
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
        saved ? { onlyIfMatch: saved.etag } : { onlyIfNew: true },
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
