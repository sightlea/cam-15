"use client";
import { useEffect, useState } from "react";
import type { publicFan, people, RankRow } from "../../lib/community";
import { Heart, Trophy, Users, Search, Star } from "lucide-react";
import {
  CardButton,
  ClubBadge,
  Empty,
  LinkTo,
  PageTitle,
  Section,
  cardOf,
  clubOf,
  getJson,
  useCam,
} from "./context";
import { Portrait } from "./avatar";
import { FanRoom } from "./member";
import { Pitch } from "./squad";
const metrics = {
  cards: "Thẻ sưu tầm",
  albums: "Album hoàn chỉnh",
  quiz: "Kiến thức",
  right: "Trận đúng",
  streak: "Chuỗi đúng dài nhất",
  accuracy: "Độ chính xác",
  xp: "Kinh nghiệm",
  room: "Fan Room",
  squad: "Đội hình",
};
export function Ranking() {
  const ctx = useCam(),
    [metric, setMetric] = useState(
      ctx.query.get("muc") === "cam" ? "right" : "cards",
    ),
    [period, setPeriod] = useState("all"),
    [rows, setRows] = useState<RankRow[] | null>(null),
    [err, setErr] = useState(false),
    [retry, setRetry] = useState(0);
  useEffect(() => {
    const c = new AbortController();
    setRows(null);
    setErr(false);
    getJson<{ rows: RankRow[] }>(
      "/api/cam?scope=rank&metric=" + metric + "&period=" + period,
      c.signal,
    )
      .then((d) => setRows(d.rows))
      .catch(() => {
        if (!c.signal.aborted) setErr(true);
      });
    return () => c.abort();
  }, [metric, period, retry]);
  return (
    <>
      <PageTitle kicker="Mùa khai mạc" title="Bảng xếp hạng">
        Thành tích được tính từ ngày Cảm. mở cửa. Người chơi bằng điểm cùng giữ
        một hạng.
      </PageTitle>
      <div className="filters">
        <label>
          Thành tích
          <select value={metric} onChange={(e) => setMetric(e.target.value)}>
            {Object.entries(metrics).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
        <label>
          Khoảng thời gian
          <select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {[
              ["all", "Từ khi ra mắt"],
              ["today", "Hôm nay"],
              ["week", "Tuần này"],
              ["month", "Tháng này"],
              ["season", "Mùa giải này"],
            ].map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </select>
        </label>
      </div>
      {metric === "albums" && (
        <p className="note">
          Mỗi bộ đủ thẻ của một CLB trong một mùa giải được tính một lần. Ví dụ,
          Arsenal có ba bộ riêng ở EPL 2023/24, C1 2026/27 và EPL 2026/27.
        </p>
      )}
      {metric === "streak" && (
        <p className="note">
          Kỷ lục số trận đoán đúng liên tiếp trong khoảng thời gian đã chọn, xếp
          theo giờ thi đấu. Trận hoãn hoặc hủy không làm đứt chuỗi.
        </p>
      )}
      {metric === "accuracy" && (
        <p className="note">
          Cần tối thiểu 5 trận đã có kết quả trong khoảng thời gian đang xem.
        </p>
      )}
      {err ? (
        <Empty text="Chưa tải được bảng xếp hạng.">
          <button className="btn outline" onClick={() => setRetry(retry + 1)}>
            Tải lại
          </button>
        </Empty>
      ) : rows === null ? (
        <p>Đang tải bảng…</p>
      ) : rows.length ? (
        <div className="ranktable">
          <div className="rankrow rankheader">
            <span>Hạng</span>
            <span>Cổ động viên</span>
            <span>Thành tích</span>
          </div>
          {rows.map((r) => (
            <div
              className={"rankrow " + (ctx.account?.id === r.id ? "isme" : "")}
              key={r.id}
            >
              <strong>{String(r.rank).padStart(2, "0")}</strong>
              <span>
                {r.visible ? (
                  <LinkTo p="community" args={{ id: r.id }}>
                    {r.name}
                  </LinkTo>
                ) : (
                  r.name
                )}
                {ctx.account?.id === r.id ? " · bạn" : ""}
              </span>
              <b>
                {r.score}
                {metric === "accuracy" ? "%" : ""}
              </b>
            </div>
          ))}
        </div>
      ) : (
        <Empty text="Chưa có thành tích đủ điều kiện trong bảng này.">
          <LinkTo
            p={
              metric === "right" || metric === "accuracy"
                ? "matches"
                : "journey"
            }
            className="btn outline"
          >
            Khám phá hoạt động
          </LinkTo>
        </Empty>
      )}
    </>
  );
}
type Fan = NonNullable<Awaited<ReturnType<typeof publicFan>>>;
type People = Awaited<ReturnType<typeof people>>;
export function Community() {
  const ctx = useCam(),
    id = ctx.query.get("id") ?? "",
    [list, setList] = useState<People>([]),
    [fan, setFan] = useState<Fan | null>(null),
    [pending, setPending] = useState(true),
    [err, setErr] = useState(""),
    [query, setQuery] = useState(""),
    [only, setOnly] = useState("all"),
    [ver, setVer] = useState(0);
  useEffect(() => {
    const ac = new AbortController();
    setPending(true);
    setErr("");
    setFan(null);
    const timer = setTimeout(() => {
      (id
        ? getJson<{ fan: Fan }>(
            "/api/cam?scope=fan&id=" + encodeURIComponent(id),
            ac.signal,
          ).then((d) => setFan(d.fan))
        : getJson<{ rows: People }>(
            "/api/cam?scope=people&q=" + encodeURIComponent(query),
            ac.signal,
          ).then((d) => setList(d.rows))
      )
        .catch(() => {
          if (!ac.signal.aborted)
            setErr("Hồ sơ không khả dụng hoặc kết nối bị gián đoạn.");
        })
        .finally(() => {
          if (!ac.signal.aborted) setPending(false);
        });
    }, 100);
    return () => {
      clearTimeout(timer);
      ac.abort();
    };
  }, [id, query, ver]);
  async function react(target: string, kind: string, on: boolean) {
    if (await ctx.act({ action: "social", target, kind, on }, true))
      setVer((v) => v + 1);
  }
  if (id)
    return (
      <>
        <LinkTo p="community" className="textlink">
          Danh sách cổ động viên
        </LinkTo>
        <PageTitle
          kicker="Hồ sơ công khai"
          title={fan?.name ?? "Phòng cổ động viên"}
        />
        {pending ? (
          <p>Đang tải hồ sơ…</p>
        ) : err || !fan ? (
          <Empty text={err || "Hồ sơ riêng tư."} />
        ) : (
          <>
            <div className="callout public-head">
              <Portrait fan={fan} />
              <div>
                <strong>
                  {fan.favorite
                    ? clubOf(fan.favorite).name
                    : "Cổ động viên thể thao"}
                </strong>
                <p>{fan.albums.reduce((n, r) => n + r.n, 0)} thẻ trong album</p>
              </div>
              {ctx.account?.id !== id && (
                <button
                  className="btn outline"
                  disabled={ctx.busy}
                  onClick={() =>
                    react(
                      id,
                      "follow",
                      !fan.reactions.find((r) => r.kind === "follow")?.mine,
                    )
                  }
                >
                  {fan.reactions.find((r) => r.kind === "follow")?.mine
                    ? "Bỏ theo dõi"
                    : "Theo dõi"}
                </button>
              )}
            </div>
            <Section
              title="Fan Room"
              action={
                <button
                  className="btn outline small"
                  disabled={ctx.busy || ctx.account?.id === id}
                  onClick={() =>
                    react(
                      id,
                      "room",
                      !fan.reactions.find((r) => r.kind === "room")?.mine,
                    )
                  }
                >
                  <Heart size={15} />
                  {fan.reactions.find((r) => r.kind === "room")?.n ?? 0}
                </button>
              }
            >
              <FanRoom
                equipment={fan.equipped}
                pins={fan.pins}
                look={fan.room}
              />
            </Section>
            {fan.pins.length > 0 && (
              <Section title="Thẻ ghim">
                <div className="cardgrid pins">
                  {fan.pins.map(
                    (p) =>
                      cardOf(p) && (
                        <CardButton key={p} c={cardOf(p)!} personal={false} />
                      ),
                  )}
                </div>
              </Section>
            )}
            {fan.squad && (
              <Section
                title={fan.squad.title}
                action={
                  <button
                    className="btn outline small"
                    disabled={ctx.busy || ctx.account?.id === id}
                    onClick={() =>
                      react(
                        id,
                        "squad",
                        !fan.reactions.find((r) => r.kind === "squad")?.mine,
                      )
                    }
                  >
                    <Heart size={15} />
                    {fan.reactions.find((r) => r.kind === "squad")?.n ?? 0}
                  </button>
                }
              >
                <Pitch
                  ids={fan.squad.cards}
                  formation={fan.squad.formation}
                  captain={fan.squad.captain}
                />
              </Section>
            )}
          </>
        )}
      </>
    );
  const show = list.filter(
    (x) =>
      only === "all" ||
      (only === "following" ? x.following : x.following && x.followsMe),
  );
  return (
    <>
      <PageTitle kicker="Khán đài" title="Cộng đồng Cảm.">
        Ghé Fan Room, xem đội hình và theo dõi bộ sưu tập của những cổ động viên
        có hồ sơ công khai.
      </PageTitle>
      <div className="filters">
        <label className="search">
          <Search size={17} />
          <input
            placeholder="Tìm theo biệt danh…"
            aria-label="Tìm cổ động viên"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </label>
        <select
          value={only}
          aria-label="Lọc thành viên"
          onChange={(e) => setOnly(e.target.value)}
        >
          <option value="all">Tất cả</option>
          <option value="following">Đang theo dõi</option>
          <option value="mutual">Bạn bè theo dõi nhau</option>
        </select>
      </div>
      {pending ? (
        <p>Đang tải hồ sơ…</p>
      ) : err ? (
        <Empty text={err}>
          <button className="btn outline" onClick={() => setVer(ver + 1)}>
            Tải lại
          </button>
        </Empty>
      ) : show.length ? (
        <div className="clubrow">
          {show.map((r) => (
            <LinkTo
              p="community"
              args={{ id: r.id }}
              className="clubtile"
              key={r.id}
            >
              {r.favorite ? <ClubBadge id={r.favorite} /> : <Users />}
              <strong>{r.name}</strong>
              <small>{r.cards} thẻ</small>
            </LinkTo>
          ))}
        </div>
      ) : (
        <Empty text="Chưa có hồ sơ công khai phù hợp.">
          <LinkTo p="profile" className="btn outline">
            Quản lý hồ sơ của bạn
          </LinkTo>
        </Empty>
      )}
    </>
  );
}
