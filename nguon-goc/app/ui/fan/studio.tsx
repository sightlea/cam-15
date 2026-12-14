"use client";
import { useState, useRef } from "react";
import {
  Armchair,
  Shirt,
  Save,
  ChevronDown,
  Share2,
  Undo2,
  Layers,
  House,
  Check,
  SlidersHorizontal,
  PackageOpen,
  Box,
} from "lucide-react";
import {
  useCam,
  CardFace,
  cardOf,
  clubOf,
  Modal,
  Login,
  LinkTo,
  Wallet,
} from "../context";
import { postStand } from "../stand-tools";
import { collectionList, cards } from "../../../lib/catalog";
import { goods } from "../../../lib/goods";
import {
  piece,
  slotGroups,
  slotGroup,
  place,
  legacySlots,
  allKeys,
  area,
  wear,
  labels,
  metals,
  rarities,
  type Kind,
  type Look,
  type Piece,
  teams,
  edition,
  designs,
  startingLook,
  presetKeys,
  demoLook,
  searchKey,
} from "../../../lib/fan";
import { Frame, Detail, mine, thumb, Rack } from "./rack";
import { Stage, zoneNames } from "./stage";
import { cardDemo } from "../../../lib/fan-demo";

export function FanRoom({
  equipment,
  pins,
  look,
}: {
  equipment: Look;
  pins: string[];
  look?: Look | null;
}) {
  const [detail, D] = useState<Piece | null>(null);
  const frame = look ?? startingLook(equipment, pins);
  return (
    <>
      <Stage
        mode="room"
        look={frame}
        inspect={(k) => D(piece(frame[k]) ?? null)}
        tools
      />
      {detail && <Detail p={detail} close={() => D(null)} preview />}
    </>
  );
}
function AlbumGrid({
  owned,
  select,
  current,
}: {
  owned: Set<string>;
  select: (id: string) => void;
  current: string;
}) {
  const [q, Q] = useState(""),
    [season, S] = useState(""),
    [n, N] = useState(20);
  const list = cards.filter(
    (c) =>
      owned.has(c.id) &&
      (!season || c.collection === season) &&
      searchKey(c.name + " " + clubOf(c.club).name).includes(searchKey(q)),
  );
  return (
    <>
      <div className="fr-selects">
        <input
          type="search"
          placeholder="Cầu thủ, CLB…"
          aria-label="Tìm thẻ trưng bày"
          value={q}
          onChange={(e) => Q(e.target.value)}
        />
        <select
          value={season}
          aria-label="Mùa thẻ"
          onChange={(e) => S(e.target.value)}
        >
          <option value="">Mọi mùa thẻ</option>
          {collectionList.map((s) => (
            <option value={s.id} key={s.id}>
              {s.short} {s.season}
            </option>
          ))}
        </select>
      </div>
      <div className="fr-cardpick">
        {list.slice(0, n).map((c) => (
          <button
            key={c.id}
            className={current === c.id ? "sel" : ""}
            onClick={() => select(c.id)}
          >
            <CardFace data={c} />
            <span>{c.short}</span>
          </button>
        ))}
      </div>
      {!list.length && (
        <div className="fr-empty">
          Chưa có thẻ phù hợp.{" "}
          <LinkTo className="textlink" p="album">
            Mở bộ sưu tập
          </LinkTo>
        </div>
      )}
      {list.length > n && (
        <button className="textlink" onClick={() => N(n + 20)}>
          Xem thêm
        </button>
      )}
    </>
  );
}
const options = ["Nguyên bản", "Xuân", "Hạ", "Thu", "Đông"];
export function Studio() {
  const ctx = useCam();
  if (ctx.loading) return <div className="fr-empty">Đang tải Fan Room…</div>;
  return (
    <StudioEditor key={(ctx.account?.id || "guest") + ctx.query.toString()} />
  );
}
function StudioEditor() {
  const ctx = useCam(),
    a = ctx.account,
    guest = !a;
  const present = ctx.query.get("item"),
    owned = new Set(a?.owned.map((x) => x.item) ?? cardDemo);
  const initial = a?.studio.look ?? {
    ...demoLook(),
    ...Object.fromEntries(cardDemo.map((id, i) => ["card" + (i + 1), id])),
  };
  const p = present && owned.has(present) ? piece(present) : undefined;
  const group = p ? slotGroup(p.kind) : "";
  const startAt = p
    ? (slotGroups[group]?.find((k) => initial[k] === p.id) ??
      slotGroups[group]?.find((k) => !initial[k]) ??
      slotGroups[group]?.[0] ??
      p.kind)
    : "";
  const editWear = p ? wear.includes(p.kind) : ctx.query.get("mode") === "wear";
  const [draft, V] = useState<Look>(() =>
      p ? place(initial, p, startAt) : initial,
    ),
    [mode, M] = useState(
      editWear
        ? "wear"
        : p || ctx.query.get("mode") === "room"
          ? "room"
          : "view",
    ),
    [active, A] = useState(startAt || (editWear ? "shirt" : "wall1")),
    [panel, U] = useState<"share" | "preset" | null>(null),
    [sending, B] = useState(false),
    [preview, P] = useState(guest),
    [zoom, Z] = useState<Piece | null>(null),
    [custom, F] = useState(false);
  const [history, H] = useState<Look[]>([]),
    [rev, R] = useState(a?.studio.revision ?? 0);
  const key = area(active),
    isWear = mode === "wear",
    isView = mode === "view",
    slots = slotGroups[key] || [active];
  const all = mine(a?.owned ?? []),
    equipped = piece(draft[active]);
  const trial = Object.entries(draft).filter(
    ([k, id]) =>
      id &&
      !["print", "sign", "pose", "number", "neon", "season"].includes(k) &&
      !owned.has(id),
  );
  const source = (
    preview
      ? designs.map(
          (d) =>
            (equipped?.base === d.base
              ? equipped
              : all.find((x) => x.base === d.base)) ?? edition(d, 0),
        )
      : all
  ).filter((g) => slotGroup(g.kind) === key);
  const same =
    equipped?.team && ["shirt", "shorts", "socks"].includes(active)
      ? (["shirt", "shorts", "socks"] as const).map(
          (kind) =>
            (kind === equipped.kind
              ? equipped
              : all
                  .filter((x) => x.team === equipped.team && x.kind === kind)
                  .sort((a, b) => b.tier - a.tier)[0]) ??
            (preview
              ? edition(
                  designs.find(
                    (d) => d.kind === kind && d.team === equipped.team,
                  )!,
                  0,
                )
              : undefined),
        )
      : null;
  const anchor = useRef<HTMLDivElement>(null);
  function update(parts: Look, remove: string[] = []) {
    const next = { ...draft, ...parts };
    for (const k of remove) delete next[k];
    H((h) => [...h.slice(-19), draft]);
    V(next);
  }
  function pick(slot: string) {
    A(slot);
    F(false);
    if (!isWear && window.innerWidth < 780 && anchor.current) {
      const rectangle = anchor.current.getBoundingClientRect();
      if (rectangle.top > window.innerHeight * 0.58)
        anchor.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }
  function swap(m: string) {
    M(m);
    pick(m === "wear" ? "shirt" : "wall1");
  }
  function assign(id: string) {
    const target = slots.find((k) => draft[k] === id);
    const next = { ...draft };
    if (target && target !== active) {
      if (draft[active]) next[target] = draft[active];
      else delete next[target];
    }
    next[active] = id;
    H((h) => [...h.slice(-19), draft]);
    V(next);
  }
  async function save(slot = "active") {
    if (!a) return ctx.requireUser();
    if (trial.length) {
      ctx.toast("Tháo các món mặc thử trước khi lưu.");
      return;
    }
    const look =
      slot === "active"
        ? draft
        : Object.fromEntries(
            Object.entries(draft).filter(([k]) => presetKeys(slot).includes(k)),
          );
    if (await ctx.act({ action: "saveStudio", slot, look, revision: rev })) {
      if (slot === "active") {
        R(rev + 1);
        M("view");
        H([]);
        if (ctx.query.toString()) ctx.go("studio");
      }
      U(null);
    }
  }
  function restore(k: string) {
    const data = a?.studio.presets[k];
    if (!data) return;
    update(
      data,
      presetKeys(k).filter((v) => !data[v]),
    );
    U(null);
  }
  const title = isWear
    ? "Phòng thay đồ"
    : isView
      ? "Fan Room"
      : "Trang trí phòng";
  return (
    <div className="fr-studio">
      <div className="fr-section">
        <div>
          <div className="eyebrow">{a ? a.name : "Cảm. · Phòng mẫu"}</div>
          <h1>{title}</h1>
        </div>
        {a ? <Wallet balance={a.balance} /> : <Login text="Đăng nhập để lưu" />}
      </div>
      <div className="fr-topline">
        <div className="fr-action">
          {(
            [
              ["view", "Toàn cảnh", House],
              ["wear", "Tủ đồ", Shirt],
              ["room", "Bố trí", Armchair],
            ] as const
          ).map(([v, l, I]) => (
            <button
              className={v === mode ? "sel" : ""}
              key={String(v)}
              onClick={() => swap(String(v))}
            >
              <I size={17} />
              {String(l)}
            </button>
          ))}
        </div>
        {a && (
          <div className="fr-action">
            {!isView && (
              <>
                <button
                  aria-label="Hoàn tác"
                  disabled={!history.length}
                  onClick={() => {
                    V(history.at(-1)!);
                    H(history.slice(0, -1));
                  }}
                >
                  <Undo2 size={18} />
                </button>
                <button onClick={() => U("preset")}>
                  <Layers size={16} /> Bộ lưu
                </button>
              </>
            )}
            {isView && (
              <button onClick={() => U("share")}>
                <Share2 size={17} /> Chia sẻ
              </button>
            )}
            {(!isView ||
              history.length > 0 ||
              JSON.stringify(draft) !== JSON.stringify(initial)) && (
              <button
                className="sel"
                disabled={ctx.busy || !!trial.length}
                onClick={() => void save()}
              >
                <Save size={16} /> Lưu phòng
              </button>
            )}
          </div>
        )}
      </div>
      {trial.length > 0 && !guest && (
        <div className="fr-trial">
          Đang thử {trial.length} món chưa sở hữu.{" "}
          <button
            className="textlink"
            onClick={() => {
              const restore: Look = {},
                reset: string[] = [];
              for (const [k] of trial) {
                const previous = initial[k];
                if (previous && !Object.values(draft).includes(previous))
                  restore[k] = previous;
                else reset.push(k);
              }
              update(restore, reset);
              P(false);
            }}
          >
            Tháo đồ thử
          </button>
        </div>
      )}
      <section
        className={
          "fr-workspace " +
          (isWear ? "wardrobe" : isView ? "overview" : "layout")
        }
      >
        <div className="fr-left">
          <Stage
            look={draft}
            mode={isWear ? "wear" : "room"}
            tools
            edit={mode === "room" ? pick : undefined}
            focus={mode === "room" ? active : undefined}
            inspect={(k) => Z(piece(draft[k]) ?? null)}
          />
          {isWear && (
            <p className="fr-tip">Vuốt ngang để xoay và xem tên áo ở lưng.</p>
          )}
          {mode === "room" && (
            <p className="fr-tip">
              Chạm một ô để thay đồ. Chọn món đang ở ô khác để đổi chỗ.
            </p>
          )}
        </div>
        {!isView && (
          <aside ref={anchor} className="fr-editor">
            <div className="fr-picker">
              {(isWear
                ? [
                    ...wear,
                    ...(goods.some((g) => g.slot === "scarf" && owned.has(g.id))
                      ? ["scarf"]
                      : []),
                  ]
                : Object.keys(slotGroups)
              ).map((g) => (
                <button
                  key={g}
                  onClick={() => pick(slotGroups[g]?.[0] || g)}
                  className={key === g ? "sel" : ""}
                >
                  {isWear
                    ? g === "scarf"
                      ? "Khăn"
                      : labels[g as Kind]
                    : zoneNames[g]}
                </button>
              ))}
            </div>
            {slots.length > 1 && (
              <div className="fr-positions">
                {slots.map((s, i) => (
                  <button
                    key={s}
                    className={active === s ? "sel" : ""}
                    onClick={() => pick(s)}
                  >
                    {zoneNames[key]} {i + 1}
                    {draft[s] && <Check size={14} />}
                  </button>
                ))}
              </div>
            )}
            <div className="fr-count">
              <strong>
                {equipped?.name ||
                  cardOf(draft[active])?.name ||
                  goods.find((g) => g.id === draft[active])?.name ||
                  "Chưa chọn"}
              </strong>
              {draft[active] && (
                <button
                  className="textlink"
                  onClick={() => update({}, [active])}
                >
                  Tháo
                </button>
              )}
            </div>
            {same && (
              <button
                className="fr-kit"
                disabled={!same.every(Boolean)}
                onClick={() =>
                  update(Object.fromEntries(same.map((v) => [v!.kind, v!.id])))
                }
              >
                Mặc cả bộ · {same.filter(Boolean).length}/3
              </button>
            )}
            <div className="fr-count">
              <button
                className="textlink"
                aria-expanded={custom}
                onClick={() => F(!custom)}
              >
                <SlidersHorizontal size={16} />{" "}
                {isWear ? "Tên, số áo và tư thế" : "Chữ LED và ánh sáng"}
              </button>
              {!guest && key !== "card" && (
                <label>
                  <input
                    type="checkbox"
                    checked={preview}
                    onChange={() => P(!preview)}
                  />{" "}
                  Thử tất cả
                </label>
              )}
            </div>
            {custom && (
              <div className="fr-selects">
                {isWear ? (
                  <>
                    <label>
                      Tên sau lưng
                      <input
                        value={draft.print || ""}
                        placeholder="Cảm."
                        maxLength={16}
                        onChange={(e) => update({ print: e.target.value })}
                      />
                    </label>
                    <label>
                      Số áo
                      <input
                        value={draft.number || ""}
                        inputMode="numeric"
                        maxLength={2}
                        onChange={(e) =>
                          update({ number: e.target.value.replace(/\D/g, "") })
                        }
                      />
                    </label>
                    <label>
                      Tư thế
                      <select
                        value={draft.pose || "0"}
                        onChange={(e) => update({ pose: e.target.value })}
                      >
                        {["Đứng thẳng", "Chào khán giả", "Sẵn sàng"].map(
                          (t, i) => (
                            <option key={t} value={i}>
                              {t}
                            </option>
                          ),
                        )}
                      </select>
                    </label>
                  </>
                ) : (
                  <>
                    <label>
                      Nội dung đèn LED
                      <input
                        value={draft.sign || ""}
                        placeholder="Cảm."
                        maxLength={16}
                        onChange={(e) => update({ sign: e.target.value })}
                      />
                    </label>
                    <label>
                      Màu đèn
                      <input
                        type="color"
                        value={draft.neon || "#ffbd67"}
                        onChange={(e) => update({ neon: e.target.value })}
                      />
                    </label>
                    <label>
                      Mùa
                      <select
                        value={draft.season || "0"}
                        onChange={(e) => update({ season: e.target.value })}
                      >
                        {options.map((s, i) => (
                          <option key={s} value={i}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </label>
                    <small>
                      Gắn chữ ký hoặc bảng tên LED vào ô tường để hiển thị.
                    </small>
                  </>
                )}
              </div>
            )}
            {key === "card" ? (
              <AlbumGrid
                owned={owned}
                current={draft[active]}
                select={assign}
              />
            ) : (
              <>
                {goods
                  .filter(
                    (o) => owned.has(o.id) && legacySlots[o.slot] === active,
                  )
                  .map((o) => (
                    <button
                      className="fr-kit"
                      key={o.id}
                      onClick={() => assign(o.id)}
                    >
                      {o.name} · Nguyên bản
                    </button>
                  ))}
                {key !== "scarf" && (
                  <Rack
                    compact
                    key={key + preview}
                    items={source}
                    active={draft[active]}
                    look={draft}
                    select={(d) => assign(d.id)}
                  />
                )}
              </>
            )}
          </aside>
        )}
      </section>
      {isView && (
        <div className="fr-caption">
          <div>
            <strong>
              {guest
                ? "Thử đồ và sắp xếp ngay"
                : slotGroups.card.filter((k) => draft[k]).length +
                  " / 5 thẻ trưng bày"}
            </strong>
            <p>
              {guest
                ? "Thử 756 mẫu đồ trong phòng này. Đăng nhập để mở quà và lưu phòng riêng."
                : "Chạm thẻ để xem hồ sơ cầu thủ. Mở Tủ đồ hoặc Bố trí để chỉnh sửa."}
            </p>
          </div>
          <LinkTo p="bag" args={{ muc: "ruong" }} className="btn coral">
            <PackageOpen size={18} />{" "}
            {guest
              ? "Xem rương"
              : "Rương của tôi · " +
                a.studio.chests.filter((c) => !c.opened).length}
          </LinkTo>
        </div>
      )}
      {panel === "preset" && a && (
        <Modal
          title={isWear ? "Bộ trang phục" : "Bố cục phòng"}
          close={() => U(null)}
        >
          {Array.from({ length: isWear ? 5 : 3 }, (_, i) => {
            const k = (isWear ? "kit" : "room") + (i + 1),
              exists = a.studio.presets[k];
            return (
              <div className="fr-preset" key={k}>
                <b>
                  {isWear ? "Bộ" : "Phòng"} {i + 1}
                </b>
                <div className="fr-action">
                  {exists && (
                    <button onClick={() => restore(k)}>Dùng bộ</button>
                  )}
                  <button
                    disabled={ctx.busy || !!trial.length}
                    onClick={() => save(k)}
                  >
                    {exists ? "Lưu đè" : "Lưu mới"}
                  </button>
                </div>
              </div>
            );
          })}
        </Modal>
      )}
      {panel === "share" && a && (
        <Modal title="Chia sẻ Fan Room" close={() => U(null)}>
          {a.visible ? (
            <>
              <p>
                Gửi lời mời “Ghé thăm Fan Room của mình nhé!” kèm đường dẫn đến
                phòng đã lưu trên Khán đài.
              </p>
              <button
                className="btn coral full"
                disabled={sending}
                onClick={async () => {
                  B(true);
                  try {
                    await postStand({
                      action: "send",
                      receipt: crypto.randomUUID(),
                      body: "Ghé thăm Fan Room của mình nhé!",
                    });
                    window.dispatchEvent(new Event("cam-stand-changed"));
                    U(null);
                    ctx.toast("Đã chia sẻ lên Khán đài.");
                  } catch (e) {
                    ctx.toast((e as Error).message);
                  } finally {
                    B(false);
                  }
                }}
              >
                Đăng lên Khán đài
              </button>
            </>
          ) : (
            <p>
              Phòng đang riêng tư. Bật hồ sơ công khai trong{" "}
              <LinkTo p="profile" className="textlink">
                Cá nhân
              </LinkTo>{" "}
              để mời bạn bè.
            </p>
          )}
        </Modal>
      )}
      {zoom && <Detail p={zoom} close={() => Z(null)} preview />}
    </div>
  );
}
