import type { DB } from "./launch";
import type { SavedSquad } from "./account";
import { cards, collectionList } from "./catalog";
import { fanTitle } from "./goods";
import {
  badgeKeys,
  emojis,
  reportReasons,
  clipChat,
  type Badge,
  type StandFeed,
  type StandPreferences,
  type StandModeration,
  type ChatMessage,
} from "./stand";

export class ChatError extends Error {
  constructor(
    message: string,
    readonly status = 400,
  ) {
    super(message);
  }
}
function reject(reason: string, status = 400): never {
  throw new ChatError(reason, status);
}
const display = (m: string) =>
  `COALESCE(${m}.nickname,'CĐV '||upper(substr(${m}.public_id,1,5)))`;
const allowed = (sender: string, viewer = "?1") =>
  `NOT EXISTS(SELECT 1 FROM cam_chat_blocks b WHERE (b.player=${viewer} AND b.target=${sender}) OR (b.player=${sender} AND b.target=${viewer}))`;
const cardMap = new Map(cards.map((c) => [c.id, c]));
type Viewer = { uid: string | null; admin: boolean; muted: boolean };
type Actor = Viewer & { uid: string };
const isFounder = (id: string, owner: string) => !!owner && id === owner;
const actualTitle = (title: string, admin: boolean): Badge =>
  badgeKeys.find((k) => k === title && (k !== "founder" || admin)) ??
  (admin ? "founder" : "rookie");

export async function chatViewer(
  db: DB,
  uid: string | null,
  owner: string,
  now: number,
): Promise<Viewer> {
  const m =
    uid &&
    (await db
      .prepare(
        "SELECT m.public_id AS id,p.muted_until AS until FROM cam_members m LEFT JOIN cam_chat_profiles p ON p.player=m.player WHERE m.player=?",
      )
      .bind(uid)
      .first<{ id: string; until: number }>());
  return {
    uid: m ? uid : null,
    admin: !!m && isFounder(m.id, owner),
    muted: !!m && m.until > now,
  };
}
export function member(v: Viewer): Actor {
  if (!v.uid) reject("Đăng nhập để tham gia Khán đài.", 401);
  return { ...v, uid: v.uid };
}
type MessageRow = {
  id: number;
  sent: number;
  body: string;
  card: string | null;
  squad: string | null;
  pinned: number;
  author: string;
  name: string;
  visible: number;
  frame: string | null;
  avatar: string | null;
  title: string;
  xp: number;
  reply: number | null;
  parentName: string | null;
  snippet: string | null;
  reactions: string;
};
export async function readStand(
  db: DB,
  viewer: Viewer,
  owner: string,
  requested: number,
  after: number,
): Promise<StandFeed> {
  const size = Math.min(200, Math.max(0, Math.trunc(requested) || 0));
  const seen = Number.isSafeInteger(after) && after >= 0 ? after : -1;
  const summary = db
    .prepare(
      `SELECT
 (SELECT coalesce(MAX(id),0) FROM cam_chat_messages c WHERE removed=0 AND ${allowed("c.player")}) AS latest,
 (SELECT count(*) FROM (SELECT id FROM cam_chat_messages c WHERE ?2>=0 AND c.id>?2 AND removed=0 AND c.player IS NOT ?1 AND ${allowed("c.player")} LIMIT 100)) AS unread`,
    )
    .bind(viewer.uid, seen);
  const query = db
    .prepare(
      `WITH recent AS (
 SELECT id FROM cam_chat_messages c WHERE removed=0 AND ${allowed("c.player")} ORDER BY id DESC LIMIT ?2
 ), chosen AS (SELECT id FROM recent UNION SELECT id FROM cam_chat_messages c WHERE pinned=1 AND removed=0 AND ${allowed("c.player")})
 SELECT c.id,c.sent,c.body,c.card,c.squad,c.pinned,m.public_id AS author,${display("m")} AS name,m.visible,
 CASE WHEN m.visible=1 OR p.show_photo=1 OR c.player=?1 THEN av.version END AS avatar,
 f.item AS frame,p.title,
 (SELECT coalesce(sum(xp),0) FROM cam_entries e WHERE e.player=c.player) AS xp,
 c.reply,CASE WHEN parent.id IS NOT NULL THEN ${display("pm")} END AS parentName,
 coalesce(nullif(parent.body,''),CASE WHEN parent.card IS NOT NULL THEN 'Thẻ cầu thủ' ELSE 'Đội hình' END) AS snippet,
 (SELECT json_group_array(json_object('emoji',emoji,'total',total,'mine',mine)) FROM
 (SELECT r.emoji,count(*) AS total,max(r.player IS ?1) AS mine FROM cam_chat_reactions r WHERE r.message=c.id AND ${allowed("r.player")} GROUP BY r.emoji)) AS reactions
 FROM chosen JOIN cam_chat_messages c ON c.id=chosen.id JOIN cam_members m ON m.player=c.player
 LEFT JOIN cam_chat_profiles p ON p.player=c.player
 LEFT JOIN cam_avatars av ON av.player=c.player
 LEFT JOIN cam_equipped f ON f.player=c.player AND f.slot='frame'
 LEFT JOIN cam_chat_messages parent ON parent.id=c.reply AND parent.removed=0 AND ${allowed("parent.player")}
 LEFT JOIN cam_members pm ON pm.player=parent.player ORDER BY c.id DESC`,
    )
    .bind(viewer.uid, size + 1);
  const [info, rows] = await db.batch([summary, ...(size ? [query] : [])]);
  const counts = info.results[0] as { latest: number; unread: number };
  const list = ((rows?.results ?? []) as unknown as MessageRow[]).map(
    (r): ChatMessage => {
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
          admin,
        },
        parent: r.reply
          ? {
              id: r.reply,
              name: r.parentName ?? "",
              body: r.parentName
                ? clipChat(r.snippet ?? "")
                : "Tin nhắn không còn hiển thị",
            }
          : null,
        reactions: (
          JSON.parse(r.reactions) as {
            emoji: string;
            total: number;
            mine: number;
          }[]
        ).map((x) => ({ ...x, mine: !!x.mine })),
      };
    },
  );
  return {
    ...counts,
    admin: viewer.admin,
    muted: viewer.muted,
    pinned: list.find((r) => r.pinned) ?? null,
    older: list.length > size,
    messages: list.slice(0, size).reverse(),
  };
}

export async function standPreferences(
  db: DB,
  user: Actor,
): Promise<StandPreferences> {
  const q = (sql: string) => db.prepare(sql).bind(user.uid);
  const [settings, items, attendance, blocks] = await db.batch<
    Record<string, unknown>
  >([
    q("SELECT title,show_photo AS photo FROM cam_chat_profiles WHERE player=?"),
    q("SELECT item FROM cam_items WHERE player=? AND kind='card'"),
    q(
      "SELECT count(*) AS days FROM (SELECT day FROM cam_attendance WHERE player=?1 UNION SELECT day FROM daily_claims WHERE player=?1)",
    ),
    q(
      `SELECT m.public_id AS id,${display("m")} AS name FROM cam_chat_blocks b JOIN cam_members m ON b.target=m.player WHERE b.player=? ORDER BY name`,
    ),
  ]);
  const ids = new Set(items.results.map((x) => String(x.item)));
  const unlocked: Badge[] = ["rookie"];
  if (ids.size >= 30) unlocked.push("collector");
  if (ids.size >= 100) unlocked.push("elite");
  if (ids.size >= 300) unlocked.push("king");
  if ([...ids].filter((id) => cardMap.get(id)?.hoops).length >= 20)
    unlocked.push("basketball");
  if (
    collectionList.some(
      (s) => s.cards.length && s.cards.every((c) => ids.has(c.id)),
    )
  )
    unlocked.push("champions");
  if (Number(attendance.results[0].days) >= 30) unlocked.push("loyal");
  if (user.admin) unlocked.push("founder");
  const title = actualTitle(
    String(settings.results[0]?.title ?? ""),
    user.admin,
  );
  return {
    title: unlocked.includes(title) ? title : "rookie",
    unlocked,
    photo: !!settings.results[0]?.photo,
    blocked: blocks.results as StandPreferences["blocked"],
    admin: user.admin,
  };
}

export async function moderation(
  db: DB,
  user: Actor,
  now: number,
): Promise<StandModeration> {
  if (!user.admin) reject("Chỉ quản trị viên mới được xem báo cáo.", 403);
  const [queue, muted] = await db.batch([
    db.prepare(`SELECT r.message AS id,${display("m")} AS name,m.public_id AS author,r.reason,r.stamp,
 coalesce(nullif(c.body,''),CASE WHEN c.card IS NOT NULL THEN 'Thẻ cầu thủ' ELSE 'Đội hình' END) AS text
 FROM cam_chat_reports r JOIN cam_chat_messages c ON c.id=r.message JOIN cam_members m ON m.player=c.player WHERE r.resolved=0 AND c.removed=0 ORDER BY r.stamp DESC LIMIT 100`),
    db
      .prepare(
        `SELECT m.public_id AS id,${display("m")} AS name,p.muted_until AS until FROM cam_chat_profiles p JOIN cam_members m USING(player) WHERE p.muted_until>? ORDER BY name`,
      )
      .bind(now),
  ]);
  return {
    reports: queue.results as StandModeration["reports"],
    muted: muted.results as StandModeration["muted"],
  };
}

const clean = (value: unknown) =>
  typeof value === "string"
    ? value
        .normalize("NFC")
        .replace(
          /[\u0000-\u0009\u000b-\u001f\u007f\u200b\u202a-\u202e\u2066-\u2069\ufeff]/g,
          "",
        )
        .trim()
    : "";
function checkText(body: string) {
  if (Array.from(body).length > 250) reject("Mỗi tin nhắn tối đa 250 ký tự.");
  const text = body.normalize("NFKC").replace(/[\u200c-\u200f]/g, "");
  if (
    /(?:https?:\/\/|www\.|(?:t|zalo)\.me\/|discord\.gg\/|[\w.+-]+@[\w.-]+\.\w{2,}|(?:\+?84|0)(?:[ .-]?\d){9,10}(?!\d))/iu.test(
      text,
    )
  )
    reject("Đừng đăng liên kết, số điện thoại hoặc email trong Khán đài.");
  if (/(\S)\1{12,}/iu.test(text) || text.split("\n").length > 6)
    reject("Hãy rút gọn nội dung bị lặp hoặc quá nhiều dòng.");
}
async function send(
  db: DB,
  user: Actor,
  b: Record<string, unknown>,
  now: number,
) {
  if (user.muted) reject("Tài khoản đang bị hạn chế gửi tin.", 403);
  const uid = user.uid,
    body = clean(b.body),
    card = clean(b.card),
    receipt = clean(b.receipt);
  if (!/^[a-zA-Z0-9_-]{12,64}$/.test(receipt))
    reject("Không nhận được mã tin nhắn.");
  if (!body && !card && !b.slot)
    reject("Hãy viết tin nhắn hoặc chọn thẻ hay đội hình.");
  checkText(body);
  if (b.slot && card) reject("Mỗi lần chỉ chia sẻ một thẻ hoặc một đội hình.");
  if (card && !cardMap.has(card)) reject("Không tìm thấy thẻ này.");
  let squad: string | null = null;
  if (b.slot != null) {
    if (!Number.isSafeInteger(b.slot)) reject("Đội hình không hợp lệ.");
    const row = await db
      .prepare(
        "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? AND slot=?",
      )
      .bind(uid, b.slot)
      .first<Omit<SavedSquad, "cards"> & { cards: string }>();
    if (!row) reject("Hãy lưu đội hình trước khi chia sẻ.");
    const ids = JSON.parse(row.cards) as string[];
    if (!ids.some(Boolean)) reject("Đội hình chưa có cầu thủ.");
    checkText(row.title);
    squad = JSON.stringify({ ...row, cards: ids });
  }
  const reply = b.reply ?? null;
  if (reply !== null && !Number.isSafeInteger(reply))
    reject("Tin trả lời không hợp lệ.");
  const write = await db
    .prepare(
      `INSERT INTO cam_chat_messages(player,sent,receipt,body,reply,card,squad)
 SELECT ?1,?2,?3,?4,?5,?6,?7
 WHERE NOT EXISTS(SELECT 1 FROM cam_chat_profiles WHERE player=?1 AND muted_until>?2)
 AND NOT EXISTS(SELECT 1 FROM cam_chat_messages c WHERE c.player=?1 AND c.sent>?2-30000 AND
 (c.sent>?2-3000 OR (lower(trim(c.body))=lower(trim(?4)) AND c.card IS ?6 AND c.squad IS ?7)))
 AND (?6 IS NULL OR EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND kind='card' AND item=?6))
 AND (?5 IS NULL OR EXISTS(SELECT 1 FROM cam_chat_messages a WHERE a.id=?5 AND a.removed=0 AND ${allowed("a.player")}))
 ON CONFLICT(player,receipt) DO NOTHING`,
    )
    .bind(uid, now, receipt, body, reply, card || null, squad)
    .run();
  if (!write.meta.changes) {
    const check = await db
      .prepare(
        `SELECT
  EXISTS(SELECT 1 FROM cam_chat_messages WHERE player=?1 AND receipt=?2) AS sent,
  EXISTS(SELECT 1 FROM cam_chat_messages WHERE player=?1 AND sent>?3-3000) AS fast,
  EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?4 AND kind='card') AS owns,
  EXISTS(SELECT 1 FROM cam_chat_messages a WHERE a.id=?5 AND a.removed=0 AND ${allowed("a.player")}) AS parent`,
      )
      .bind(uid, receipt, now, card, reply)
      .first();
    if (check?.sent) return;
    if (check?.fast) reject("Mỗi tin nhắn cần cách nhau 3 giây.", 429);
    if (card && !check?.owns) reject("Chỉ có thể chia sẻ thẻ bạn sở hữu.");
    if (reply && !check?.parent)
      reject("Tin nhắn được trả lời không còn hiển thị.");
    reject("Hãy chờ 30 giây trước khi gửi lại nội dung giống nhau.", 429);
  }
}

export async function updateStand(
  db: DB,
  user: Actor,
  owner: string,
  b: Record<string, unknown>,
  now: number,
) {
  const uid = user.uid;
  const q = (sql: string, ...args: (string | number | null)[]) =>
    db.prepare(sql).bind(...args);
  if (b.action === "send") return send(db, user, b, now);
  if (b.action === "profile") {
    const prefs = await standPreferences(db, user);
    const title = prefs.unlocked.find((k) => k === b.title);
    if (!title) reject("Bạn chưa mở khóa danh hiệu này.", 403);
    await q(
      `INSERT INTO cam_chat_profiles(player,title,show_photo) VALUES(?,?,?)
      ON CONFLICT(player) DO UPDATE SET title=excluded.title,show_photo=excluded.show_photo`,
      uid,
      title,
      b.photo === true ? 1 : 0,
    ).run();
    return;
  }
  if (
    ["mute", "unmute", "pin", "unpin", "resolve"].includes(String(b.action)) &&
    !user.admin
  )
    reject("Chỉ quản trị viên mới thực hiện được thao tác này.", 403);
  if (["block", "unblock", "mute", "unmute"].includes(String(b.action))) {
    const id = clean(b.target),
      other = await q(
        "SELECT player FROM cam_members WHERE public_id=?",
        id,
      ).first<{ player: string }>();
    if (!other || other.player === uid) reject("Tài khoản không hợp lệ.");
    if (b.action === "block")
      await q(
        "INSERT OR IGNORE INTO cam_chat_blocks(player,target) VALUES(?,?)",
        uid,
        other.player,
      ).run();
    else if (b.action === "unblock")
      await q(
        "DELETE FROM cam_chat_blocks WHERE player=? AND target=?",
        uid,
        other.player,
      ).run();
    else {
      if (!user.admin || isFounder(id, owner))
        reject("Không thể hạn chế tài khoản này.", 403);
      const until =
        b.action === "unmute"
          ? 0
          : b.period === "day"
            ? now + 86400000
            : 8640000000000000;
      await q(
        "INSERT INTO cam_chat_profiles(player,muted_until) VALUES(?,?) ON CONFLICT(player) DO UPDATE SET muted_until=excluded.muted_until",
        other.player,
        until,
      ).run();
    }
    return;
  }
  if (!Number.isSafeInteger(b.id)) reject("Tin nhắn không hợp lệ.");
  const id = Number(b.id);
  const post = await q(
    `SELECT c.player FROM cam_chat_messages c WHERE id=?2 AND c.removed=0 AND (${allowed("c.player")} OR ?3=1)`,
    uid,
    id,
    user.admin ? 1 : 0,
  ).first<{ player: string }>();
  if (!post) reject("Tin nhắn không còn hiển thị.", 404);
  const resolve = q(
    "UPDATE cam_chat_reports SET resolved=? WHERE message=? AND resolved=0",
    now,
    id,
  );
  switch (b.action) {
    case "delete":
      if (post.player !== uid && !user.admin)
        reject("Bạn không có quyền xóa tin nhắn này.", 403);
      await db.batch([
        q(
          "UPDATE cam_chat_messages SET removed=?,pinned=0 WHERE id=?",
          now,
          id,
        ),
        resolve,
        q("DELETE FROM cam_chat_reactions WHERE message=?", id),
      ]);
      return;
    case "react": {
      if (user.muted) reject("Tài khoản đang bị hạn chế tương tác.", 403);
      if (b.emoji === "") {
        await q(
          "DELETE FROM cam_chat_reactions WHERE message=? AND player=?",
          id,
          uid,
        ).run();
        return;
      }
      const emoji = emojis.find((x) => x === b.emoji);
      if (!emoji) reject("Cảm xúc không hợp lệ.");
      await q(
        `INSERT INTO cam_chat_reactions(message,player,emoji)
     SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM cam_chat_messages WHERE id=?1 AND removed=0)
     ON CONFLICT(message,player) DO UPDATE SET emoji=excluded.emoji`,
        id,
        uid,
        emoji,
      ).run();
      return;
    }
    case "report": {
      const reason = reportReasons.find((r) => r === b.reason);
      if (post.player === uid || !reason) reject("Hãy chọn lý do báo cáo.");
      await q(
        "INSERT OR IGNORE INTO cam_chat_reports(message,player,reason,stamp) VALUES(?,?,?,?)",
        id,
        uid,
        reason,
        now,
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
          id,
        ),
        q("UPDATE cam_chat_messages SET pinned=1 WHERE id=? AND removed=0", id),
      ]);
      return;
    case "unpin":
      await q("UPDATE cam_chat_messages SET pinned=0 WHERE id=?", id).run();
      return;
    default:
      reject("Thao tác không hợp lệ.");
  }
}
