import { ensureCases, readStudio, studioAction } from "./fan-server";
import { type Chest, pinLook, legacySlots } from "./fan";
import { issueMatchRewards, packCase } from "./free-picks";
import { bidShopCard, settleAuctions } from "./card-shop-server";
import { welcome, type Pack } from "./pack";
import { five, nbaSeries } from "./nba-2026";
import { openPack } from "./open-pack";
import { saveAvatar } from "./avatar";
import type { DB } from "./launch";
import { ensureLaunch, issueSeasonGifts } from "./launch";
import { albumRewards } from "./album-rewards";
import {
  clubs,
  cards,
  collectionList,
  questions,
  isStarter,
  cardLabel,
} from "./catalog";
import { requiredBase, unlockDays } from "./collection-rules";
import { answers } from "./quiz-keys";
import { goods, formations, dailyTasks, weeklyTasks } from "./goods";
import { baseReward, milestones, vietnamDay, weekDay } from "./rules";
import { next48h, type Side, type Fixture } from "./football";
export class Notice extends Error {}
const fail = (msg: string): never => {
  throw new Notice(msg);
};

const idOf = (v: unknown) => (typeof v === "string" ? v : "");
const validClub = (id: string) => clubs.some((c) => c.id === id);
const cardById = new Map(cards.map((c) => [c.id, c]));
const gearById = new Map(goods.map((g) => [g.id, g]));
export type Member = {
  public_id: string;
  avatar: string | null;
  nickname: string | null;
  favorite: string;
  joined: string;
  visible: number;
  pins: string;
  starter: number;
  legacy: number;
};
export type Owned = {
  copies: number;
  item: string;
  kind: "card" | "gear";
  club: string | null;
  source: string;
  stamp: number;
};
export type SavedSquad = {
  slot: number;
  title: string;
  formation: string;
  cards: string[];
  captain: string;
};
export type PickRow = Fixture & {
  choice: Side;
  stamp: number;
  day: string;
  packSeries: string | null;
  awarded: number;
};
type Attendance = { day: string; ordinal: number; base: number; bonus: number };
type Input = Record<string, unknown>;
const progressSql =
  "SELECT day,ordinal,base,bonus FROM daily_claims WHERE player=?1 AND day>=?2 AND day<?3 UNION ALL SELECT day,ordinal,base,bonus FROM cam_attendance WHERE player=?1 AND day>=?2 AND day<?3";
// These counts span months. Redeeming a card never deducts attendance or changes milestone bonuses.
const availableDays =
  "(SELECT COUNT(*) FROM cam_attendance WHERE player=?1) - (SELECT COALESCE(SUM(collection_days),0) FROM cam_items WHERE player=?1)";
const itemGrant = (
  db: DB,
  uid: string,
  item: string,
  source: string,
  now: number,
  condition = "1",
  params: (string | number)[] = [],
) => {
  const c = cardById.get(item);
  if (!c && !gearById.has(item)) throw Error("Unknown item");
  return db
    .prepare(
      "INSERT OR IGNORE INTO cam_items(player,item,kind,club,source,stamp) SELECT ?,?,?,?,?,? WHERE " +
        condition,
    )
    .bind(
      uid,
      item,
      c ? "card" : "gear",
      c?.club ?? null,
      source,
      now,
      ...params,
    );
};
export async function beginVisit(db: DB, uid: string, now: number) {
  await ensureLaunch(db, now);
  const day = vietnamDay(now);
  await db.batch([
    db
      .prepare(
        "INSERT OR IGNORE INTO cam_members(player,public_id,joined,opening_hundredths) VALUES(?,lower(hex(randomblob(10))),?,100000)",
      )
      .bind(uid, day),
    db
      .prepare("INSERT OR IGNORE INTO cam_activity VALUES(?,?,'login','',?)")
      .bind(uid, day, now),
    db
      .prepare(
        "INSERT OR IGNORE INTO cam_album_packs(player,code,series,received) VALUES(?,?,?,?)",
      )
      .bind(uid, welcome.code, welcome.series, now),
    issueSeasonGifts(db, now, uid),
  ]);
  await ensureCases(db, now, uid);
}
export async function getAccount(db: DB, uid: string, now: number) {
  const day = vietnamDay(now),
    month = day.slice(0, 7),
    week = weekDay(day);
  const q = (sql: string, ...args: (string | number)[]) =>
    db.prepare(sql).bind(...args);
  await settleAuctions(db, now);
  await issueMatchRewards(db, now, uid);
  const rows = await db.batch<Record<string, unknown>>([
    q(
      `SELECT public_id,nickname,favorite,joined,visible,pins,starter,legacy,b.hundredths,b.held, (SELECT version FROM cam_avatars WHERE player=?1) AS avatar,
      (SELECT COALESCE(SUM(xp),0) FROM cam_entries WHERE player=?1) AS xp, ${availableDays} AS collectionDays
      FROM cam_members m JOIN cam_funds b USING(player) WHERE m.player=?1`,
      uid,
    ),
    q(progressSql + " ORDER BY day", uid, month + "-01", month + "-32"),
    q(
      `SELECT item,kind,club,source,stamp,
       (SELECT COUNT(*) FROM cam_shop_stock s WHERE s.buyer=i.player AND s.item=i.item AND s.duplicate=1) +
       (SELECT COUNT(*) FROM cam_decor_stock s WHERE s.buyer=i.player AND s.item=i.item AND s.duplicate=1) +
       (SELECT COUNT(*) FROM cam_chests c WHERE c.player=i.player AND c.item=i.item AND c.duplicate=1) AS shopCopies
       FROM cam_items i WHERE player=? ORDER BY stamp DESC,item`,
      uid,
    ),
    q("SELECT slot,item FROM cam_equipped WHERE player=?", uid),
    q("SELECT question FROM cam_quizzes WHERE player=?", uid),
    q(
      "SELECT kind,ref,day FROM cam_activity WHERE player=? AND day>=?",
      uid,
      week,
    ),
    q(
      "SELECT entry,day FROM cam_entries WHERE player=? AND day>=? AND (entry LIKE 'task/%' OR entry LIKE 'week/%')",
      uid,
      week,
    ),
    q(
      "SELECT from_packs AS packs,from_codes AS codes,credit,stamp FROM cam_ticket_exchange WHERE player=?",
      uid,
    ),
    q(
      "SELECT slot,title,formation,cards,captain FROM cam_squads WHERE player=? ORDER BY slot",
      uid,
    ),
    q(
      "SELECT code,stamp FROM cam_redemptions WHERE player=? ORDER BY stamp DESC LIMIT 25",
      uid,
    ),
    q(
      `SELECT f.id,f.league,f.kickoff,f.home,f.away,f.home_logo AS homeLogo,f.away_logo AS awayLogo,f.status,f.outcome,f.home_score AS homeScore,f.away_score AS awayScore,p.choice,p.stamp,p.day,p.pack_series AS packSeries,
       EXISTS(SELECT 1 FROM cam_album_packs a WHERE a.player=p.player AND a.code='match/'||p.fixture) AS awarded
       FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture WHERE p.player=? ORDER BY f.kickoff DESC, f.id`,
      uid,
    ),
    q(
      "SELECT f.status,f.outcome,p.choice,f.league FROM cam_picks p JOIN cam_matches f ON f.id=p.fixture WHERE p.player=? AND f.status='final' AND f.outcome IS NOT NULL ORDER BY f.kickoff DESC,f.id",
      uid,
    ),
    q(
      "SELECT code,series,received,opened,card,buns,duplicate FROM cam_album_packs WHERE player=? ORDER BY received DESC,code",
      uid,
    ),
    q(
      "SELECT entry FROM cam_entries WHERE player=? AND entry LIKE 'album/%'",
      uid,
    ),
    q("SELECT slot,layout,revision FROM cam_studios WHERE player=?", uid),
    q(
      `SELECT code,box,CASE WHEN opened IS NOT NULL OR code LIKE 'order/%' THEN item END AS item,
             item<>'' AS assigned,received,opened FROM cam_chests WHERE player=? ORDER BY opened IS NOT NULL,received DESC,box,code`,
      uid,
    ),
  ]);
  // cam_items stores a unique slot. Each additional copy has its own durable
  // duplicate receipt, including any from completed albums before v1.2.
  const packs = rows[12].results as Pack[];
  const extras = new Map<string, number>();
  for (const pack of packs) {
    if (pack.card && pack.duplicate)
      extras.set(pack.card, (extras.get(pack.card) ?? 0) + 1);
  }
  const owned = (
    rows[2].results as (Omit<Owned, "copies"> & { shopCopies: number })[]
  ).map(({ shopCopies, ...o }) => ({
    ...o,
    copies: 1 + shopCopies + (extras.get(o.item) ?? 0),
  }));
  const m = rows[0].results[0] as Member & {
    hundredths: number;
    held: number;
    xp: number;
    collectionDays: number;
  };
  const active = rows[5].results as {
    day: string;
    kind: string;
    ref: string;
  }[];
  const entries = new Set(rows[6].results.map((r) => r.entry as string));
  const tasks = dailyTasks.map((t) => ({
    ...t,
    done:
      t.id === "all"
        ? dailyTasks
            .slice(0, 4)
            .every((d) => entries.has("task/" + day + "/" + d.id))
        : active.some((a) => a.day === day && a.kind === t.id),
    claimed: entries.has("task/" + day + "/" + t.id),
  }));
  const weeklyProgress: Record<string, number> = {
    visits: active.filter((a) => a.kind === "login").length,
    tasks: [...entries].filter((e) => e.startsWith("task/")).length,
    quizzes: active.filter((a) => a.kind === "quiz").length,
    clubs: new Set(
      active.filter((a) => a.kind === "discover").map((a) => a.ref),
    ).size,
    journey: active.filter((a) => a.kind === "journey").length,
  };
  const weekly = weeklyTasks.map((t) => ({
    ...t,
    progress: weeklyProgress[t.id],
    done: weeklyProgress[t.id] >= t.goal,
    claimed: entries.has("week/" + week + "/" + t.id),
  }));
  const outcomes = rows[11].results;
  let current = 0,
    best = 0,
    run = 0;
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
      rows[14].results as { slot: string; layout: string; revision: number }[],
      rows[15].results as Chest[],
      Object.fromEntries(
        rows[3].results.map((r) => [String(r.slot), String(r.item)]),
      ),
      JSON.parse(m.pins),
    ),
    id: m.public_id,
    avatar: m.avatar,
    packs,
    claimedAlbums: rows[13].results.map((r) => String(r.entry)),
    name: m.nickname ?? "CĐV " + m.public_id.slice(0, 5).toUpperCase(),
    favorite: m.favorite,
    joined: m.joined,
    visible: !!m.visible,
    pins: JSON.parse(m.pins) as string[],
    starter: !!m.starter,
    legacy: !!m.legacy,
    balance: m.hundredths / 100,
    held: m.held / 100,
    xp: m.xp,
    collectionDays: m.collectionDays,
    day,
    attendance: rows[1].results as Attendance[],
    owned,
    equipped: Object.fromEntries(
      rows[3].results.map((r) => [String(r.slot), String(r.item)]),
    ) as Record<string, string>,
    solved: rows[4].results.map((r) => String(r.question)),
    tasks,
    weekly,
    exchange: (rows[7].results[0] ?? null) as {
      packs: number;
      codes: number;
      credit: number;
      stamp: number;
    } | null,
    squads: rows[8].results.map((r) => ({
      ...r,
      cards: JSON.parse(String(r.cards)),
    })) as SavedSquad[],
    gifts: rows[9].results as {
      code: string;
      stamp: number;
    }[],
    picks: rows[10].results as PickRow[],
    stats: { settled: outcomes.length, correct, current, best },
  };
}
export type Account = Awaited<ReturnType<typeof getAccount>>;
export const offers: Record<
  string,
  {
    buns: number;
    items: string[];
    until: string;
    limit: number;
  }
> = {
  CAMKHAIMAC: {
    buns: 100,
    items: ["frame-launch"],
    until: "2027-06-30",
    limit: 10000,
  },
  FANROOM: {
    buns: 0,
    items: ["wall-pennant", "arsenal-saka"],
    until: "2027-06-30",
    limit: 10000,
  },
};
export async function giftPreview(
  db: DB,
  uid: string,
  raw: unknown,
  now: number,
) {
  const code = idOf(raw).trim().toUpperCase(),
    g = Object.hasOwn(offers, code) ? offers[code] : null;
  const day = vietnamDay(now);
  if (!g) return fail("Mã quà tặng không tồn tại.");
  if (day > g.until) return fail("Mã quà tặng đã hết hạn.");
  const r = await db
    .prepare(
      `SELECT EXISTS(SELECT 1 FROM cam_redemptions WHERE player=? AND code=?) AS used,
    (SELECT COUNT(*) FROM cam_redemptions WHERE code=?) AS total`,
    )
    .bind(uid, code, code)
    .first<{ used: number; total: number }>();
  if (r?.used) return fail("Tài khoản đã nhận mã này.");
  if ((r?.total ?? 0) >= g.limit) return fail("Mã đã hết lượt sử dụng.");
  return { code, buns: g.buns, items: g.items, until: g.until };
}
export async function mutate(
  db: DB,
  uid: string,
  b: Input,
  now: number,
): Promise<string> {
  const day = vietnamDay(now),
    month = day.slice(0, 7),
    week = weekDay(day);
  const q = (sql: string, ...args: (string | number | null)[]) =>
    db.prepare(sql).bind(...args);
  const run = async (sql: string, ...args: (string | number | null)[]) =>
    (await q(sql, ...args).run()).meta.changes;
  const activity = (kind: string, ref = "") =>
    q(
      "INSERT OR IGNORE INTO cam_activity VALUES(?,?,?,?,?)",
      uid,
      day,
      kind,
      ref,
      now,
    );
  switch (b.action) {
    case "claimAlbum": {
      const season = collectionList.find((s) => s.id === b.series);
      if (!season) return fail("Mùa thẻ không hợp lệ.");
      const prize = albumRewards(season.id).find((g) => g.target === b.target);
      if (!prize) return fail("Mốc sưu tập không hợp lệ.");
      // A single conditional write checks distinct season slots and enforces one payment.
      const paid = await run(
        `INSERT OR IGNORE INTO cam_entries(player,entry,day,stamp,delta,xp)
        SELECT ?1,?2,?3,?4,?5,0 WHERE (SELECT count(*) FROM cam_items
        WHERE player=?1 AND kind='card' AND item IN (SELECT value FROM json_each(?6)))>=?7`,
        uid,
        prize.key,
        day,
        now,
        prize.buns * 100,
        JSON.stringify(season.cards.map((c) => c.id)),
        prize.target,
      );
      if (!paid) return fail("Chưa đủ thẻ khác nhau hoặc bạn đã nhận mốc này.");
      return (
        "Đã nhận " +
        prize.buns.toLocaleString("vi-VN") +
        " bánh bao từ mốc " +
        prize.target +
        " thẻ " +
        season.short +
        " " +
        season.season +
        "."
      );
    }
    case "openPack": {
      if (!(await openPack(db, uid, idOf(b.code), day, now)))
        return fail("Pack này không có trong túi đồ.");
      return "Đã lưu quà và thẻ vào tài khoản.";
    }
    case "avatar": {
      if (!(await saveAvatar(db, uid, b)))
        return fail("Ảnh không hợp lệ hoặc bạn chưa sở hữu khung này.");
      return "Đã cập nhật ảnh và khung đại diện.";
    }
    case "profile": {
      const name = idOf(b.name).normalize("NFC").trim().replace(/\s+/g, " "),
        favorite = idOf(b.favorite);
      if (!/^[\p{L}\p{N} ._'’-]{2,28}$/u.test(name))
        return fail("Biệt danh cần từ 2 đến 28 ký tự.");
      if (favorite && !validClub(favorite))
        return fail("CLB chưa có trong album.");
      const key = name.toLocaleLowerCase("vi");
      const changed = await run(
        "UPDATE cam_members SET nickname=?1,nickname_key=?2,favorite=?3,visible=?4 WHERE player=?5 AND NOT EXISTS(SELECT 1 FROM cam_members WHERE nickname_key=?2 AND player<>?5)",
        name,
        key,
        favorite,
        b.visible === true ? 1 : 0,
        uid,
      );
      if (!changed) return fail("Biệt danh này đã có người dùng.");
      return "Đã lưu hồ sơ.";
    }
    case "starter": {
      const club = idOf(b.club),
        ids = b.cards;
      if (
        !validClub(club) ||
        !Array.isArray(ids) ||
        ids.length !== 3 ||
        new Set(ids).size !== 3 ||
        !ids.every(
          (v) =>
            typeof v === "string" &&
            cardById.get(v)?.club === club &&
            isStarter(cardById.get(v)!),
        )
      )
        return fail("Chọn ba thẻ Base EPL 2023/24 khác nhau của cùng CLB.");
      const flag = "starter";
      const batch = await db.batch([
        q(
          "INSERT OR IGNORE INTO cam_entries(player,entry,day,stamp,delta,xp) VALUES(?,?,?,?,0,0)",
          uid,
          flag,
          day,
          now,
        ),
        ...[...ids, "shirt-basic"].map((id) =>
          itemGrant(
            db,
            uid,
            id,
            "Bộ khởi đầu",
            now,
            "EXISTS(SELECT 1 FROM cam_members WHERE player=? AND starter=0)",
            [uid],
          ),
        ),
        q(
          "UPDATE cam_members SET starter=1,favorite=CASE WHEN favorite='' THEN ? ELSE favorite END WHERE player=? AND starter=0",
          club,
          uid,
        ),
      ]);
      if (!batch.at(-1)!.meta.changes) return fail("Bạn đã nhận bộ khởi đầu.");
      return "Đã thêm ba thẻ và áo khán đài vào bộ sưu tập.";
    }
    case "checkin": {
      const bonus = milestones
        .map((v, i) => "WHEN " + v + " THEN " + (i + 1) * 500)
        .join(" ");
      const r = await db.batch<Record<string, unknown>>([
        q(
          `WITH progress(n) AS (SELECT COUNT(*)+1 FROM (${progressSql})) INSERT OR IGNORE INTO cam_attendance(player,day,ordinal,base,bonus)
          SELECT ?1,?4,n,?5,CASE n ${bonus} ELSE 0 END FROM progress WHERE NOT EXISTS(SELECT 1 FROM daily_claims WHERE player=?1 AND day=?4)`,
          uid,
          month + "-01",
          month + "-32",
          day,
          baseReward(day),
        ),
        q(
          "INSERT OR IGNORE INTO cam_entries SELECT player,?1,day,?2,100*(base+bonus),0 FROM cam_attendance WHERE player=?3 AND day=?4",
          "checkin/" + day,
          now,
          uid,
          day,
        ),
      ]);
      if (!r[0].meta.changes) return fail("Bạn đã điểm danh hôm nay.");
      return "Đã điểm danh và cộng bánh bao.";
    }
    case "pick": {
      if (
        [
          "amount",
          "rate",
          "stake",
          "bet",
          "price",
          "tickets",
          "wager",
          "buns",
        ].some((k) => k in b)
      )
        return fail("Lựa chọn không hợp lệ.");
      const choice = idOf(b.choice),
        fixture = idOf(b.fixture);
      if (!["home", "draw", "away"].includes(choice))
        return fail("Chọn một kết quả hợp lệ.");
      const r = await db.batch<Record<string, unknown>>([
        q(
          `INSERT OR IGNORE INTO cam_picks(player,fixture,choice,day,stamp,pack_series) SELECT ?1,id,?3,?2,?4,${packCase} FROM cam_matches WHERE id=?5
          AND status='scheduled' AND kickoff>?4 AND kickoff>unixepoch('subsec')*1000 AND kickoff<=?6 AND (league<>'nba' OR ?3<>'draw')`,
          uid,
          day,
          choice,
          now,
          fixture,
          now + next48h,
        ),
        q(
          "INSERT OR IGNORE INTO cam_activity SELECT ?1,?2,'match',?3,?4 WHERE EXISTS(SELECT 1 FROM cam_picks WHERE player=?1 AND day=?2 AND fixture=?3)",
          uid,
          day,
          fixture,
          now,
        ),
      ]);
      if (!r[0].meta.changes)
        return fail("Chỉ được chọn một lần cho mỗi trận trước giờ bắt đầu.");
      return "Đã lưu lựa chọn của bạn.";
    }
    case "discover": {
      const c = cardById.get(idOf(b.item));
      if (!c) return fail("Thẻ chưa có trong album.");
      await activity("discover", c.club).run();
      return "Đã ghi nhận lượt khám phá.";
    }
    case "quiz": {
      const id = idOf(b.question),
        z = questions.find((x) => x.id === id);
      if (!z) return fail("Câu hỏi không tồn tại.");
      if (!Number.isInteger(b.answer) || answers[id] !== b.answer)
        return fail(
          "Chưa chính xác. Bạn có thể đọc thông tin thẻ rồi thử lại.",
        );
      const stages = questions.filter((x) => x.club === z.club),
        index = stages.findIndex((x) => x.id === id),
        prev = stages[index - 1];
      if (
        prev &&
        !(await q(
          "SELECT 1 FROM cam_quizzes WHERE player=? AND question=?",
          uid,
          prev.id,
        ).first())
      )
        return fail("Hoàn thành chặng trước để mở chặng này.");
      await db.batch([
        q(
          "INSERT OR IGNORE INTO cam_quizzes VALUES(?,?,?,?)",
          uid,
          id,
          z.club,
          now,
        ),
        activity("quiz", id),
        q(
          "INSERT OR IGNORE INTO cam_activity SELECT ?1,?2,'journey',?3,?4 WHERE (SELECT stamp FROM cam_quizzes WHERE player=?1 AND question=?3)=?4",
          uid,
          day,
          id,
          now,
        ),
      ]);
      return "Chính xác! Đã ghi nhận chặng kiến thức.";
    }
    case "collect": {
      const c = cardById.get(idOf(b.item));
      if (!c) return fail("Thẻ chưa có trong album.");
      const required = requiredBase(c);
      const cost = unlockDays(c);
      // Validate this club's exact Base IDs, available days and ownership in the same write.
      const gate = required.length
        ? " AND (SELECT COUNT(*) FROM cam_items WHERE player=?1 AND item IN (" +
          required.map((_, i) => "?" + (6 + i)).join(",") +
          "))=" +
          required.length
        : "";
      const added = await run(
        `INSERT OR IGNORE INTO cam_items(player,item,kind,club,source,stamp,collection_days)
        SELECT ?1,?2,'card',?3,'Điểm danh tích lũy',?4,?5 WHERE (${availableDays})>=?5${gate}`,
        uid,
        c.id,
        c.club,
        now,
        cost,
        ...required,
      );
      if (!added) return fail("Thẻ đã có hoặc bạn chưa đủ điều kiện mở thẻ.");
      return "Đã thêm " + c.name + " · " + cardLabel(c) + " vào album.";
    }
    case "task": {
      const s = await getAccount(db, uid, now),
        weekly = b.period === "week",
        id = idOf(b.id),
        task = (weekly ? s.weekly : s.tasks).find((t) => t.id === id);
      if (!task?.done) return fail("Bạn chưa hoàn thành nhiệm vụ này.");
      const key = (weekly ? "week/" + week : "task/" + day) + "/" + id;
      if (
        !(await run(
          "INSERT OR IGNORE INTO cam_entries VALUES(?,?,?,?,?,?)",
          uid,
          key,
          day,
          now,
          task.buns * 100,
          task.xp,
        ))
      )
        return fail("Bạn đã nhận thưởng nhiệm vụ này.");
      return "Đã nhận " + task.buns + " bánh bao và " + task.xp + " EXP.";
    }
    case "saveStudio":
    case "openChest":
      return studioAction(db, uid, b, now, fail);
    case "bidDecor":
      return bidShopCard(db, uid, b.starts, b.item, b.price, now, fail, true);
    case "bidCard":
      return bidShopCard(db, uid, b.starts, b.item, b.price, now, fail);
    case "buyChest":
      return fail("Rương chỉ được tặng miễn phí. Xem rương trong Túi đồ.");
    case "buyCard":
      return fail("Quầy thẻ đã chuyển sang đấu giá. Vui lòng tải lại trang.");
    case "buy": {
      const gear = gearById.get(idOf(b.item));
      if (!gear || gear.price !== 0)
        return fail(
          "Cửa hàng chỉ còn đấu giá. Vật phẩm đã có vẫn nằm trong Túi đồ.",
        );
      const result = await itemGrant(db, uid, gear.id, "Quà cơ bản", now).run();
      if (!result.meta.changes) return fail("Bạn đã sở hữu món này.");
      return "Đã thêm " + gear.name + " vào túi đồ.";
    }
    case "equip": {
      const item = idOf(b.item),
        g = gearById.get(item);
      if (!g) return fail("Vật phẩm không hợp lệ.");
      // Keep the original shop and saved 3D room in sync. Avatar frames
      // are separate from the character and never occupy a room position.
      const remove = b.remove === true;
      const writes = [
        q(
          remove
            ? "DELETE FROM cam_equipped WHERE player=? AND slot=? AND item=?"
            : "INSERT INTO cam_equipped SELECT ?1,?2,?3 WHERE EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?3) ON CONFLICT(player,slot) DO UPDATE SET item=excluded.item",
          uid,
          g.slot,
          item,
        ),
      ];
      const slot = legacySlots[g.slot];
      if (slot)
        writes.push(
          q(
            remove
              ? "UPDATE cam_studios SET layout=json_remove(layout,?2),revision=revision+1 WHERE player=?1 AND slot='active' AND json_extract(layout,?2)=?3"
              : "UPDATE cam_studios SET layout=json_set(layout,?2,?3),revision=revision+1 WHERE player=?1 AND slot='active' AND EXISTS(SELECT 1 FROM cam_items WHERE player=?1 AND item=?3)",
            uid,
            "$." + slot,
            item,
          ),
        );
      const changes = await db.batch(writes);
      if (remove) return "Đã tháo vật phẩm.";
      if (!changes[0].meta.changes)
        return fail("Bạn chưa sở hữu vật phẩm này.");
      return "Đã trang bị " + g.name + ".";
    }
    case "redeem": {
      const pv = await giftPreview(db, uid, b.code, now),
        g = offers[pv.code];
      // This claim and every grant commit together. A nonce identifies only this attempt.
      const nonce = crypto.randomUUID();
      const guard =
        "EXISTS(SELECT 1 FROM cam_redemptions WHERE player=? AND nonce=?)";
      const marker = "gift/" + pv.code;
      const r = await db.batch<Record<string, unknown>>([
        q(
          `INSERT OR IGNORE INTO cam_redemptions(player,code,stamp,day,tickets,nonce)
           SELECT ?1,?2,?3,?4,0,?6 WHERE (SELECT COUNT(*) FROM cam_redemptions WHERE code=?2)<?5`,
          uid,
          pv.code,
          now,
          day,
          g.limit,
          nonce,
        ),
        q(
          "INSERT OR IGNORE INTO cam_entries SELECT ?,?,?,?,?,0 WHERE " + guard,
          uid,
          marker,
          day,
          now,
          g.buns * 100,
          uid,
          nonce,
        ),
        ...g.items.map((id) =>
          itemGrant(db, uid, id, "Mã " + pv.code, now, guard, [uid, nonce]),
        ),
      ]);
      if (!r[0].meta.changes) return fail("Mã đã nhận hoặc đã hết lượt.");
      return "Đã nhận quà từ mã " + pv.code + ".";
    }
    case "pins": {
      const ids = b.cards;
      if (
        !Array.isArray(ids) ||
        ids.length > 5 ||
        ids.some((i) => !cardById.has(i))
      )
        return fail("Chọn tối đa năm thẻ đã sở hữu.");
      const owned = new Set(
        (
          await q("SELECT item FROM cam_items WHERE player=?", uid).all<{
            item: string;
          }>()
        ).results.map((r) => r.item),
      );
      if (ids.some((i) => !owned.has(i)))
        return fail("Bạn chưa sở hữu thẻ này.");
      const unique = [...new Set(ids)];
      await db.batch([
        q(
          "UPDATE cam_members SET pins=? WHERE player=?",
          JSON.stringify(unique),
          uid,
        ),
        q(
          "UPDATE cam_studios SET layout=json_patch(json_remove(layout,'$.card1','$.card2','$.card3','$.card4','$.card5'),?),revision=revision+1 WHERE slot='active' AND player=?",
          JSON.stringify(pinLook(unique)),
          uid,
        ),
      ]);
      return "Đã lưu thẻ trưng bày.";
    }
    case "squad": {
      const ids = b.cards,
        slot = Number(b.slot),
        title = idOf(b.title).trim(),
        formation = idOf(b.formation),
        captain = idOf(b.captain),
        basketball = formation === five;
      if (
        !(basketball ? [4, 5, 6] : [1, 2, 3]).includes(slot) ||
        !title ||
        title.length > 40 ||
        (!basketball && !Object.hasOwn(formations, formation)) ||
        !Array.isArray(ids) ||
        ids.length !== (basketball ? 5 : 16) ||
        !ids.every((x) => typeof x === "string")
      )
        return fail("Đội hình chưa hợp lệ.");
      const owned = new Set(
        (
          await q(
            "SELECT item FROM cam_items WHERE player=? AND kind='card'",
            uid,
          ).all<{ item: string }>()
        ).results.map((r) => r.item),
      );
      const field = ids.filter(Boolean);
      if (
        field.some(
          (i) =>
            !cardById.has(i) ||
            (cardById.get(i)?.collection === nbaSeries) !== basketball,
        )
      )
        return fail("Hãy chọn thẻ đúng môn cho đội hình.");
      if (
        field.some((i) => !owned.has(i)) ||
        new Set(field.map((i) => cardById.get(i)?.name)).size !==
          field.length ||
        (captain && !ids.slice(0, basketball ? 5 : 11).includes(captain))
      )
        return fail(
          "Mỗi cầu thủ chỉ vào sân một lần. Đội trưởng phải có mặt trong đội hình chính.",
        );
      await run(
        "INSERT INTO cam_squads VALUES(?,?,?,?,?,?,?) ON CONFLICT(player,slot) DO UPDATE SET title=excluded.title,formation=excluded.formation,cards=excluded.cards,captain=excluded.captain,updated=excluded.updated",
        uid,
        slot,
        title,
        formation,
        JSON.stringify(ids),
        captain,
        now,
      );
      return "Đã lưu đội hình.";
    }
    case "social": {
      const target = idOf(b.target),
        kind = idOf(b.kind);
      if (!["follow", "room", "squad"].includes(kind))
        return fail("Lựa chọn không hợp lệ.");
      const other = await q(
        "SELECT player FROM cam_members WHERE public_id=? AND visible=1 AND player<>?",
        target,
        uid,
      ).first<string>("player");
      if (!other) return fail("Hồ sơ này không khả dụng.");
      if (b.on === true)
        await run(
          "INSERT OR IGNORE INTO cam_social VALUES(?,?,?,?)",
          uid,
          other,
          kind,
          now,
        );
      else
        await run(
          "DELETE FROM cam_social WHERE player=? AND target=? AND kind=?",
          uid,
          other,
          kind,
        );
      return "Đã cập nhật.";
    }
    default:
      return fail("Thao tác chưa được hỗ trợ.");
  }
}
