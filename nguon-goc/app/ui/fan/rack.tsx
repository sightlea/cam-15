"use client";
import { useState, useMemo, type CSSProperties, type ReactNode } from "react";
import { Check, Search, SlidersHorizontal, X } from "lucide-react";
import {
  type Piece,
  type Look,
  type Kind,
  labels,
  leagues,
  rarities,
  metals,
  teams,
  searchKey,
  piece,
  wear,
  boxNames,
  place,
} from "../../../lib/fan";
import { useCam, Modal, LinkTo } from "../context";
import { Stage } from "./stage";

export const colorVar = (t: string) => ({ "--fr-color": t }) as CSSProperties;
export const thumb = (p: Piece) => "/fan/thumb/" + p.base + ".webp";
export const caseThumb = (box: number) => "/fan/thumb/case-" + box + ".webp";
export const aliases: Record<string, string> = {
  "8456": "man city mc",
  "8634": "barca fcb",
  "9825": "ars arsenal",
  "10260": "man utd mu",
  "8633": "real madrid rm",
  "9847": "psg",
  "nba-gs": "gsw golden state",
  "nba-sa": "spurs",
  "nba-lal": "lal lakers",
};
export const mine = (rows: { item: string }[]) =>
  rows.map((row) => piece(row.item)).filter((x): x is Piece => !!x);
export function Frame({ p, children }: { p: Piece; children?: ReactNode }) {
  return (
    <span className={"fr-frame fr-t" + p.tier} style={colorVar(metals[p.tier])}>
      <span className="fr-frame-inner">
        <img
          src={thumb(p)}
          alt={p.name}
          width="196"
          height="196"
          loading="lazy"
        />
        <span className="fr-rarity">{rarities[p.tier]}</span>
      </span>
      {children}
    </span>
  );
}
export function Rack({
  items,
  select,
  look,
  active,
  compact = false,
  empty = "",
  initial = "",
}: {
  items: Piece[];
  select: (p: Piece) => void;
  look?: Look;
  active?: string;
  compact?: boolean;
  empty?: string;
  initial?: string;
}) {
  const ctx = useCam(),
    a = ctx.account;
  const [q, Q] = useState(initial),
    [kind, K] = useState(""),
    [tier, T] = useState(""),
    [league, L] = useState(""),
    [team, C] = useState(""),
    [sort, S] = useState(""),
    [state, Z] = useState(""),
    [count, N] = useState(compact ? 12 : 24),
    [more, M] = useState(false);
  const reset = () => {
    Q("");
    K("");
    T("");
    L("");
    C("");
    S("");
    Z("");
    N(compact ? 12 : 24);
  };
  const owned = useMemo(
    () => new Map(a?.owned.map((o) => [o.item, o]) || []),
    [a],
  );
  const equipped = new Set(Object.values(look ?? a?.studio.look ?? {}));
  const variants = new Set(items.map((p) => p.kind));
  const hasTeam = items.some((p) => p.team);
  const clubs = teams.filter(
    (t) =>
      (!league || t.league === league) &&
      items.some((p) => p.team?.badge === t.badge),
  );
  const filter = kind || tier || league || team || state || sort || q;
  const list = items.filter((p) => {
    const t = p.team;
    if (
      (kind && kind !== p.kind) ||
      (tier && Number(tier) !== p.tier) ||
      (league && t?.league !== league) ||
      (team && t?.badge !== team)
    )
      return false;
    if (
      (state === "equip" && !equipped.has(p.id)) ||
      (state === "need" && owned.has(p.id)) ||
      (state === "have" && !owned.has(p.id)) ||
      (state === "multi" && (owned.get(p.id)?.copies || 0) < 2)
    )
      return false;
    const text = searchKey(
      [
        p.name,
        p.tag,
        rarities[p.tier],
        t?.short,
        t?.league,
        leagues[t?.league || ""],
        aliases[t?.badge || ""],
      ].join(" "),
    );
    return q
      .trim()
      .split(/\s+/)
      .every((v) => text.includes(searchKey(v)));
  });
  if (sort === "rare") list.sort((a, b) => b.tier - a.tier);
  if (sort === "az") list.sort((a, b) => a.name.localeCompare(b.name, "vi"));
  if (sort === "new")
    list.sort(
      (a, b) => (owned.get(b.id)?.stamp ?? 0) - (owned.get(a.id)?.stamp ?? 0),
    );
  if (!items.length)
    return (
      <div className="fr-empty">
        {empty || "Chưa có vật phẩm phù hợp."}{" "}
        <LinkTo p="bag" args={{ muc: "ruong" }} className="textlink">
          Xem rương của tôi
        </LinkTo>
      </div>
    );
  return (
    <div className={"fr-rack" + (compact ? " compact" : "")}>
      <div className="fr-query">
        <label>
          <Search size={17} />
          <input
            type="search"
            aria-label="Tìm vật phẩm"
            placeholder={
              hasTeam ? "Tên đồ, CLB, giải đấu…" : "Tìm theo tên món…"
            }
            value={q}
            onChange={(e) => Q(e.target.value)}
          />
        </label>
        <button
          className={more ? "sel" : ""}
          aria-expanded={more}
          onClick={() => M(!more)}
        >
          <SlidersHorizontal size={17} /> Bộ lọc
          {[kind, tier, league, team, sort, state].filter(Boolean).length
            ? " •"
            : ""}
        </button>
      </div>
      {(!compact || more) && (
        <div className="fr-selects">
          {variants.size > 1 && (
            <select
              value={kind}
              aria-label="Nhóm vật phẩm"
              onChange={(e) => K(e.target.value)}
            >
              <option value="">Mọi loại đồ</option>
              {Object.entries(labels)
                .filter(([k]) => variants.has(k as Kind))
                .map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
            </select>
          )}
          <select
            value={tier}
            aria-label="Độ hiếm"
            onChange={(e) => T(e.target.value)}
          >
            <option value="">Mọi cấp độ</option>
            {rarities.map((v, i) => (
              <option key={v} value={i}>
                {v}
              </option>
            ))}
          </select>
          {hasTeam && (
            <>
              <select
                value={league}
                aria-label="Lọc giải"
                onChange={(e) => {
                  L(e.target.value);
                  C("");
                }}
              >
                <option value="">Mọi giải</option>
                {Object.entries(leagues)
                  .filter(([k]) => items.some((p) => p.team?.league === k))
                  .map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
              </select>
              <select
                value={team}
                aria-label="Lọc đội"
                onChange={(e) => C(e.target.value)}
              >
                <option value="">Mọi đội</option>
                {clubs.map((t) => (
                  <option key={t.badge} value={t.badge}>
                    {t.name}
                  </option>
                ))}
              </select>
            </>
          )}
          {more && (
            <>
              <select
                value={state}
                aria-label="Tình trạng sở hữu"
                onChange={(e) => Z(e.target.value)}
              >
                <option value="">Mọi trạng thái</option>
                <option value="have">Đã sở hữu</option>
                {look && <option value="need">Chưa có</option>}
                <option value="equip">Đang dùng</option>
                <option value="multi">Có bản trùng</option>
              </select>
              <select
                value={sort}
                aria-label="Sắp xếp"
                onChange={(e) => S(e.target.value)}
              >
                <option value="">Mặc định</option>
                <option value="rare">Hiếm trước</option>
                <option value="az">Tên A – Z</option>
                <option value="new">Mới nhận</option>
              </select>
            </>
          )}
        </div>
      )}
      <div className="fr-count">
        <span>{list.length} vật phẩm</span>
        {filter && (
          <button className="textlink" onClick={reset}>
            <X size={15} /> Xóa lọc
          </button>
        )}
      </div>
      <div className="fr-tiles">
        {list.slice(0, count).map((p) => {
          const copy = owned.get(p.id)?.copies || 0;
          return (
            <button
              key={p.id}
              onClick={() => select(p)}
              className={"fr-tile" + (active === p.id ? " picked" : "")}
              aria-pressed={active === p.id}
              title={p.tag}
            >
              <Frame p={p}>
                {copy > 1 && <span className="fr-copy">{copy}</span>}
                {equipped.has(p.id) && (
                  <span className="fr-worn">
                    <Check size={14} />
                  </span>
                )}
              </Frame>
              <strong>{p.team ? p.team.name : p.name}</strong>
              <small>
                {p.team
                  ? labels[p.kind] +
                    " · " +
                    (wear.includes(p.kind)
                      ? "Home 26/27"
                      : leagues[p.team.league])
                  : labels[p.kind]}
              </small>
            </button>
          );
        })}
      </div>
      {!list.length && (
        <p className="fr-empty">
          Không tìm thấy món nào.{" "}
          <button className="textlink" onClick={reset}>
            Xóa bộ lọc
          </button>
        </p>
      )}
      {list.length > count && (
        <button className="btn outline full" onClick={() => N(count + 24)}>
          Xem thêm · còn {list.length - count} món
        </button>
      )}
    </div>
  );
}
export function Detail({
  p,
  close,
  catalog = false,
  children,
  preview = false,
}: {
  p: Piece;
  close: () => void;
  catalog?: boolean;
  children?: ReactNode;
  preview?: boolean;
}) {
  const ctx = useCam(),
    a = ctx.account,
    o = a?.owned.find((v) => v.item === p.id),
    shirt = wear.includes(p.kind);
  const [view, V] = useState(false);
  const target = place(a?.studio.look ?? {}, p);
  const go = () => {
    close();
    ctx.go("studio", { item: p.id });
  };
  return (
    <Modal title={p.name} close={close}>
      <div
        className={"fr-detail" + (view ? " trying" : "")}
        style={colorVar(metals[p.tier])}
      >
        <Stage
          look={target}
          mode={view ? (shirt ? "wear" : "room") : "item"}
          item={p.id}
          tools={view}
        />
        <span>{catalog ? "Xem mẫu" : rarities[p.tier]}</span>
      </div>
      <div className="fr-count">
        <b>{p.tag}</b>
        <button className="textlink" onClick={() => V(!view)}>
          {view ? "Xem riêng" : shirt ? "Mặc thử" : "Đặt thử"}
        </button>
      </div>
      {o && (
        <p className="note">
          {o.source} · Đã có {o.copies} bản
        </p>
      )}
      {catalog && (
        <div className="fr-nobuy">
          <p className="note">
            Mẫu này có trong {boxNames[p.box]}. Sưu tầm bất kỳ cấp nào để hoàn
            thành ô này.
          </p>
          <div className="fr-action">
            <LinkTo
              p="bag"
              className="btn primary"
              args={{ muc: "ruong" }}
              onClick={close}
            >
              Rương của tôi
            </LinkTo>
            <LinkTo
              p="shop"
              className="textlink"
              args={{ muc: "decor" }}
              onClick={close}
            >
              Quầy đấu giá
            </LinkTo>
          </div>
        </div>
      )}
      {o && !catalog && !preview && (
        <button className="btn primary full" onClick={go}>
          {shirt ? "Phối đồ" : "Đặt vào phòng"}
        </button>
      )}
      {children}
    </Modal>
  );
}
