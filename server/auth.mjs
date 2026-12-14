import {
  randomBytes,
  randomUUID,
  createHash,
  scrypt,
  timingSafeEqual,
} from "node:crypto";
import { promisify } from "node:util";
const derive = promisify(scrypt);
const hash = (s) => createHash("sha256").update(s).digest("hex");
const token = () => randomBytes(32).toString("hex");
const ttl = 30 * 24 * 60 * 60;
const cookieName = "__Host-cam";
const fromCookie = (req) =>
  req.headers
    .get("cookie")
    ?.match(/(?:^|;\s*)__Host-cam=([a-f0-9]{64})(?:;|$)/)?.[1];
export function sessionUser(db, req) {
  const t = fromCookie(req);
  if (!t) return null;
  return (
    db
      .prepare("SELECT member FROM web_sessions WHERE digest=? AND expires>?")
      .get(hash(t), Date.now())?.member || null
  );
}
const counts = new Map();
function tooMany(key) {
  const now = Date.now();
  if (counts.size > 4096) counts.delete(counts.keys().next().value);
  const bucket = counts.get(key);
  if (!bucket || now > bucket.end) {
    counts.set(key, { end: now + 60000, n: 1 });
    return false;
  }
  return ++bucket.n > 16;
}
export async function auth(db, req, body, reply) {
  let payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return reply({}, 400);
  }
  const { action, username, password, recovery } = payload || {};
  const old = fromCookie(req);
  function issue(t = "", backup) {
    if (old)
      db.prepare("DELETE FROM web_sessions WHERE digest=?").run(hash(old));
    db.prepare("DELETE FROM web_sessions WHERE expires<=?").run(Date.now());
    const response = reply({ ok: true, backup });
    response.headers.set(
      "Set-Cookie",
      cookieName +
        "=" +
        t +
        "; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=" +
        (t ? ttl : 0),
    );
    return response;
  }
  if (action === "leave") return issue();
  if (!["signup", "login", "recover"].includes(action)) return reply({}, 400);
  if (
    typeof username !== "string" ||
    !/^[A-Za-z0-9_.-]{3,32}$/.test(username.trim()) ||
    typeof password !== "string" ||
    password.length < 10 ||
    password.length > 128
  )
    return reply(
      {
        message:
          "Tên đăng nhập cần 3–32 ký tự gồm chữ không dấu, số, dấu chấm, gạch ngang hoặc gạch dưới. Mật khẩu cần 10–128 ký tự.",
      },
      400,
    );
  const login = hash(username.trim().toLowerCase());
  if (tooMany(login)) return reply({ message: "Thử lại sau một phút." }, 429);
  const account = db
    .prepare("SELECT * FROM web_accounts WHERE login=?")
    .get(login);
  const salt = action === "login" && account ? account.salt : token();
  const digest = await derive(password, salt, 64, {
    N: 32768,
    r: 8,
    p: 1,
    maxmem: 64 * 1024 * 1024,
  });
  const id = account?.id || randomUUID();
  const bad = () =>
    reply(
      { message: "Tên đăng nhập, mật khẩu hoặc mã khôi phục chưa đúng." },
      401,
    );
  let backup;
  if (action === "login") {
    if (!account || !timingSafeEqual(account.secret, digest)) return bad();
  } else {
    backup = randomBytes(16).toString("hex");
    if (action === "signup") {
      if (account)
        return reply(
          { message: "Tên đăng nhập đã có người dùng. Hãy chọn tên khác." },
          409,
        );
      db.prepare(
        "INSERT INTO web_accounts(id,login,salt,secret,recovery) VALUES(?,?,?,?,?)",
      ).run(id, login, salt, digest, hash(backup));
    } else {
      if (
        !account ||
        typeof recovery !== "string" ||
        !timingSafeEqual(
          Buffer.from(account.recovery),
          Buffer.from(hash(recovery.trim().toLowerCase())),
        )
      )
        return bad();
      db.prepare(
        "UPDATE web_accounts SET salt=?,secret=?,recovery=? WHERE id=?",
      ).run(salt, digest, hash(backup), id);
      db.prepare("DELETE FROM web_sessions WHERE member=?").run(id);
    }
  }
  const t = token();
  db.prepare(
    "INSERT INTO web_sessions(digest,member,expires) VALUES(?,?,?)",
  ).run(hash(t), id, Date.now() + ttl * 1000);
  return issue(t, backup);
}
