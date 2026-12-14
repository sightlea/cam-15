"use client";
import { useState, useRef, useEffect } from "react";
import {
  boxColors,
  boxDetails,
  boxNames,
  metals,
  rarities,
  type Chest,
  labels,
  piece,
  wear,
  type Piece,
  chestRates,
  searchKey,
  designs,
  edition,
  teams,
  leagues,
} from "../../../lib/fan";
import { LinkTo, Login, useCam, Modal } from "../context";
import { Stage } from "./stage";
import {
  aliases,
  caseThumb,
  colorVar,
  Frame,
  Rack,
  mine,
  Detail,
} from "./rack";

function audioFx() {
  try {
    const ac = new AudioContext();
    for (const [freq, when, dur] of [
      [160, 0, 0.16],
      [210, 0.16, 0.13],
      [310, 0.43, 0.34],
      [523, 0.66, 0.5],
      [659, 0.8, 0.4],
      [784, 0.94, 0.7],
    ]) {
      const osc = ac.createOscillator(),
        gain = ac.createGain(),
        t = ac.currentTime + when;
      osc.frequency.value = freq;
      osc.type = when < 0.4 ? "triangle" : "sine";
      gain.gain.setValueAtTime(0.00001, t);
      gain.gain.exponentialRampToValueAtTime(0.06, t + 0.009);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(t);
      osc.stop(t + dur);
    }
    setTimeout(() => void ac.close(), 2400);
  } catch {}
}
function Chances() {
  return (
    <details className="fr-help fr-odds">
      <summary>Xem tỷ lệ vật phẩm trong rương miễn phí</summary>
      <div className="fr-rate-list">
        {chestRates.map((weight, i) => (
          <div key={rarities[i]} style={colorVar(metals[i])}>
            <span>{rarities[i]}</span>
            <strong>
              {(weight / 100).toLocaleString("vi-VN", {
                maximumFractionDigits: 2,
              })}
              %
            </strong>
          </div>
        ))}
      </div>
      <p>
        Mỗi rương mới có 1 món. Mọi loại rương dùng chung tỷ lệ cấp độ. Trong
        cùng nhóm đồ, mẫu của các đội được yêu thích xuất hiện ít hơn. Có thể
        nhận trùng món.
      </p>
      <p>
        Quà 1.5 đã được chọn sẵn trước lần chỉnh này và các đơn cũ vẫn giữ
        nguyên vật phẩm.
      </p>
    </details>
  );
}

function Reveal({
  ch,
  close,
  source,
}: {
  ch: Chest;
  close: () => void;
  source: string;
}) {
  const ctx = useCam();
  const [phase, P] = useState(ch.opened ? 2 : 0),
    [sound, S] = useState(true),
    [busy, B] = useState(false);
  const timer = useRef(0);
  const oldOrder = ch.code.startsWith("order/");
  const p = (phase === 2 || oldOrder) && ch.item ? piece(ch.item) : undefined;
  useEffect(() => {
    if (phase === 0) void import("./engine").catch(() => {});
    if (phase === 1) timer.current = window.setTimeout(() => P(2), 1530);
    return () => clearTimeout(timer.current);
  }, [phase]);
  async function open() {
    if (busy || ctx.busy || phase !== 0) return;
    if (ch.opened) {
      P(2);
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    B(true);
    const ok = await ctx.act({ action: "openChest", code: ch.code }, true);
    B(false);
    if (!ok) {
      close();
      void ctx.reload();
      return;
    }
    if (!reduced && sound) audioFx();
    P(reduced ? 2 : 1);
  }
  const count = p
    ? (ctx.account?.owned.find((o) => o.item === p.id)?.copies ?? 0)
    : 0;
  return (
    <Modal
      title={phase === 2 ? "Vật phẩm trong kho" : boxNames[ch.box]}
      close={close}
    >
      <div
        className={"fr-reveal r" + phase}
        style={colorVar(phase === 2 && p ? metals[p.tier] : boxColors[ch.box])}
      >
        {phase === 0 ? (
          <button
            className="fr-unseal"
            onClick={open}
            disabled={busy || ctx.busy}
          >
            <img src={caseThumb(ch.box)} alt="Chạm để mở rương" />
          </button>
        ) : phase === 1 ? (
          <>
            <Stage mode="case" look={{}} box={ch.box} />
            <div className="fr-flash" />
          </>
        ) : p ? (
          <div className="fr-celebrate">
            <Frame p={p} />
          </div>
        ) : (
          <p role="status">Đang cập nhật kho…</p>
        )}
      </div>
      <div className="fr-openline" aria-live="polite">
        {p ? (
          <>
            <h3>{p.name}</h3>
            <p>
              {rarities[p.tier]} · {labels[p.kind]}
              {count > 0 ? " · Đã có " + count + " bản" : ""}
            </p>
          </>
        ) : (
          <>
            <h3>{phase === 1 ? "Đang mở rương…" : source}</h3>
            <p>{boxDetails[ch.box]}</p>
          </>
        )}
      </div>
      {phase === 0 ? (
        <>
          <button
            className="btn coral full"
            onClick={open}
            disabled={busy || ctx.busy}
          >
            {busy ? "Đang nhận…" : ch.opened ? "Xem vật phẩm" : "Mở rương"}
          </button>
          <label className="fr-sound">
            <input
              type="checkbox"
              checked={sound}
              onChange={(e) => S(e.target.checked)}
            />{" "}
            Âm thanh mở rương
          </label>
          {!oldOrder &&
            (ch.assigned ? (
              <p className="note">
                Rương quà 1.5 đã có sẵn vật phẩm từ ngày nhận.
              </p>
            ) : (
              <Chances />
            ))}
        </>
      ) : phase === 1 ? (
        <button className="btn outline full" onClick={() => P(2)}>
          Bỏ qua hiệu ứng
        </button>
      ) : (
        <div className="fr-action">
          <button className="btn outline" onClick={close}>
            Về túi đồ
          </button>
          {p && (
            <LinkTo
              className="btn coral"
              p="studio"
              args={{ item: p.id }}
              onClick={close}
            >
              {wear.includes(p.kind) ? "Mặc thử ngay" : "Đặt vào phòng"}
            </LinkTo>
          )}
        </div>
      )}
    </Modal>
  );
}

export function ChestBag() {
  const { account: a, query, toast } = useCam(),
    all = a?.studio.chests ?? [];
  const [b, B] = useState(""),
    [done, D] = useState(false),
    [code, C] = useState<string | null>(() => query.get("code")),
    [q, Q] = useState(""),
    [origin, O] = useState("");
  const selected = all.find((c) => c.code === code);
  const picks = new Map(a?.picks.map((m) => ["match/" + m.id, m]));
  const from = (c: Chest) =>
    c.code.startsWith("match/")
      ? "Cảm. bóng"
      : c.code.startsWith("gift15/")
        ? "Quà 1.5"
        : "Đơn cũ";
  const source = (c: Chest) => {
    const match = picks.get(c.code);
    return match ? match.home + " – " + match.away : from(c);
  };
  const rows = all.filter((c) => {
    const p = piece(c.item ?? undefined);
    const text = searchKey(
      [
        boxNames[c.box],
        source(c),
        from(c),
        p?.name,
        p ? rarities[p.tier] : "",
      ].join(" "),
    );
    return (
      !!c.opened === done &&
      (!b || String(c.box) === b) &&
      (!origin || origin === from(c)) &&
      q.split(/\s+/).every((v) => text.includes(searchKey(v)))
    );
  });
  const waiting = all.filter((v) => !v.opened).length;
  return (
    <>
      <div className="fr-boxintro fr-free-intro" style={colorVar("#214f89")}>
        <img src={caseThumb(4)} alt="" />
        <div>
          <h2>Rương Cảm. bóng</h2>
          <p>
            Mỗi trận dự đoán đúng tặng 1 rương miễn phí. Trận có nhãn Pack tặng
            thêm 1 pack cầu thủ. Mở rương để xem vật phẩm.
          </p>
          <LinkTo p="matches" className="fr-return">
            Xem lịch Cảm. bóng
          </LinkTo>
        </div>
      </div>
      <Chances />
      {!a ? (
        <div className="fr-empty">
          <p>Đăng nhập để nhận 8 rương chào mừng, mỗi loại một rương.</p>
          <Login />
        </div>
      ) : (
        <>
          <div className="fr-section">
            <h2>Rương của tôi</h2>
            <div className="fr-action">
              <button className={done ? "" : "sel"} onClick={() => D(false)}>
                Chưa mở · {waiting}
              </button>
              <button className={done ? "sel" : ""} onClick={() => D(true)}>
                Đã mở · {all.length - waiting}
              </button>
            </div>
          </div>
          <div className="fr-selects">
            <input
              type="search"
              placeholder={
                done ? "Tìm rương, trận, vật phẩm…" : "Tìm rương hoặc tên đội…"
              }
              aria-label="Tìm rương"
              value={q}
              onChange={(e) => Q(e.target.value)}
            />
            <select
              value={b}
              aria-label="Loại rương"
              onChange={(e) => B(e.target.value)}
            >
              <option value="">Mọi loại rương</option>
              {boxNames.map((v, i) => (
                <option value={i} key={v}>
                  {v}
                </option>
              ))}
            </select>
            <select
              value={origin}
              aria-label="Nguồn rương"
              onChange={(e) => O(e.target.value)}
            >
              <option value="">Mọi nguồn</option>
              <option>Cảm. bóng</option>
              <option>Quà 1.5</option>
              {all.some((c) => from(c) === "Đơn cũ") && <option>Đơn cũ</option>}
            </select>
          </div>
          <div className="fr-boxes">
            {rows.map((c) => {
              const p = piece(c.item ?? undefined);
              const match = picks.get(c.code);
              return (
                <button
                  key={c.code}
                  className="fr-box"
                  style={colorVar(boxColors[c.box])}
                  onClick={() => {
                    toast("");
                    C(c.code);
                  }}
                >
                  <div className="fr-lid">
                    <img src={caseThumb(c.box)} loading="lazy" alt="" />
                    <em>{from(c)}</em>
                  </div>
                  <div>
                    <strong>{boxNames[c.box]}</strong>
                    {match && (
                      <small>
                        {new Date(match.kickoff).toLocaleDateString("vi-VN", {
                          timeZone: "Asia/Ho_Chi_Minh",
                        })}{" "}
                        · {source(c)}
                      </small>
                    )}
                    <span>
                      {p
                        ? p.name + " · " + rarities[p.tier]
                        : boxDetails[c.box]}
                    </span>
                    <b>{done ? "Xem lại" : "Mở rương"}</b>
                  </div>
                </button>
              );
            })}
          </div>
          {!rows.length && (
            <div className="fr-empty">
              {q || b || origin ? (
                <>
                  Không có rương khớp bộ lọc.{" "}
                  <button
                    className="textlink"
                    onClick={() => {
                      Q("");
                      B("");
                      O("");
                    }}
                  >
                    Xóa lọc
                  </button>
                </>
              ) : done ? (
                "Bạn chưa mở rương nào."
              ) : (
                <>
                  Bạn đã mở hết rương.{" "}
                  <LinkTo p="matches" className="textlink">
                    Xem lịch đấu
                  </LinkTo>
                </>
              )}
            </div>
          )}
          {selected && (
            <Reveal
              key={selected.code}
              ch={selected}
              close={() => C(null)}
              source={source(selected)}
            />
          )}
        </>
      )}
    </>
  );
}

export function GoodsBag({ decor = false }: { decor?: boolean }) {
  const ctx = useCam(),
    a = ctx.account;
  const [p, P] = useState<Piece | null>(null);
  const all = mine(a?.owned ?? []).filter(
    (x) => wear.includes(x.kind) !== decor,
  );
  return (
    <>
      <div className="fr-section">
        <h2>{decor ? "Đồ trang trí" : "Tủ đồ"}</h2>
        <LinkTo
          p="studio"
          args={{ mode: decor ? "room" : "wear" }}
          className="btn primary"
        >
          {decor ? "Trang trí phòng" : "Phối đồ 3D"}
        </LinkTo>
      </div>
      <Rack
        key={String(decor)}
        items={all}
        select={(v) => {
          ctx.toast("");
          P(v);
        }}
      />
      {p && <Detail p={p} close={() => P(null)} />}
    </>
  );
}

// Track five distinct designs per club across every edition. Extra copies
// increase inventory counts, but never complete a second category.
const clubDesigns = teams.map((team) => ({
  team,
  parts: designs.filter((d) => d.team === team),
}));
export function ClubSets() {
  const { account: a } = useCam();
  const [q, Q] = useState(""),
    [league, L] = useState(""),
    [status, S] = useState(""),
    [n, N] = useState(10),
    [target, T] = useState<Piece | null>(null);
  const best = new Map<string, Piece>();
  for (const p of mine(a?.owned ?? []))
    if (p.team && (!best.has(p.base) || best.get(p.base)!.tier < p.tier))
      best.set(p.base, p);
  const full = clubDesigns.map(({ team, parts }) => ({
    team,
    parts,
    score: parts.filter((p) => best.has(p.base)).length,
  }));
  const list = full
    .filter(
      ({ team: t, score }) =>
        (!league || league === t.league) &&
        (!status ||
          (status === "all"
            ? score === 5
            : status === "some"
              ? score > 0 && score < 5
              : score === 0)) &&
        q
          .trim()
          .split(/\s+/)
          .every((k) =>
            searchKey([t.name, t.short, aliases[t.badge]].join(" ")).includes(
              searchKey(k),
            ),
          ),
    )
    .sort((u, v) => v.score - u.score);
  return (
    <>
      <div className="fr-section">
        <div>
          <h2>
            Bộ CLB · {full.filter((row) => row.score === 5).length}/
            {teams.length}
          </h2>
          <p>
            Sưu tầm đủ áo, quần, tất, logo và thảm. Mỗi món tính một lần ở cấp
            cao nhất đang có.
          </p>
        </div>
        <LinkTo p="studio" args={{ mode: "wear" }} className="btn primary">
          Phối đồ 3D
        </LinkTo>
      </div>
      <div className="fr-selects">
        <input
          aria-label="Tìm bộ CLB"
          type="search"
          placeholder="Tên hoặc viết tắt đội…"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          aria-label="Giải của bộ CLB"
          value={league}
          onChange={(e) => L(e.target.value)}
        >
          <option value="">Mọi giải</option>
          {Object.entries(leagues).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <select
          aria-label="Tiến độ bộ CLB"
          value={status}
          onChange={(e) => S(e.target.value)}
        >
          <option value="">Mọi tiến độ</option>
          <option value="some">Đang sưu tầm</option>
          <option value="all">Đã đủ bộ</option>
          <option value="none">Chưa có món nào</option>
        </select>
      </div>
      <div className="fr-clubsets">
        {list.slice(0, n).map(({ team: t, parts, score }) => (
          <section className="fr-set" key={t.badge}>
            <header>
              <img
                src={"/crests/" + t.badge + ".webp"}
                width="36"
                height="36"
                loading="lazy"
                alt=""
              />
              <div>
                <strong>{t.name}</strong>
                <small>{leagues[t.league]} · 26/27</small>
              </div>
              <b>{score === 5 ? "Đủ bộ" : score + "/5"}</b>
            </header>
            <div>
              {parts.map((d) => {
                const p = best.get(d.base);
                const display = p || edition(d, 0);
                return (
                  <button
                    key={d.base}
                    className={p ? "" : "missing"}
                    title={p ? rarities[p.tier] : "Chưa có · Xem món"}
                    onClick={() => T(display)}
                  >
                    <Frame p={display} />
                    <small>{labels[d.kind].replace(" CLB", "")}</small>
                  </button>
                );
              })}
            </div>
          </section>
        ))}
      </div>
      {list.length > n && (
        <button className="btn outline full" onClick={() => N(n + 16)}>
          Xem thêm · còn {list.length - n} đội
        </button>
      )}
      {!list.length && (
        <button
          className="btn outline full"
          onClick={() => {
            Q("");
            L("");
            S("");
          }}
        >
          Xóa bộ lọc
        </button>
      )}
      {target && (
        <Detail
          p={target}
          catalog={!best.has(target.base)}
          close={() => T(null)}
        />
      )}
    </>
  );
}
