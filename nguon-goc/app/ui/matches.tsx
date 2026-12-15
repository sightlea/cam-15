"use client";
import { useEffect, useState, useCallback } from "react";
import {
  Clock3,
  RefreshCw,
  Gift,
  Trophy,
  PackageOpen,
  Check,
  Equal,
  LoaderCircle,
} from "lucide-react";
import { localCrests } from "../../lib/crests";
import { leagues, type Fixture, type Side } from "../../lib/football";
import { useCam, PageTitle, Empty, Login, LinkTo, getJson } from "./context";
type Feed = { league: string; refreshed: number; delayed: boolean };
type Schedule = { matches: Fixture[]; feeds: Feed[] };
const date = (n: number, opts: Intl.DateTimeFormatOptions) =>
  new Date(n).toLocaleString("vi-VN", {
    ...opts,
    timeZone: "Asia/Ho_Chi_Minh",
  });
const stringDay = (n: number) => date(n, { day: "2-digit", month: "2-digit" });
const clock = (n: number) => date(n, { hour: "2-digit", minute: "2-digit" });
const states = {
  scheduled: "Sắp diễn ra",
  live: "Đang thi đấu",
  final: "Kết thúc",
  postponed: "Tạm hoãn",
  cancelled: "Đã hủy",
};
const side = (m: Fixture, c: Side) => (c === "draw" ? "Hòa" : m[c]);
function Crest({ name, url }: { name: string; url: string | null }) {
  const [failed, setFailed] = useState(false);
  const cached = Object.hasOwn(localCrests, name) ? localCrests[name] : null;
  const src = cached
    ? "/crests/" + cached + ".webp"
    : url?.startsWith("https://")
      ? url
      : null;
  const short = name
    .split(/\s+/)
    .filter((word) => word.length > 1)
    .slice(0, 3)
    .map((w) => w[0])
    .join("")
    .toUpperCase();
  return (
    <span className="crest" aria-hidden="true">
      {src && !failed ? (
        <img
          src={src}
          loading="lazy"
          width="52"
          height="52"
          referrerPolicy="no-referrer"
          alt=""
          onError={() => setFailed(true)}
        />
      ) : (
        <b>{short || name.slice(0, 2)}</b>
      )}
    </span>
  );
}
export function Matches() {
  const ctx = useCam(),
    a = ctx.account,
    [data, setData] = useState<Schedule | null>(null),
    [err, setErr] = useState(""),
    [refreshing, setRefreshing] = useState(false),
    [tab, setTab] = useState("upcoming"),
    [league, setLeague] = useState("all"),
    [when, setWhen] = useState("all"),
    [sport, setSport] = useState("all"),
    [pending, setPending] = useState<{ id: string; choice: Side } | null>(null),
    [now, setNow] = useState(Date.now());
  const refresh = useCallback(
    async (signal?: AbortSignal, force = false) => {
      try {
        const cache = await getJson<Schedule>("/api/football", signal);
        setData(cache);
        setErr("");
        if (
          force ||
          cache.feeds.some(
            (f) =>
              f.delayed ||
              !f.refreshed ||
              Date.now() - f.refreshed > 25 * 60000,
          )
        ) {
          setRefreshing(true);
          await getJson("/api/football/refresh", signal);
          setData(await getJson<Schedule>("/api/football", signal));
        }
        if (!signal?.aborted && a?.id) await ctx.reload();
      } catch (e) {
        if (!signal?.aborted)
          setErr("Chưa thể cập nhật lịch. Bạn có thể thử tải lại.");
      } finally {
        if (!signal?.aborted) setRefreshing(false);
      }
    },
    [a?.id, ctx.reload],
  );
  useEffect(() => {
    const abort = new AbortController();
    void refresh(abort.signal);
    const timer = setInterval(() => setNow(Date.now()), 1000);
    const sync = setInterval(() => {
      void refresh(abort.signal);
    }, 5 * 60000);
    return () => {
      abort.abort();
      clearInterval(timer);
      clearInterval(sync);
    };
  }, [refresh, a?.id]);
  const wonChests = new Map(
    a?.studio.chests
      .filter((c) => c.code.startsWith("match/"))
      .map((c) => [c.code, c]),
  );
  const from = tab === "history" ? (a?.picks ?? []) : (data?.matches ?? []);
  const available = from.filter(
    (m) =>
      (sport === "all" || (m.league === "nba") === (sport === "nba")) &&
      (league === "all" || m.league === league) &&
      (tab === "upcoming"
        ? m.status === "scheduled" && m.kickoff > now
        : tab === "results"
          ? m.status !== "scheduled"
          : true),
  );
  const list = available
    .filter((m) => when === "all" || stringDay(m.kickoff) === when)
    .sort((x, y) =>
      tab === "upcoming" ? x.kickoff - y.kickoff : y.kickoff - x.kickoff,
    );
  const delayed =
    data?.feeds.filter(
      (f) =>
        (league === "all" || f.league === league) &&
        (sport === "all" || (f.league === "nba") === (sport === "nba")) &&
        (f.delayed || !f.refreshed),
    ) ?? [];
  async function choose(m: Fixture, choice: Side) {
    if (
      pending ||
      ctx.busy ||
      !ctx.requireUser() ||
      !a ||
      a.picks.some((p) => p.id === m.id)
    )
      return;
    if (m.kickoff <= Date.now()) {
      ctx.toast("Trận đã bắt đầu. Hãy chọn trận khác.");
      setNow(Date.now());
      return;
    }
    setPending({ id: m.id, choice });
    try {
      if (!(await ctx.act({ action: "pick", fixture: m.id, choice }, true)))
        await ctx.reload();
    } finally {
      setPending(null);
    }
  }
  return (
    <>
      <PageTitle kicker="Trung tâm thể thao" title="Cảm. bóng">
        Dự đoán miễn phí, không giới hạn số trận. Chạm vào đội hoặc ô Hòa để
        lưu. Mỗi trận chỉ được chọn một lần trước giờ thi đấu.
      </PageTitle>
      <div className="callout matchallowance">
        <div>
          <h3>
            <Gift size={20} />
            Đúng một trận, nhận một rương
          </h3>
          <p>
            Tất cả các giải đều tặng 1 rương vật phẩm khi bạn dự đoán đúng. Trận
            có nhãn Pack ở EPL, La Liga, C1 và NBA tặng thêm 1 pack mùa 2026/27
            của giải đó. Quà tự vào Túi đồ khi có kết quả chính thức.
          </p>
        </div>
        {!a ? (
          <Login />
        ) : (
          <LinkTo p="bag" args={{ muc: "ruong" }} className="btn outline">
            <PackageOpen size={16} /> Rương của tôi
          </LinkTo>
        )}
      </div>
      {a && (
        <div className="match-record">
          <div>
            <b>
              {a.stats.correct}/{a.stats.settled}
            </b>
            <small>Đoán đúng</small>
          </div>
          <div>
            <b>{a.stats.current}</b>
            <small>Chuỗi đúng</small>
          </div>
          <div>
            <b>{a.stats.best}</b>
            <small>Kỷ lục</small>
          </div>
          <LinkTo p="rank" args={{ muc: "cam" }} className="textlink">
            <Trophy size={16} /> Xếp hạng
          </LinkTo>
        </div>
      )}
      <div className="tabs matchtabs">
        {[
          ["upcoming", "Sắp diễn ra"],
          ["results", "Tỷ số"],
          ["history", "Đã chọn"],
        ].map(([k, v]) => (
          <button
            key={k}
            aria-pressed={tab === k}
            className={tab === k ? "sel" : ""}
            onClick={() => {
              setTab(k);
              setWhen("all");
            }}
          >
            {v}
          </button>
        ))}
      </div>
      <div className="filters matchfilters">
        <select
          aria-label="Bộ môn"
          value={sport}
          onChange={(e) => {
            setSport(e.target.value);
            setLeague("all");
            setWhen("all");
          }}
        >
          <option value="all">Mọi bộ môn</option>
          <option value="football">Bóng đá</option>
          <option value="nba">Bóng rổ</option>
        </select>
        <select
          value={league}
          aria-label="Giải đấu"
          onChange={(e) => {
            setLeague(e.target.value);
            setWhen("all");
          }}
        >
          <option value="all">Mọi giải đấu</option>
          {Object.entries(leagues)
            .filter(
              ([id]) => sport === "all" || (id === "nba") === (sport === "nba"),
            )
            .map(([id, v]) => (
              <option value={id} key={id}>
                {v.name}
              </option>
            ))}
        </select>
        <select
          aria-label="Ngày thi đấu"
          value={when}
          onChange={(e) => setWhen(e.target.value)}
        >
          <option value="all">Mọi ngày</option>
          {[...new Set(available.map((m) => stringDay(m.kickoff)))].map((d) => (
            <option key={d}>{d}</option>
          ))}
        </select>
        <button
          className="btn outline"
          disabled={refreshing}
          onClick={() => refresh(undefined, true)}
        >
          <RefreshCw size={15} />
          {refreshing ? "Đang cập nhật…" : "Cập nhật lịch"}
        </button>
      </div>
      {err && (
        <p className="error" role="status">
          {err}
        </p>
      )}
      {!!delayed.length && !refreshing && (
        <p className="note">
          Đang chờ nguồn lịch của{" "}
          {delayed
            .map((d) => leagues[d.league as keyof typeof leagues]?.name)
            .join(", ")}
          . Các trận đã đồng bộ vẫn được giữ.
        </p>
      )}
      {!data && tab !== "history" && !err ? (
        <p className="muted">Đang tải lịch thi đấu…</p>
      ) : !list.length ? (
        <Empty
          text={
            tab === "history"
              ? "Chưa có lượt Cảm trong bộ lọc này."
              : "Chưa có trận trong khoảng thời gian đã chọn."
          }
        />
      ) : (
        <div className="matchgrid">
          {list.map((m) => {
            const pick = a?.picks.find((p) => p.id === m.id),
              pendingHere = pending?.id === m.id,
              selected = pick?.choice ?? (pendingHere ? pending?.choice : null),
              until = Math.max(0, Math.ceil((m.kickoff - now) / 1000)),
              soon = m.status === "scheduled" && m.kickoff > now,
              nba = m.league === "nba",
              packLabel = (
                {
                  epl: "EPL",
                  laliga: "La Liga",
                  c1: "C1",
                  nba: "NBA",
                } as Record<string, string>
              )[m.league],
              eligible =
                !!packLabel &&
                (pick ? !!pick.packSeries : soon || m.status === "live"),
              rewarded = !!pick?.awarded,
              earned = wonChests.get("match/" + m.id),
              options: Side[] = nba
                ? ["home", "away"]
                : ["home", "draw", "away"];
            const timeLeft =
              (until >= 86400 ? Math.floor(until / 86400) + " ngày " : "") +
              Math.floor((until % 86400) / 3600) +
              "h " +
              Math.floor((until % 3600) / 60) +
              "m " +
              (until % 60) +
              "s";
            const locked = !soon || !!selected || ctx.busy || !!pending;
            return (
              <section
                className={"matchbox" + (selected ? " has-pick" : "")}
                key={m.id}
                aria-label={m.home + " gặp " + m.away}
              >
                <div className="row between">
                  <div className="match-tags">
                    <span>{nba ? "Bóng rổ" : "Bóng đá"}</span>
                    <strong title={leagues[m.league]?.name}>
                      {packLabel || leagues[m.league]?.name}
                    </strong>
                    {(soon || m.status === "live" || earned) && (
                      <span
                        className="chest-flag"
                        title="Dự đoán đúng nhận 1 rương miễn phí"
                      >
                        <PackageOpen size={14} />
                        Rương
                      </span>
                    )}
                    {eligible && (
                      <span
                        className="pack-flag"
                        title={"Pack " + packLabel + " 2026/27"}
                      >
                        <Gift size={14} />
                        Pack
                      </span>
                    )}
                  </div>
                  <small>
                    {stringDay(m.kickoff)} · {clock(m.kickoff)}
                  </small>
                </div>
                <div
                  className={"pickgrid" + (nba ? " basketball" : "")}
                  role="group"
                  aria-label={"Dự đoán " + m.home + " gặp " + m.away}
                >
                  {options.map((c) => {
                    const active = selected === c;
                    const name = side(m, c);
                    return (
                      <button
                        key={c}
                        type="button"
                        className={
                          "pickoption" +
                          (active ? " chosen" : "") +
                          (c === "draw" ? " draw" : "")
                        }
                        disabled={locked}
                        aria-pressed={active}
                        aria-label={
                          (active
                            ? pendingHere
                              ? "Đang lưu "
                              : "Đã chọn "
                            : "") + name
                        }
                        onClick={() => void choose(m, c)}
                      >
                        {active && (
                          <span className="pickcheck">
                            {pendingHere ? (
                              <LoaderCircle size={14} />
                            ) : (
                              <Check size={15} strokeWidth={3.5} />
                            )}
                          </span>
                        )}
                        {c === "draw" ? (
                          <span className="crest" aria-hidden="true">
                            <Equal size={24} strokeWidth={2.6} />
                          </span>
                        ) : (
                          <Crest
                            key={
                              m[c] + m[c === "home" ? "homeLogo" : "awayLogo"]
                            }
                            name={name}
                            url={m[c === "home" ? "homeLogo" : "awayLogo"]}
                          />
                        )}
                        <strong
                          className={
                            name.split(/\s+/).some((word) => word.length > 13)
                              ? "long-team"
                              : undefined
                          }
                        >
                          {name}
                        </strong>
                      </button>
                    );
                  })}
                </div>
                <div className="matchfoot">
                  <small>
                    {soon ? (
                      <>
                        <Clock3 size={14} />
                        {timeLeft}
                      </>
                    ) : (
                      <>
                        {states[m.status]}
                        {m.homeScore != null && m.awayScore != null ? (
                          <b>
                            {m.homeScore} – {m.awayScore}
                          </b>
                        ) : null}
                      </>
                    )}
                  </small>
                  <span role="status" className={selected ? "pickstatus" : ""}>
                    {pendingHere
                      ? "Đang lưu…"
                      : pick
                        ? (m.status === "final" && m.outcome
                            ? pick.choice === m.outcome
                              ? "Đúng · "
                              : "Sai · "
                            : "Đã chọn · ") + side(m, pick.choice)
                        : soon
                          ? "Miễn phí"
                          : m.outcome
                            ? side(m, m.outcome)
                            : ""}
                  </span>
                </div>
                {(earned || rewarded) && (
                  <div className="match-receipts">
                    {earned && (
                      <LinkTo
                        p="bag"
                        args={{ muc: "ruong", code: earned.code }}
                        className="match-prize"
                      >
                        <PackageOpen size={16} />
                        {earned.opened ? "Xem quà đã mở" : "Mở rương đã nhận"}
                      </LinkTo>
                    )}
                    {rewarded && (
                      <LinkTo
                        p="bag"
                        args={{ muc: "pack" }}
                        className="match-prize"
                      >
                        <Gift size={16} />
                        Đã nhận 1 pack {packLabel} 2026/27
                      </LinkTo>
                    )}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      )}
      <p className="note matchrules">
        Bóng đá tính 90 phút và bù giờ. NBA tính cả hiệp phụ. Tất cả trận đã có
        kết quả đều được tính vào thành tích. Trận bị hoãn hoặc hủy không làm
        đứt chuỗi.
      </p>
    </>
  );
}
