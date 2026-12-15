"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowUpRight,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  LayoutGrid,
  LockKeyhole,
} from "lucide-react";
import {
  cardLabel,
  collectionList,
  collections,
  type Card,
  type Club,
} from "../../lib/catalog";
import { serial } from "../../lib/pack";
import { uclTeams } from "../../lib/ucl-2026";
import {
  CardFace,
  ClubBadge,
  CopyBadge,
  copiesOf,
  LinkTo,
  ownedCard,
  useCam,
} from "./context";

export function Slot({
  card: c,
  muted = false,
  focus = false,
}: {
  card: Card;
  muted?: boolean;
  focus?: boolean;
}) {
  const ctx = useCam(),
    copies = copiesOf(ctx.account, c.id),
    owned = copies > 0,
    num = serial(c);
  return (
    <button
      type="button"
      className={
        "book-slot " +
        (owned ? "filled" : "missing") +
        (muted ? " dim" : "") +
        (focus ? " focus-slot" : "")
      }
      onClick={() => ctx.card(c.id)}
      aria-label={
        "Xem thẻ " +
        c.name +
        " · " +
        cardLabel(c) +
        " · #" +
        num +
        " · " +
        (copies > 1 ? copies + " bản" : owned ? "Đã sở hữu" : "Chưa sở hữu")
      }
    >
      <span className="slot-pocket">
        <CardFace data={c} />
        <CopyBadge count={copies} />
        {!owned && (
          <span className="slot-lock">
            <LockKeyhole />
            <strong>#{num}</strong>
          </span>
        )}
      </span>
      <span className="slot-meta">
        <span>{owned ? "#" + num : "Chưa có"}</span>
        {owned && <Check size={13} />}
        <span>
          {c.edition === "Base"
            ? collections[c.collection].short + " " + c.season.slice(2)
            : "Heroes"}
        </span>
      </span>
      <strong className="slot-name">{c.name}</strong>
    </button>
  );
}

type Leaf = { team: Club; items: Card[]; number: number };
function LeafPage({
  leaf,
  matched,
  club,
  focus,
  extra,
}: {
  leaf: Leaf;
  matched: Set<string>;
  club?: Club;
  focus: string;
  extra: boolean;
}) {
  const { account } = useCam(),
    group = leaf.items,
    team = leaf.team,
    b = collections[group[0].collection],
    ucl = b.id === "ucl-2627";
  const filled = group.filter((c) => ownedCard(account, c.id)).length;
  const standing = ucl ? uclTeams.find((x) => x.id === team.id) : null;
  return (
    <section className={"paper-page " + b.id}>
      <div className="leaf-head">
        <LinkTo
          p="album"
          args={club ? { bo: b.id } : { club: team.id }}
          title={club ? "Mở bộ " + b.league : "Kho thẻ " + team.name}
        >
          <ClubBadge id={team.id} />
          <span>
            <small>
              {club
                ? team.name
                : b.short +
                  " " +
                  b.season +
                  (standing
                    ? " · Hạng " + standing.rank
                    : b.id === "nba-2627"
                      ? " · " + team.story
                      : "")}
            </small>
            <strong>
              {club ? b.short + " " + b.season : team.name}
              <ArrowUpRight size={14} />
            </strong>
          </span>
        </LinkTo>
        <span className="leaf-have">
          {filled}/{group.length}
        </span>
      </div>
      <div className="leaf-grid">
        {group.map((c) => (
          <Slot
            key={c.id}
            card={c}
            focus={c.id === focus}
            muted={!matched.has(c.id)}
          />
        ))}
      </div>
      {extra && b.id !== "nba-2627" && (
        <div className="leaf-stamp" aria-hidden="true">
          <ClubBadge id={team.id} />
          <b>{b.league}</b>
          <span>✦ &nbsp; {b.season} &nbsp; ✦</span>
          {(b.id === "epl-2627" || b.id === "laliga-2627") && (
            <small>{team.name} · 15 thẻ Base</small>
          )}
        </div>
      )}
      <footer>
        <span>
          Cảm<span>.</span> &nbsp; / &nbsp; {b.short}
        </span>
        <span>Trang {String(leaf.number).padStart(2, "0")}</span>
      </footer>
    </section>
  );
}
export function Binder({
  deck,
  subset,
  club,
}: {
  deck: Card[];
  subset: Card[];
  club?: Club;
}) {
  const { query } = useCam(),
    focus = query.get("focus") ?? "",
    matches = new Set(subset.map((c) => c.id));
  const leaves: Leaf[] = [];
  for (const book of collectionList)
    for (const team of book.clubs) {
      const items = book.cards.filter(
        (c) => c.club === team.id && deck.includes(c),
      );
      // Put all 15 Premier League players on one spread, keeping serial order.
      for (let i = 0; i < items.length; i += 9) {
        leaves.push({
          team,
          items: items.slice(i, i + 9),
          number: leaves.length + 1,
        });
      }
    }
  const pairs: Leaf[][] = [];
  for (let i = 0; i < leaves.length; i += 2) {
    const pair = leaves.slice(i, i + 2);
    if (pair.some((leaf) => leaf.items.some((c) => matches.has(c.id))))
      pairs.push(pair);
  }
  const start = pairs.findIndex((pair) =>
    pair.some((x) => x.items.some((c) => c.id === focus)),
  );
  const [page, turn] = useState(Math.max(0, start)),
    [all, showAll] = useState(false);
  const p = Math.min(page, pairs.length - 1);
  const binding = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (focus && start >= 0) {
      document
        .querySelector(".focus-slot")
        ?.scrollIntoView({ block: "center" });
    }
  }, [focus, start]);
  if (!pairs.length) return null;
  function flip(to: number) {
    turn(to);
    if (binding.current && binding.current.getBoundingClientRect().top < 0) {
      binding.current.scrollIntoView({ block: "start" });
    }
  }
  const nav = (
    <div className="binder-controls">
      <div className="turn-controls">
        <button
          disabled={p === 0}
          aria-label="Trang trước"
          onClick={() => flip(p - 1)}
        >
          <ChevronLeft size={18} />
        </button>
        <select
          aria-label="Chuyển trang sổ thẻ"
          value={p}
          onChange={(e) => flip(Number(e.target.value))}
        >
          {pairs.map((pair, i) => (
            <option key={i} value={i}>
              {pair.map((l) => l.number).join("–")} ·{" "}
              {club
                ? [
                    ...new Set(
                      pair.map((l) => {
                        const b = collections[l.items[0].collection];
                        return b.short + " " + b.season.slice(2);
                      }),
                    ),
                  ].join(" / ")
                : [...new Set(pair.map((l) => l.team.short))].join(" / ")}
            </option>
          ))}
        </select>
        <button
          disabled={p === pairs.length - 1}
          aria-label="Trang sau"
          onClick={() => flip(p + 1)}
        >
          <ChevronRight size={18} />
        </button>
      </div>
      <button className="view-layout" onClick={() => showAll(true)}>
        <LayoutGrid size={16} />
        Xem liền
      </button>
    </div>
  );
  return (
    <div className="binder" ref={binding}>
      {pairs.length > 1 &&
        (all ? (
          <button className="view-layout" onClick={() => showAll(false)}>
            <BookOpen size={16} /> Xem từng trang
          </button>
        ) : (
          nav
        ))}
      {(all ? pairs : [pairs[p]]).map((pair) => (
        <div
          className={
            "spread " +
            pair[0].items[0].collection +
            (pair.length === 1 ? " solo" : "")
          }
          key={pair[0].number}
        >
          {pair.map((leaf) => (
            <LeafPage
              key={leaf.number}
              leaf={leaf}
              matched={matches}
              club={club}
              focus={focus}
              extra={pair.some((x) => x.items.length > leaf.items.length)}
            />
          ))}
          {pair.length > 1 && (
            <span className="rings" aria-hidden="true">
              {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                <i key={n} />
              ))}
            </span>
          )}
        </div>
      ))}
      {pairs.length > 1 && !all && (
        <div className="binder-foot">
          <button
            className="textlink"
            disabled={p === 0}
            onClick={() => flip(p - 1)}
          >
            ← Trang trước
          </button>
          <span aria-live="polite">
            {p + 1} / {pairs.length}
          </span>
          <button
            className="textlink"
            disabled={p === pairs.length - 1}
            onClick={() => flip(p + 1)}
          >
            Trang sau →
          </button>
        </div>
      )}
      <p className="note binder-note">
        Ô tối là thẻ còn thiếu. Chạm vào ô để xem thẻ và cách mở. Số thứ tự được
        giữ nguyên theo mùa.
      </p>
    </div>
  );
}
