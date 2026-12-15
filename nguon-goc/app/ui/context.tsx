"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
  type MouseEvent,
  type CSSProperties,
} from "react";
import {
  X,
  Shirt,
  Frame,
  Flag,
  House,
  Image as ImageIcon,
  Coins,
  LockKeyhole,
  Layers,
  Check,
  Crown,
  CircleHelp,
} from "lucide-react";
import type { Account } from "../../lib/account";
import { nbaRoles } from "../../lib/nba-2026";
import { localCrests } from "../../lib/crests";
import { cards, clubs, type Card, cardLabel } from "../../lib/catalog";
import { goods, type Good } from "../../lib/goods";
export const paths = {
  home: "/",
  studio: "/fan-room",
  album: "/album",
  matches: "/cam-bong",
  journey: "/hanh-trinh",
  shop: "/cua-hang",
  profile: "/ca-nhan",
  tasks: "/nhiem-vu",
  gift: "/nhap-code",
  rank: "/xep-hang",
  squad: "/doi-hinh",
  community: "/cong-dong",
  bag: "/tui-do",
  news: "/su-kien",
  updates: "/lich-su-cap-nhat",
} as const;
export type Page = keyof typeof paths;
export type Act = (
  body: Record<string, unknown>,
  quiet?: boolean,
) => Promise<boolean>;
type Ctx = {
  message: string;
  account: Account | null;
  loading: boolean;
  busy: boolean;
  page: Page;
  query: URLSearchParams;
  go: (p: Page, args?: Record<string, string>) => void;
  act: Act;
  toast: (s: string) => void;
  requireUser: () => boolean;
  card: (id: string) => void;
  reload: () => Promise<void>;
};
export const Context = createContext<Ctx>(null!);
export const useCam = () => useContext(Context);
export function address(p: Page, args?: Record<string, string>) {
  const s = new URLSearchParams(args).toString();
  return paths[p] + (s ? "?" + s : "");
}
export function LinkTo({
  p,
  args,
  children,
  className,
  title,
  onClick,
}: {
  p: Page;
  args?: Record<string, string>;
  children: ReactNode;
  className?: string;
  title?: string;
  onClick?: () => void;
}) {
  const c = useCam(),
    href = address(p, args);
  function follow(e: MouseEvent) {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0)
      return;
    e.preventDefault();
    onClick?.();
    c.go(p, args);
  }
  return (
    <a href={href} className={className} title={title} onClick={follow}>
      {children}
    </a>
  );
}
export function Modal({
  title,
  children,
  close,
  wide = false,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
  wide?: boolean;
}) {
  const { message } = useCam();
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current;
    d?.showModal();
    const old = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      d?.close();
      document.body.style.overflow = old;
    };
  }, []);
  return (
    <dialog
      ref={ref}
      className={"modal" + (wide ? " wide" : "")}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="modalbody">
        <div className="row between">
          <h2>{title}</h2>
          <button className="iconbtn" onClick={close} aria-label="Đóng">
            <X size={20} />
          </button>
        </div>
        {children}
        {message && (
          <div className="modalmsg" role="status">
            {message}
          </div>
        )}
      </div>
    </dialog>
  );
}
export function Login({ text = "Đăng nhập với ChatGPT" }: { text?: string }) {
  const { page, query } = useCam();
  const path = paths[page] + (query.size ? "?" + query : "");
  return (
    <a
      className="btn primary"
      href={"/signin-with-chatgpt?return_to=" + encodeURIComponent(path)}
      target="_top"
    >
      {text}
    </a>
  );
}
export const clubOf = (id: string) =>
  clubs.find((c) => c.id === id) ?? clubs[0];
export const cardOf = (id: string) => cards.find((c) => c.id === id);
export const ownedCard = (a: Account | null, id: string) =>
  !!a?.owned.some((o) => o.item === id);
export const copiesOf = (a: Account | null, id: string) =>
  a?.owned.find((o) => o.item === id)?.copies ?? 0;
export function CopyBadge({ count }: { count: number }) {
  return count > 1 ? (
    <span
      className="copy-badge"
      title={count + " bản"}
      aria-label={count + " bản"}
    >
      {count}
    </span>
  ) : null;
}
export const artFor = (c: Card) => "/art/players/" + c.id + ".webp";
const glyphWidths: Record<string, number> = {
  I: 10,
  M: 26,
  W: 30,
  " ": 7,
  ".": 7,
};
export const premierNameWidth = (name: string) =>
  Math.min(
    220,
    Array.from(name.toUpperCase()).reduce(
      (w, s) => w + (glyphWidths[s] ?? 17),
      0,
    ),
  );
export const positionNames = {
  GK: "Thủ môn",
  DF: "Hậu vệ",
  MF: "Tiền vệ",
  FW: "Tiền đạo",
  ...nbaRoles,
};
export const itemName = (id: string) =>
  cardOf(id)?.name ?? goods.find((g) => g.id === id)?.name ?? id;
export const stampDay = (n: number) =>
  new Date(n).toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
export const tone = (color: string) => ({ "--tone": color }) as CSSProperties;
export function ClubBadge({ id }: { id: string }) {
  const c = clubOf(id);
  const crest = localCrests[c.name];
  if (crest)
    return (
      <img
        className="clubbadge clublogo"
        width={40}
        height={40}
        loading="lazy"
        alt={c.short}
        src={"/crests/" + crest + ".webp"}
      />
    );
  return (
    <span className="clubbadge" style={tone(c.color)}>
      {c.short}
    </span>
  );
}
export function CardFace({
  data: c,
  owned = false,
  showStatus = false,
}: {
  data: Card;
  owned?: boolean;
  showStatus?: boolean;
}) {
  const club = clubOf(c.club);
  if (c.hoops)
    return (
      <div className="cardface nba-face">
        <img
          src={artFor(c)}
          width={480}
          height={640}
          loading="lazy"
          decoding="async"
          alt={
            c.name +
            " · " +
            club.name +
            " · Số " +
            c.number +
            " · " +
            c.position
          }
        />
        {showStatus && owned && (
          <span className="ownmark own" title="Đã sở hữu">
            <Check size={13} />
          </span>
        )}
      </div>
    );
  if (c.collection === "epl-2627")
    return (
      <div className="cardface premier-face">
        <img
          className="premier-player"
          src={artFor(c)}
          loading="lazy"
          decoding="async"
          alt={c.name + " trong màu áo " + club.name}
        />
        <span
          className="premier-shirt"
          aria-label={"Số áo " + c.number + " · " + positionNames[c.position]}
        >
          <b>{c.number}</b>
          {c.position}
        </span>
        <svg className="premier-name" viewBox="0 0 300 400" aria-hidden="true">
          <text
            x="150"
            y="285"
            textAnchor="middle"
            textLength={premierNameWidth(c.short)}
            lengthAdjust="spacingAndGlyphs"
          >
            {c.short.toUpperCase()}
          </text>
        </svg>
        <img
          className="premier-flag"
          loading="lazy"
          src={"/art/flags/" + c.flag + ".png"}
          alt={c.country}
        />
        <img
          className="premier-mark"
          src="/art/premier-mark.svg"
          alt="EPL 2026/27"
        />
        <span className="premier-year">26/27</span>
        <ClubBadge id={c.club} />
        {showStatus && owned && (
          <span className="ownmark own" title="Đã sở hữu">
            <Check size={13} />
          </span>
        )}
      </div>
    );
  if (c.collection === "laliga-2627")
    return (
      <div className="cardface premier-face laliga-face">
        <img
          className="premier-player"
          src={artFor(c)}
          loading="lazy"
          decoding="async"
          alt={c.name + " trong màu áo " + club.name}
        />
        <span
          className="premier-shirt"
          aria-label={"Số áo " + c.number + " · " + positionNames[c.position]}
        >
          <b>{c.number}</b>
          {c.position}
        </span>
        <svg className="premier-name" viewBox="0 0 300 400" aria-hidden="true">
          <text
            x="150"
            y="285"
            textAnchor="middle"
            textLength={premierNameWidth(c.short)}
            lengthAdjust="spacingAndGlyphs"
          >
            {c.short.toUpperCase()}
          </text>
        </svg>
        <img
          className="premier-flag"
          loading="lazy"
          src={"/art/flags/" + c.flag + ".png"}
          alt={c.country}
        />
        <img
          className="premier-mark"
          src="/art/laliga-mark.svg"
          alt="La Liga 2026/27"
        />
        <span className="premier-year">26/27</span>
        <ClubBadge id={c.club} />
        {showStatus && owned && (
          <span className="ownmark own" title="Đã sở hữu">
            <Check size={13} />
          </span>
        )}
      </div>
    );
  if (c.collection === "ucl-2627")
    return (
      <div className="cardface uclface" style={tone(club.color)}>
        <img
          className="ucl-picture"
          src={artFor(c)}
          loading="lazy"
          alt={"Minh họa toàn thân " + c.name + " trong màu áo " + club.name}
        />
        <div className="ucl-plate">
          <ClubBadge id={c.club} />
          <div>
            <strong
              style={{ fontSize: Math.min(11, 120 / c.short.length) + "cqi" }}
            >
              {c.short}
            </strong>
            <span>
              #{c.number} · {c.position} &nbsp; <b>C1 26/27</b>
            </span>
          </div>
        </div>
        {showStatus && owned && (
          <span className="ownmark own" title="Đã sở hữu">
            <Check size={13} />
          </span>
        )}
      </div>
    );
  return (
    <div
      className={"cardface " + (c.edition === "Base" ? "base" : "rare")}
      style={tone(club.color)}
    >
      <img
        loading="lazy"
        src={artFor(c)}
        alt={"Chân dung truyện tranh " + c.name + " trong màu áo " + club.name}
      />
      <div className="cardframe" />
      <div className="cardtop">
        <span>{club.short}</span>
        <small>{c.season}</small>
      </div>
      <div className="cardnum">{String(c.number).padStart(2, "0")}</div>
      <div className="cardbottom">
        <span>
          {c.position} <b>·</b> {c.edition}
        </span>
        <strong>{c.short}</strong>
      </div>
      {showStatus && (
        <span
          className={"ownmark " + (owned ? "own" : "")}
          title={owned ? "Đã sở hữu" : "Đang khám phá"}
        >
          {owned ? <Check size={13} /> : <LockKeyhole size={12} />}
        </span>
      )}
    </div>
  );
}
export function CardButton({
  c,
  personal = true,
}: {
  c: Card;
  personal?: boolean;
}) {
  const ctx = useCam(),
    count = personal ? copiesOf(ctx.account, c.id) : 0;
  return (
    <button
      className="cardbutton"
      onClick={() => ctx.card(c.id)}
      aria-label={
        "Xem thẻ " +
        c.name +
        " · " +
        cardLabel(c) +
        (count > 1 ? " · " + count + " bản" : count ? " · Đã sở hữu" : "")
      }
    >
      <span className="cover-count">
        <CardFace
          data={c}
          owned={count > 0}
          showStatus={personal && count < 2}
        />
        <CopyBadge count={count} />
      </span>
      <span className="cardname">{c.name}</span>
      <small>
        {clubOf(c.club).name} · {cardLabel(c)}
      </small>
    </button>
  );
}
export function GearArt({ g }: { g: Good }) {
  const Icon =
    (
      {
        shirt: Shirt,
        scarf: Flag,
        cap: Crown,
        frame: Frame,
        room: House,
        flag: Flag,
        poster: ImageIcon,
      } as Record<string, typeof Shirt>
    )[g.shape] ?? Layers;
  return (
    <span className={"gearart art-" + g.shape} style={tone(g.tone)}>
      <Icon aria-hidden="true" strokeWidth={1.45} />
    </span>
  );
}
export function BunHelp() {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        type="button"
        className="bun-help"
        aria-label="Cách kiếm và dùng bánh bao"
        title="Cách kiếm và dùng bánh bao"
        onClick={() => setOpen(true)}
      >
        <CircleHelp size={17} />
      </button>
      {open && (
        <Modal title="Bánh bao dùng để làm gì?" close={() => setOpen(false)}>
          <div className="bun-info">
            <p>
              Dùng bánh bao để đấu giá thẻ cầu thủ và vật phẩm Fan Room. Rương
              được tặng miễn phí trong Túi đồ.
            </p>
            <h3>Kiếm bánh bao ở đâu?</h3>
            <ul>
              <li>
                Điểm danh từ thứ Hai đến thứ Bảy nhận 100 bánh bao mỗi ngày. Chủ
                nhật nhận 500.
              </li>
              <li>
                Điểm danh đủ 7, 14, 21 và 28 ngày trong tháng để nhận thêm từ
                500 đến 2.000 bánh bao mỗi mốc.
              </li>
              <li>
                Nhận quà theo mốc sưu tập trong từng mùa thẻ, hoàn thành nhiệm
                vụ, nhập mã quà hoặc mở pack thẻ. Mỗi pack có 100–200 bánh bao.
              </li>
            </ul>
            <p>
              Hai quầy đổi phiên sau mỗi 6 giờ, giá khởi điểm 1.500 bánh bao,
              mỗi bước 50. Số dư khả dụng đã trừ phần đang giữ khi bạn dẫn giá.
              Nếu bị vượt giá, bạn dùng lại được số đó ngay.
            </p>
            <p>
              Cảm. bóng miễn phí. Mỗi trận đoán đúng tặng 1 rương vật phẩm. Trận
              có nhãn Pack tặng thêm 1 pack của giải đó. Mọi phần thưởng chỉ
              dùng trong Cảm.
            </p>
            <div className="release-foot">
              <LinkTo
                p="tasks"
                className="textlink"
                onClick={() => setOpen(false)}
              >
                Điểm danh
              </LinkTo>
              <LinkTo
                p="shop"
                className="btn primary"
                onClick={() => setOpen(false)}
              >
                Đến cửa hàng
              </LinkTo>
            </div>
          </div>
        </Modal>
      )}
    </>
  );
}
export function Wallet({ balance }: { balance: number }) {
  return (
    <span className="wallet">
      <LinkTo p="shop">
        <Coins size={16} />
        {balance.toLocaleString("vi-VN", { maximumFractionDigits: 2 })} bánh bao
      </LinkTo>
      <BunHelp />
    </span>
  );
}
export function Section({
  title,
  children,
  action,
}: {
  title: string;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <section className="section">
      <div className="headingrow">
        <h2>{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
export function PageTitle({
  kicker,
  title,
  children,
}: {
  kicker?: string;
  title: string;
  children?: ReactNode;
}) {
  return (
    <header className="pagetitle">
      {kicker && <span className="eyebrow">{kicker}</span>}
      <h1>{title}</h1>
      {children && <p>{children}</p>}
    </header>
  );
}
export function Empty({
  text,
  children,
}: {
  text: string;
  children?: ReactNode;
}) {
  return (
    <div className="empty">
      <Layers size={25} />
      <p>{text}</p>
      {children}
    </div>
  );
}
export async function getJson<T>(
  url: string,
  signal?: AbortSignal,
): Promise<T> {
  const r = await fetch(url, { cache: "no-store", signal });
  if (!r.ok) throw Error("Chưa tải được dữ liệu. Hãy thử lại.");
  return r.json() as Promise<T>;
}
