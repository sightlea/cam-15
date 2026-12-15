"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  Clock3,
  Coins,
  Crown,
  Star,
  Check,
  RefreshCw,
  Gavel,
  ShieldCheck,
  Timer,
  BookOpen,
  ChevronDown,
  LockKeyhole,
} from "lucide-react";
import { piece, rarities, labels, type Piece } from "../../lib/fan";
import { Detail, Frame } from "./fan/rack";
import { collections, cardLabel, type Card } from "../../lib/catalog";
import {
  shopSeries,
  lockWindow,
  holdWindow,
  type ShopWindow,
  type ShopLot,
} from "../../lib/card-shop";
import { formatNum } from "../../lib/rules";
import { Ball } from "./nba-poster";
import {
  useCam,
  cardOf,
  clubOf,
  copiesOf,
  CardFace,
  getJson,
  Modal,
  LinkTo,
} from "./context";

function countdown(ms: number) {
  const n = Math.max(0, Math.ceil(ms / 1000));
  return [Math.floor(n / 3600), Math.floor(n / 60) % 60, n % 60]
    .map((x) => String(x).padStart(2, "0"))
    .join(":");
}
const local = (n: number) => new Date(n + 7 * 3600000).toISOString();
const hour = (n: number) => local(n).slice(11, 16);
const date = (n: number) => local(n).slice(8, 10) + "/" + local(n).slice(5, 7);
type Selection = { item: string; starts: number; price: number };

function lotStatus(o: ShopLot, now: number, lock: number, ends: number) {
  if (o.sold) return o.mine ? "Đã nhận" : "Đã bán";
  if (now >= o.closes) return o.price ? "Đang chốt…" : "Không có lượt trả giá";
  if (o.leading) return "Bạn dẫn giá";
  if (o.last) return "Đã bị vượt";
  if (now >= ends - holdWindow) return "Sắp chốt";
  if (o.closes > lock) return "Gia hạn";
  return o.price ? "Đang đấu giá" : "Chưa có giá";
}

type Listing = Piece | Card;
const itemTitle = (c: Listing) =>
  "tier" in c ? labels[c.kind] + " · " + rarities[c.tier] : cardLabel(c);
const itemLine = (c: Listing) => ("tier" in c ? c.tag : clubOf(c.club).name);
const ListingArt = ({ c }: { c: Listing }) =>
  "tier" in c ? <Frame p={c} /> : <CardFace data={c} />;
export function CardShop({ decor = false }: { decor?: boolean }) {
  const [detail, setDetail] = useState<Piece | null>(null);
  const getItem = (s: string) => (decor ? piece(s) : cardOf(s));
  const inspect = (s: string) =>
    decor ? setDetail(piece(s) ?? null) : ctx.card(s);
  const noun = decor ? "vật phẩm" : "thẻ";

  const ctx = useCam();
  const [shop, setShop] = useState<ShopWindow | null>(null),
    [now, tick] = useState(0),
    [error, setError] = useState(false),
    [choice, setChoice] = useState<Selection | null>(null);
  const clock = useRef(0),
    request = useRef<AbortController | null>(null);
  const last = useRef<ShopWindow | null>(null);
  const profile = useRef(ctx.account),
    busy = useRef(ctx.busy);
  profile.current = ctx.account;
  busy.current = ctx.busy;
  const refresh = useCallback(
    async (force = false) => {
      if (request.current && !force) return;
      request.current?.abort();
      const controller = new AbortController();
      request.current = controller;
      const start = performance.now();
      try {
        const data = await getJson<ShopWindow>(
          decor ? "/api/cam?scope=decorShop" : "/api/cam?scope=cardShop",
          controller.signal,
        );
        if (controller.signal.aborted) return;
        clock.current = data.now - (start + performance.now()) / 2;
        tick(clock.current + performance.now());
        last.current = data;
        setShop(data);
        setError(false);
        const a = profile.current;
        if (
          a &&
          data.balance !== null &&
          !busy.current &&
          (a.balance !== data.balance || a.held !== data.held)
        )
          void ctx.reload();
      } catch {
        if (!controller.signal.aborted) setError(true);
      } finally {
        if (request.current === controller) request.current = null;
      }
    },
    [ctx.reload, decor],
  );
  useEffect(() => {
    void refresh(true);
    const sync = () => {
      if (!document.hidden) void refresh();
    };
    window.addEventListener("focus", sync);
    document.addEventListener("visibilitychange", sync);
    const timer = setInterval(() => {
      if (document.hidden) return;
      const current = clock.current + performance.now();
      if (clock.current) tick(current);
      const w = last.current;
      if (!w) {
        if (!request.current && performance.now() - lastAttempt > 8000) {
          lastAttempt = performance.now();
          void refresh();
        }
        return;
      }
      const next = Math.min(
        w.ends,
        ...w.stock
          .filter((o) => !o.sold && o.closes > w.now)
          .map((o) => o.closes),
      );
      const urgent = w.stock.some(
        (o) => !o.sold && o.closes > current && o.closes - current < holdWindow,
      );
      if (current - w.now >= (urgent ? 1500 : 8000) || current >= next) {
        if (performance.now() - lastAttempt > 950 && !request.current) {
          lastAttempt = performance.now();
          void refresh();
        }
      }
    }, 500);
    let lastAttempt = performance.now();
    return () => {
      request.current?.abort();
      clearInterval(timer);
      window.removeEventListener("focus", sync);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [refresh, ctx.account?.id]);
  if (!shop)
    return error ? (
      <div className="empty" role="alert">
        Chưa tải được phiên.{" "}
        <button className="btn outline" onClick={() => void refresh(true)}>
          Thử lại
        </button>
      </div>
    ) : (
      <p role="status">Đang tải phiên đấu giá…</p>
    );
  const { starts, ends, stock } = shop,
    lock = ends - lockWindow;
  const early = now < starts,
    expired = now >= ends;
  const active = stock.filter((o) => !o.sold && o.closes > now);
  const extending = now >= lock && !!active.length;
  const chosen = choice && getItem(choice.item);
  const offer =
    choice?.starts === starts
      ? stock.find((o) => o.item === choice.item)
      : undefined;
  const count = chosen ? copiesOf(ctx.account, chosen.id) : 0;
  const balance = shop.balance ?? ctx.account?.balance ?? 0;
  const leading = stock.filter((o) => o.leading).length;
  const closed = (o: ShopLot) => o.sold || now >= o.closes;
  async function bid() {
    if (
      !choice ||
      !offer ||
      closed(offer) ||
      offer.leading ||
      choice.price !== offer.next ||
      balance < choice.price ||
      error ||
      ctx.busy ||
      early ||
      expired ||
      !ctx.requireUser()
    )
      return;
    const ok = await ctx.act({
      action: decor ? "bidDecor" : "bidCard",
      item: choice.item,
      starts: choice.starts,
      price: choice.price,
    });
    if (ok) setChoice(null);
    await refresh(true);
  }
  return (
    <section
      className="card-market"
      aria-label={decor ? "Đấu giá vật phẩm" : "Đấu giá thẻ cầu thủ"}
    >
      <div className="auction-banner">
        <Gavel className="auction-art" aria-hidden="true" />
        <div className="auction-session">
          <span className="auction-kicker">
            <span />
            {early
              ? "Sắp mở"
              : expired
                ? "Đổi phiên"
                : extending
                  ? "Gia hạn riêng"
                  : now >= lock || !active.length
                    ? "Đã chốt"
                    : "Đang mở"}
          </span>
          <h2>
            Phiên {hour(starts)} – {hour(ends)}
          </h2>
          <p>Giờ Việt Nam · Đổi phiên lúc 00h, 06h, 12h và 18h</p>
        </div>
        <div className="auction-clock">
          <span>
            <Clock3 size={16} />
            {early
              ? "Mở sau"
              : now < lock && active.length
                ? "Chốt lúc " + hour(lock)
                : "Đổi phiên sau"}
          </span>
          <strong role="timer">
            {expired
              ? "00:00:00"
              : countdown(
                  (early ? starts : now < lock && active.length ? lock : ends) -
                    now,
                )}
          </strong>
        </div>
      </div>
      <div className="auction-controls">
        {ctx.account && (
          <div className="auction-funds">
            <span>
              <Coins size={17} />
              Khả dụng <b>{formatNum(balance)}</b>
            </span>
            <span>
              <LockKeyhole size={15} />
              Đang giữ <b>{formatNum(shop.held)}</b>
              {leading > 0 ? " · " + leading + " " + noun : ""}
            </span>
          </div>
        )}
        <details className="auction-rules">
          <summary>
            <BookOpen size={16} />
            Luật đấu giá <ChevronDown size={16} />
          </summary>
          <ol>
            <li>
              Mỗi {noun} có một người nhận. Giá đầu tiên là 1.500 bánh bao, mỗi
              lần trả cao hơn đúng 50. Bạn không thể tự nâng giá khi đang dẫn.
            </li>
            <li>
              Bánh bao được giữ ngay khi bạn dẫn giá và trả lại toàn bộ khi có
              người vượt giá. Thắng thì {noun} tự vào{" "}
              {decor ? "Túi đồ" : "bộ sưu tập"}, không trừ thêm lần nữa.
            </li>
            <li>
              Thông thường mọi {noun} chốt lúc <b>{hour(lock)}</b>. Nếu có người
              trả giá sau {hour(lock - holdWindow)}, riêng {noun} đó sẽ chờ đủ 3
              phút kể từ lần trả giá cuối. Mỗi giá mới lại bắt đầu 3 phút.
            </li>
            <li>
              Từ <b>{hour(ends - holdWindow)}</b>, chỉ những {noun} vẫn mở mới
              nhận giá đến đúng <b>{hour(ends)}</b>. Giá hợp lệ cuối cùng máy
              chủ nhận trước giờ đổi phiên sẽ thắng. Phiên đã chốt không mở lại.
            </li>
          </ol>
        </details>
      </div>
      {error && (
        <div role="alert" className="market-error">
          Chưa đồng bộ giá.{" "}
          <button className="textlink" onClick={() => void refresh(true)}>
            <RefreshCw size={15} /> Thử lại
          </button>
        </div>
      )}
      <div className="market-board">
        {shopSeries.map((series, index) => {
          const entries = decor
            ? stock.slice(3 * index, 3 * index + 3)
            : stock.filter((o) => cardOf(o.item)?.collection === series);
          const season = collections[series],
            remaining = entries.filter((o) => !closed(o)).length;
          return (
            <section key={series} className={"market-shelf market-" + index}>
              <header>
                {decor ? (
                  index === 0 ? (
                    <Crown size={23} />
                  ) : index === 1 ? (
                    <Star size={23} />
                  ) : (
                    <Ball size={24} />
                  )
                ) : series === "nba-2627" ? (
                  <Ball size={24} />
                ) : series === "ucl-2627" ? (
                  <Star size={23} />
                ) : (
                  <Crown size={23} />
                )}
                <h3>
                  {decor ? (
                    ["Thi đấu", "Phong cách", "Nội thất"][index]
                  ) : (
                    <>
                      {season.short} <span>{season.season}</span>
                    </>
                  )}
                </h3>
                <span>{remaining ? remaining + "/3 mở" : "Đã chốt"}</span>
              </header>
              {entries.map((o) => {
                const card = getItem(o.item)!,
                  copies = copiesOf(ctx.account, o.item);
                const done = closed(o),
                  extra = o.closes > lock;
                return (
                  <article
                    key={o.item}
                    className={
                      "market-listing" + (done && !o.mine ? " sold" : "")
                    }
                  >
                    <button
                      className="market-face"
                      aria-label={
                        "Xem " +
                        noun +
                        " " +
                        card.name +
                        " · " +
                        itemTitle(card)
                      }
                      onClick={() => inspect(card.id)}
                    >
                      <ListingArt c={card} />
                    </button>
                    <div className="market-info">
                      <button
                        className="market-name"
                        onClick={() => inspect(card.id)}
                      >
                        {card.name}
                      </button>
                      <span>
                        {"tier" in card ? itemTitle(card) : itemLine(card)}
                      </span>
                      <div className="auction-lot">
                        <b
                          className={
                            o.leading || o.mine
                              ? "lead"
                              : o.last && !done
                                ? "overtaken"
                                : ""
                          }
                        >
                          {(o.mine || o.leading) && <Check size={13} />}
                          {lotStatus(o, now, lock, ends)}
                        </b>
                        {copies > 0 && <small>{copies} bản đã có</small>}
                      </div>
                      {extra && !done && (
                        <div className="auction-extra">
                          <Timer size={15} />
                          {now >= ends - holdWindow ? "Chốt cứng" : "Còn"}{" "}
                          {countdown(o.closes - now)}
                        </div>
                      )}
                      <div className="market-buy">
                        <div>
                          <small>
                            {done
                              ? o.sold
                                ? "Giá chốt"
                                : "Khởi điểm"
                              : o.price
                                ? "Giá hiện tại"
                                : "Khởi điểm"}
                          </small>
                          <b
                            title="Bánh bao"
                            aria-label={
                              formatNum(o.price || o.next) + " bánh bao"
                            }
                          >
                            <Coins size={16} />
                            {formatNum(o.price || o.next)}
                          </b>
                        </div>
                        {done ? (
                          o.mine ? (
                            decor ? (
                              <button
                                className="textlink"
                                onClick={() => inspect(o.item)}
                              >
                                Xem đồ
                              </button>
                            ) : (
                              <LinkTo
                                p="album"
                                args={{ bo: series, focus: o.item }}
                                className="textlink"
                              >
                                Xem thẻ
                              </LinkTo>
                            )
                          ) : (
                            <span className="market-out">
                              {o.sold ? "Hết hàng" : "Đã khóa"}
                            </span>
                          )
                        ) : o.leading ? (
                          <span className="auction-hold">
                            <ShieldCheck size={17} />
                            Đang giữ
                          </span>
                        ) : (
                          <button
                            className="btn coral"
                            disabled={early || expired || ctx.busy || error}
                            aria-label={
                              "Trả giá " +
                              formatNum(o.next) +
                              " bánh bao cho " +
                              card.name
                            }
                            onClick={() => {
                              if (!ctx.requireUser()) return;
                              ctx.toast("");
                              setChoice({
                                starts,
                                item: o.item,
                                price: o.next,
                              });
                              void refresh(true);
                            }}
                          >
                            {o.price ? "Trả " + formatNum(o.next) : "Đặt giá"}
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </section>
          );
        })}
      </div>
      {shop.history.length > 0 && (
        <section className="auction-history">
          <h3>Lịch sử đấu giá của tôi</h3>
          {shop.history.map((row) => {
            const c = getItem(row.item);
            if (!c) return null;
            return (
              <button
                key={row.starts + row.item}
                onClick={() => inspect(row.item)}
              >
                <ListingArt c={c} />
                <span>
                  <strong>{c.name}</strong>
                  <small>
                    {itemTitle(c)} · {date(row.starts)} · {hour(row.starts)}
                  </small>
                </span>
                <span>
                  <b>{formatNum(row.price)} bánh bao</b>
                  <small>
                    {row.won
                      ? "Đã nhận"
                      : row.leading
                        ? "Đang dẫn giá"
                        : "Bị vượt · Đã hoàn"}
                  </small>
                </span>
              </button>
            );
          })}
        </section>
      )}
      {detail && <Detail p={detail} close={() => setDetail(null)} />}
      {choice && chosen && (
        <Modal
          title="Xác nhận giá"
          close={() => {
            if (!ctx.busy) setChoice(null);
          }}
        >
          <div className="market-check">
            <ListingArt c={chosen} />
            <div>
              <span className="eyebrow">{itemTitle(chosen)}</span>
              <h3>{chosen.name}</h3>
              <p>{itemLine(chosen)}</p>
              {count > 0 && (
                <p className="market-duplicate">
                  Bạn đã có {count} bản. Nếu thắng, bạn sẽ có {count + 1} bản.
                </p>
              )}
            </div>
          </div>
          {!offer || expired || closed(offer) ? (
            <p role="status">Phiên đã chốt. Không thể trả giá thêm.</p>
          ) : offer.leading ? (
            <p>Bạn đang dẫn giá {noun} này.</p>
          ) : choice.price !== offer.next ? (
            <>
              <p role="status">
                Đã có người trả cao hơn. Giá tiếp theo là{" "}
                {formatNum(offer.next)} bánh bao.
              </p>
              <button
                className="btn outline full"
                onClick={() => {
                  ctx.toast("");
                  setChoice({ ...choice, price: offer.next });
                }}
              >
                Xem lại giá mới
              </button>
            </>
          ) : (
            <>
              <div className="row between">
                <span>Khả dụng</span>
                <b>{formatNum(balance)} bánh bao</b>
              </div>
              <div className="row between">
                <span>Giá của bạn</span>
                <b>{formatNum(choice.price)} bánh bao</b>
              </div>
              <div className="row between">
                <span>Còn để trả giá</span>
                <b>{countdown(offer.closes - now)}</b>
              </div>
              {balance < choice.price ? (
                <p role="status">
                  Bạn còn thiếu {formatNum(choice.price - balance)} bánh bao.
                </p>
              ) : (
                <>
                  <p>
                    Sau khi xác nhận, bạn còn{" "}
                    {formatNum(balance - choice.price)} bánh bao khả dụng. Bạn
                    sẽ nhận lại toàn bộ phần đang giữ nếu có người trả cao hơn.
                  </p>
                  {now > lock - holdWindow && (
                    <p className="market-duplicate">
                      {now >= ends - holdWindow
                        ? "Chốt đúng " + hour(ends) + ", không gia hạn thêm."
                        : "Giá mới được giữ 3 phút, chậm nhất đến " +
                          hour(ends) +
                          "."}
                    </p>
                  )}
                  <button
                    className="btn coral full"
                    onClick={bid}
                    disabled={ctx.busy || error || early}
                  >
                    {ctx.busy
                      ? "Đang xác nhận…"
                      : "Trả " + formatNum(choice.price) + " bánh bao"}
                  </button>
                </>
              )}
            </>
          )}
          {error && (
            <button className="textlink" onClick={() => void refresh(true)}>
              Tải lại giá
            </button>
          )}
          <button
            className="btn outline full"
            onClick={() => setChoice(null)}
            disabled={ctx.busy}
          >
            Quay lại cửa hàng
          </button>
        </Modal>
      )}
    </section>
  );
}
