"use client";
import { useRef, useState } from "react";
import { NbaPoster, Ball } from "./nba-poster";
import { nbaCards, nbaSeries } from "../../lib/nba-2026";
import { PremierPoster } from "./premier-poster";
import { LaLigaPoster } from "./laliga-poster";
import { laligaCards } from "../../lib/laliga-2026";
import {
  ArrowRight,
  Backpack,
  Check,
  ChevronRight,
  Coins,
  Gift,
  Layers,
  LockKeyhole,
  Scissors,
  Search,
  Shirt,
} from "lucide-react";
import {
  collectionList,
  collections,
  type CollectionKey,
} from "../../lib/catalog";
import {
  packName,
  premierGift,
  release,
  welcome,
  packPercentage,
  serial,
  type Pack,
} from "../../lib/pack";
import {
  CardFace,
  cardOf,
  clubOf,
  ClubBadge,
  copiesOf,
  CopyBadge,
  LinkTo,
  Login,
  Modal,
  stampDay,
  useCam,
} from "./context";

export function Foil({ season }: { season: CollectionKey }) {
  return (
    <span className={"foil foil-" + season}>
      <img
        alt={packName(season)}
        width={660}
        height={990}
        src={"/art/pack-" + season + ".webp"}
      />
      <span aria-hidden="true">
        Cảm<i>.</i>
      </span>
    </span>
  );
}
export function PackLink() {
  const { account, loading } = useCam(),
    waiting = account?.packs.filter((p) => p.opened === null) ?? [],
    laligaCount = waiting.filter((p) => p.series === "laliga-2627").length,
    nbaCount = waiting.filter((p) => p.series === nbaSeries).length,
    eplCount = waiting.filter((p) => p.series === premierGift.series).length;
  if (loading || (account && !waiting.length)) return null;
  return (
    <LinkTo p="bag" className="pack-link">
      <Foil
        season={
          !account || laligaCount
            ? "laliga-2627"
            : nbaCount
              ? nbaSeries
              : eplCount
                ? premierGift.series
                : waiting[0].series
        }
      />
      <span>
        {!account ? (
          <>
            <b>Tặng pack mùa 2026/27</b>
            <small>Đăng nhập để nhận quà trong Túi đồ</small>
          </>
        ) : laligaCount ? (
          <>
            <b>{laligaCount} pack La Liga 2026/27 chưa mở</b>
            <small>Vào Túi đồ để mở quà La Liga</small>
          </>
        ) : nbaCount ? (
          <>
            <b>{nbaCount} pack NBA 2026/27 chưa mở</b>
            <small>Vào Túi đồ để mở quà bóng rổ</small>
          </>
        ) : eplCount ? (
          <>
            <b>{eplCount} pack EPL 2026/27 chưa mở</b>
            <small>Vào Túi đồ để mở quà mùa mới</small>
          </>
        ) : (
          <>
            <b>{waiting.length} pack đang chờ trong Túi đồ</b>
            <small>Mở để thêm thẻ vào sổ của bạn</small>
          </>
        )}
      </span>
      <ArrowRight size={20} />
    </LinkTo>
  );
}

function OpenPack({ pack, close }: { pack: Pack; close: () => void }) {
  const ctx = useCam(),
    [phase, setPhase] = useState<"sealed" | "ripping" | "revealed">(
      pack.opened ? "revealed" : "sealed",
    ),
    [skip, fast] = useState(false);
  const started = useRef(false),
    first = useRef<{ x: number; y: number } | null>(null),
    [pull, setPull] = useState(0);
  const card = pack.card ? cardOf(pack.card) : undefined;
  const reveal = !!card && (phase === "revealed" || skip || phase === "sealed");
  const label = packName(pack.series),
    season = collections[pack.series];
  async function tear() {
    if (started.current || ctx.busy || pack.opened !== null) return;
    started.current = true;
    const startTime = performance.now();
    setPhase("ripping");
    setPull(0);
    const reduced = window.matchMedia(
      "(prefers-reduced-motion: reduce)",
    ).matches;
    const ok = await ctx.act({ action: "openPack", code: pack.code }, true);
    if (!ok) {
      started.current = false;
      setPhase("sealed");
      fast(false);
      void ctx.reload();
      return;
    }
    if (reduced) {
      setPhase("revealed");
      return;
    }
    window.setTimeout(
      () => setPhase("revealed"),
      Math.max(0, 1420 - (performance.now() - startTime)),
    );
  }
  return (
    <Modal title={reveal ? "Quà trong pack" : label} close={close}>
      {reveal ? (
        <div className={"pack-result " + pack.series} aria-live="polite">
          <div className="prize-scene">
            <span className="prize-label">
              <Check size={14} />
              {pack.duplicate ? "Đã thêm 1 bản trùng" : "Đã thêm vào sổ"}
            </span>
            <button
              className="prize-card"
              aria-label={"Xem thẻ " + card.name}
              onClick={() => {
                close();
                ctx.card(card.id);
              }}
            >
              <CardFace data={card} />
              <CopyBadge count={copiesOf(ctx.account, card.id)} />
            </button>
            <b>{card.name}</b>
            <small>
              {season.short} {season.season} · {clubOf(card.club).name} · #
              {serial(card)}
            </small>
          </div>
          <div className="prize-extras">
            <span>
              <Coins /> +{pack.buns} bánh bao
            </span>
          </div>
          <LinkTo
            className="btn coral full"
            p="album"
            args={{ bo: pack.series, focus: card.id }}
            onClick={close}
          >
            Đến ô #{serial(card)} trong sổ <ArrowRight size={16} />
          </LinkTo>
        </div>
      ) : (
        <>
          <div
            className={
              "rip-stage " +
              pack.series +
              (phase === "ripping" ? " ripping" : "")
            }
          >
            <div className="rip-shell">
              <div className="rip-back">
                <span>
                  Cảm<i>.</i>
                </span>
                <small>
                  {season.short} {season.season}
                </small>
              </div>
              <div className="rip-foil">
                <div className="rip-main">
                  <Foil season={pack.series} />
                </div>
                <div className="rip-lid">
                  <Foil season={pack.series} />
                </div>
                {phase === "sealed" && (
                  <div
                    className="rip-guide"
                    aria-hidden="true"
                    onPointerDown={(e) => {
                      e.currentTarget.setPointerCapture(e.pointerId);
                      first.current = { x: e.clientX, y: e.clientY };
                    }}
                    onPointerMove={(e) => {
                      if (!first.current) return;
                      const moved =
                        Math.abs(e.clientX - first.current.x) /
                        e.currentTarget.clientWidth;
                      setPull(Math.min(1, moved / 0.58));
                      if (moved > 0.55) {
                        first.current = null;
                        void tear();
                      }
                    }}
                    onLostPointerCapture={() => {
                      first.current = null;
                      setPull(0);
                    }}
                    onPointerUp={() => {
                      first.current = null;
                      setPull(0);
                    }}
                  >
                    <i style={{ width: pull * 100 + "%" }} />
                    <Scissors size={18} />
                  </div>
                )}
              </div>
              <div className="rip-flare" />
            </div>
            <p role="status">
              {phase === "sealed"
                ? "Vuốt ngang đường nét đứt để xé pack"
                : ctx.busy
                  ? "Đang lưu quà…"
                  : "Đang mở pack…"}
            </p>
          </div>
          {phase === "sealed" ? (
            <>
              <p className="rip-note">
                Gồm 1 thẻ {season.short} và 100–200 bánh bao. Có thể nhận lại
                thẻ đã có.
              </p>
              <button
                className="btn coral full"
                disabled={ctx.busy}
                onClick={tear}
              >
                <Scissors size={18} /> Xé mở pack
              </button>
            </>
          ) : (
            <button
              className="btn outline full"
              onClick={() => fast(true)}
              disabled={skip}
            >
              {skip ? "Đang nhận quà…" : "Bỏ qua hiệu ứng"}
            </button>
          )}
        </>
      )}
    </Modal>
  );
}
function PackRates({
  series,
  close,
}: {
  series: CollectionKey;
  close: () => void;
}) {
  const book = collections[series],
    [term, setTerm] = useState("");
  const normalize = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase()
      .replaceAll("đ", "d")
      .trim();
  const query = normalize(term);
  const deck = book.cards.filter((c) =>
    normalize(
      c.name + " " + clubOf(c.club).name + " " + c.edition + " #" + serial(c),
    ).includes(query),
  );
  return (
    <Modal
      title={"Tỉ lệ thẻ · " + book.short + " " + book.season}
      close={close}
    >
      <p className="note">
        Mỗi pack chọn độc lập 1 trong {book.cards.length} thẻ. Thẻ đã có vẫn có
        thể xuất hiện. Tỉ lệ dưới đây được làm tròn đến 3 chữ số thập phân.
      </p>
      <label className="search rate-search">
        <Search size={17} />
        <input
          type="search"
          aria-label="Tìm trong pack"
          placeholder="Tìm cầu thủ, CLB hoặc số thẻ…"
          value={term}
          onChange={(e) => setTerm(e.target.value)}
        />
      </label>
      <div className="rate-scroll">
        {deck.map((c) => (
          <div key={c.id} className="rate-row">
            <ClubBadge id={c.club} />
            <span>
              <strong>{c.name}</strong>
              <small>
                #{serial(c)} · {clubOf(c.club).name} · {c.edition}
              </small>
            </span>
            <b>{packPercentage(c)}</b>
          </div>
        ))}
        {!deck.length && (
          <p className="note">Không tìm thấy thẻ trong mùa này.</p>
        )}
      </div>
    </Modal>
  );
}

export function PackShelf() {
  const { account } = useCam(),
    [selected, choose] = useState(""),
    [rates, viewRates] = useState<CollectionKey | null>(null),
    packs = account?.packs ?? [],
    history = packs.filter((p) => p.opened !== null),
    active = packs.find((p) => p.code === selected);
  return (
    <section className="pack-shelf">
      <div className="pack-heading">
        <h2>Pack thẻ cầu thủ</h2>
        {account && (
          <span className="chip">{packs.length - history.length} chưa mở</span>
        )}
      </div>
      <div className="season-packs">
        {collectionList.map((b) => {
          const waiting = packs.filter(
              (p) => p.series === b.id && p.opened === null,
            ),
            opened = history.filter((p) => p.series === b.id);
          return (
            <div className={"pack-entry " + b.id} key={b.id}>
              <Foil season={b.id} />
              <div className="pack-text">
                <small>
                  {b.league}
                  {waiting.length > 0 && ` · Còn ${waiting.length} pack`}
                </small>
                <h3>{packName(b.id)}</h3>
                <ul>
                  <li>
                    <Layers />1 trong {b.cards.length} thẻ
                  </li>
                  <li>
                    <Coins />
                    100–200 bánh bao
                  </li>
                </ul>
                <button
                  type="button"
                  className="pack-rates"
                  aria-label={"Tỉ lệ thẻ " + b.short + " " + b.season}
                  onClick={() => viewRates(b.id)}
                >
                  Tỉ lệ từng thẻ
                </button>
                {waiting.length ? (
                  <button
                    className="btn coral"
                    onClick={() => choose(waiting[0].code)}
                  >
                    {waiting.length > 1 ? "Mở 1 pack" : "Mở pack"}
                    <ChevronRight size={17} />
                  </button>
                ) : opened.length ? (
                  <button
                    className="pack-review"
                    onClick={() => choose(opened[0].code)}
                  >
                    <Check size={15} /> Xem quà đã nhận
                  </button>
                ) : !account && b.id === "laliga-2627" ? (
                  <Login text="Đăng nhập nhận pack" />
                ) : !account && b.id === nbaSeries ? (
                  <Login text="Đăng nhập nhận pack" />
                ) : !account && b.id === premierGift.series ? (
                  <Login
                    text={`Đăng nhập nhận ${premierGift.codes.length} pack`}
                  />
                ) : !account && b.id === welcome.series ? (
                  <Login text="Đăng nhập nhận pack" />
                ) : (
                  <span className="pack-unavailable">
                    <LockKeyhole size={14} /> Chưa có trong túi
                  </span>
                )}
              </div>
            </div>
          );
        })}
      </div>
      <p className="note">
        Mỗi tài khoản nhận quà chào sân gồm pack La Liga 2026/27, NBA 2026/27,{" "}
        {premierGift.codes.length} pack EPL 2026/27 và 1 pack C1 2026/27. Số bản
        trùng hiện ở góc thẻ trong sổ. Dự đoán đúng mỗi trận có nhãn Pack trong{" "}
        <LinkTo p="matches" className="textlink">
          Cảm. bóng
        </LinkTo>{" "}
        để nhận thêm một pack của giải đó.
      </p>
      {history.length > 0 && (
        <details className="pack-log">
          <summary>Lịch sử mở pack ({history.length})</summary>
          {history.map((p) => (
            <button key={p.code} onClick={() => choose(p.code)}>
              <span>
                <b>{packName(p.series)}</b>
                <small>
                  {stampDay(p.opened!)} · {cardOf(p.card!)?.name}
                  {p.code.startsWith("match/") ? " · Cảm. bóng" : ""}
                  {p.duplicate ? " · Thẻ trùng" : ""}
                </small>
              </span>
              <span>+{p.buns} bánh bao</span>
              <ChevronRight size={16} />
            </button>
          ))}
        </details>
      )}
      {rates && <PackRates series={rates} close={() => viewRates(null)} />}
      {active && <OpenPack pack={active} close={() => choose("")} />}
    </section>
  );
}
function ReleaseArt() {
  return (
    <div className="release-art">
      <div>
        <span> CẢM. &nbsp; / &nbsp; 12/12/2026</span>
        <strong>
          Khui pack,
          <br /> mở sổ thẻ<span>.</span>
        </strong>
      </div>
      <div className="release-duo">
        <Foil season="epl-2324" />
        <Foil season="ucl-2627" />
      </div>
    </div>
  );
}
function ReleaseNotes() {
  return (
    <ul className="release-notes">
      <li>
        <Gift />
        <span>
          <b>Quà đăng nhập</b>Nhận 1 pack C1 2026/27 trong Túi đồ. Xé pack để
          nhận 1 thẻ và 100–200 bánh bao.
        </span>
      </li>
      <li>
        <Layers />
        <span>
          <b>Thẻ của tôi</b>Mở sổ theo mùa thẻ hoặc CLB. Những ô tối màu là các
          thẻ bạn còn thiếu.
        </span>
      </li>
      <li>
        <Backpack />
        <span>
          <b>Ảnh đại diện và khung thẻ</b>Chọn ảnh từ điện thoại rồi đeo khung
          có số áo, logo CLB và họa tiết mùa giải.
        </span>
      </li>
    </ul>
  );
}
function UpdateArt() {
  const deck = collections["ucl-2627"].cards;
  return (
    <div className="release-art update-turf">
      <div>
        <span>CẢM. &nbsp; / &nbsp; 12/12/2026</span>
        <strong>
          Sưu tầm thẻ,
          <br />
          nhận quà<span>.</span>
        </strong>
      </div>
      <div className="release-stack" aria-hidden="true">
        <CardFace data={deck[3]} />
        <CardFace data={deck[25]} />
      </div>
    </div>
  );
}
function UpdateNotes() {
  return (
    <ul className="release-notes">
      <li>
        <Gift />
        <span>
          <b>Quà theo mùa thẻ</b>Sưu tầm 10, 20, 30 thẻ khác nhau để nhận 100,
          200, 300 bánh bao. Còn có quà khi hoàn thành cả bộ.
        </span>
      </li>
      <li>
        <Layers />
        <span>
          <b>Thẻ trùng</b>Số trong vòng tròn đỏ cho biết bạn có bao nhiêu bản.
          Xem tỉ lệ từng thẻ trong Túi đồ.
        </span>
      </li>
      <li>
        <Shirt />
        <span>
          <b>Đội hình và Cảm. bóng</b>Trên sân mới, tên cầu thủ nằm dưới thẻ.
          Xem lịch thi đấu trong mục Cảm. bóng.
        </span>
      </li>
    </ul>
  );
}

function LaLigaUpdate() {
  return (
    <>
      <LaLigaPoster compact />
      <ul className="release-notes">
        <li>
          <Gift />
          <span>
            <b>Quà chào sân La Liga 2026/27</b>Mỗi tài khoản nhận pack miễn phí
            trong Túi đồ. Mở pack để thêm thẻ vào album.
          </span>
        </li>
        <li>
          <Layers />
          <span>
            <b>{laligaCards.length} thẻ Base mới · 20 CLB</b>Mỗi CLB Tây Ban
            Nha có 15 cầu thủ. Cứ 3 ngày điểm danh tích lũy, bạn được chọn thêm
            1 thẻ Base.
          </span>
        </li>
        <li>
          <Shirt />
          <span>
            <b>Khung thẻ &amp; đại diện mới</b>Chạm vào thẻ để xem chân dung, số
            áo và thống kê sau vòng 16. Dùng thẻ đã có làm khung đại diện.
          </span>
        </li>
      </ul>
    </>
  );
}

function PremierUpdate() {
  return (
    <>
      <PremierPoster compact />
      <ul className="release-notes">
        <li>
          <Gift />
          <span>
            <b>Tặng {premierGift.codes.length} pack EPL 2026/27 miễn phí</b>
            Mỗi tài khoản nhận quà một lần. Đăng nhập và vào Túi đồ để mở từng
            pack.
          </span>
        </li>
        <li>
          <Layers />
          <span>
            <b>300 thẻ Base mới</b>Mỗi CLB có 15 cầu thủ. Cứ 3 ngày điểm danh
            tích lũy, bạn được chọn thêm 1 thẻ Base.
          </span>
        </li>
        <li>
          <Shirt />
          <span>
            <b>Khung thẻ mới</b>Chạm vào thẻ để xem chân dung, số áo và thống kê
            sau vòng 14. Dùng thẻ đã có làm khung đại diện.
          </span>
        </li>
      </ul>
    </>
  );
}

function NbaUpdate() {
  return (
    <>
      <NbaPoster compact />
      <ul className="release-notes">
        <li>
          <Gift />
          <span>
            <b>Tặng 1 pack NBA 2026/27</b>Mỗi tài khoản nhận một pack miễn phí
            trong Túi đồ. Mở pack để thêm thẻ vào album.
          </span>
        </li>
        <li>
          <Ball />
          <span>
            <b>{nbaCards.length} thẻ bóng rổ · 30 đội</b>Tìm theo đội, miền hoặc
            vị trí. Chạm vào thẻ để xem điểm, rebound và kiến tạo mỗi trận.
          </span>
        </li>
        <li>
          <Shirt />
          <span>
            <b>Đội hình trong mơ</b>Chọn 5 thẻ NBA, chỉ định đội trưởng và tải
            ảnh sân bóng rổ về máy.
          </span>
        </li>
      </ul>
    </>
  );
}
function FanAnnouncement() {
  return (
    <div className="fr-release">
      <img src="/fan/room.webp" alt="Phòng mẫu Arsenal với năm thẻ và bộ cúp" />
      <h2>My Fan Room</h2>
      <p>
        Chọn trang phục sân nhà của 126 đội. Xoay nhân vật 3D, phối đồ và trưng
        bày 5 thẻ yêu thích trong phòng riêng.
      </p>
      <p>
        <b>Quà phiên bản 1.5</b> · Tặng 8 rương, mỗi loại một rương. Khám phá
        756 mẫu, 5 cấp độ và quầy đấu giá vật phẩm.
      </p>
      <p>
        <b>Cảm. bóng</b> · Đoán đúng ở bất kỳ giải nào để nhận 1 rương. EPL, La
        Liga, C1 và NBA còn tặng thêm pack cầu thủ. Cửa hàng chỉ còn hai quầy đấu
        giá.
      </p>
    </div>
  );
}
export function ReleasePopup({ close }: { close: () => void }) {
  return (
    <Modal title="Cảm. · Bản cập nhật 1.5" close={close}>
      <FanAnnouncement />
      <LinkTo p="studio" className="btn coral full" onClick={close}>
        Vào Fan Room
      </LinkTo>
      <div className="release-foot">
        <LinkTo
          p="bag"
          args={{ muc: "ruong" }}
          className="textlink"
          onClick={close}
        >
          Xem rương
        </LinkTo>
        <LinkTo p="updates" className="textlink" onClick={close}>
          Lịch sử cập nhật
        </LinkTo>
        <button onClick={close} className="textlink">
          Đã hiểu
        </button>
      </div>
    </Modal>
  );
}
export function Updates() {
  return (
    <section className="update-history">
      <span className="eyebrow">Cảm. · Phiên bản {release.version}</span>
      <h1>Lịch sử cập nhật</h1>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.6</h2>
          <small>15/12/2026</small>
        </div>
        <LaLigaUpdate />
        <div className="release-foot">
          <LinkTo
            p="album"
            args={{ bo: "laliga-2627" }}
            className="btn primary"
          >
            Mở sổ La Liga 2026/27
          </LinkTo>
          <LinkTo p="bag" className="textlink">
            Túi đồ
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.5</h2>
          <small>14/12/2026</small>
        </div>
        <FanAnnouncement />
        <div className="fr-action">
          <LinkTo p="studio" className="btn coral">
            Vào Fan Room
          </LinkTo>
          <LinkTo p="bag" args={{ muc: "ruong" }} className="textlink">
            Xem rương
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Cảm. bóng miễn phí và đấu giá thẻ</h2>
          <small>13/12/2026</small>
        </div>
        <p>
          Chọn một kết quả trước giờ thi đấu, không giới hạn số trận. Dự đoán
          đúng EPL, C1 hoặc NBA sẽ nhận một pack mùa 2026/27 của giải đó. Xem
          thành tích và chuỗi đúng trên bảng xếp hạng.
        </p>
        <p>
          Phiếu dư được đổi một lần thành 100 bánh bao mỗi phiếu, trừ lượt miễn
          phí hằng ngày. Xem biên nhận ở trang Cá nhân.
        </p>
        <p>
          Quầy thẻ đấu giá từng thẻ từ 1.500 bánh bao. Mỗi bước tăng 50. Số bánh
          bao được giữ khi bạn dẫn giá và trả lại ngay khi có người vượt giá.
        </p>
        <div className="release-foot">
          <LinkTo p="matches" className="btn primary">
            Cảm. bóng
          </LinkTo>
          <LinkTo p="shop" className="textlink">
            Đấu giá thẻ
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.4</h2>
          <small>12/12/2026</small>
        </div>
        <NbaUpdate />
        <div className="release-foot">
          <LinkTo p="album" args={{ bo: nbaSeries }} className="btn primary">
            Mở album NBA
          </LinkTo>
          <LinkTo p="squad" args={{ mon: "nba" }} className="textlink">
            Xếp đội
          </LinkTo>
          <LinkTo p="bag" className="textlink">
            Túi đồ
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.3</h2>
          <small>12/12/2026</small>
        </div>
        <PremierUpdate />
        <div className="release-foot">
          <LinkTo p="album" args={{ bo: "epl-2627" }} className="btn primary">
            Mở sổ EPL 2026/27
          </LinkTo>
          <LinkTo p="bag" className="textlink">
            Vào Túi đồ
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.2</h2>
          <small>12/12/2026</small>
        </div>
        <UpdateArt />
        <UpdateNotes />
        <p className="note">
          Thẻ đã có được tính vào tiến độ. Khi đủ một mùa, nhận thêm 500 bánh
          bao cho EPL 2023/24 hoặc 1.000 bánh bao cho C1 2026/27.
        </p>
        <div className="release-foot">
          <LinkTo p="album" className="btn primary">
            Thẻ của tôi
          </LinkTo>
          <LinkTo p="squad" className="textlink">
            Xem đội hình
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <div className="pack-heading">
          <h2>Phiên bản 1.1</h2>
          <small>12/12/2026</small>
        </div>
        <ReleaseArt />
        <ReleaseNotes />
        <p className="note">
          Chạm dấu hỏi cạnh số dư để xem cách kiếm và sử dụng bánh bao.
        </p>
        <div className="release-foot">
          <LinkTo className="btn primary" p="bag">
            Mở túi đồ
          </LinkTo>
          <LinkTo p="album" className="textlink">
            Xem sổ thẻ
          </LinkTo>
        </div>
      </article>
      <article className="panel">
        <h2>Phiên bản 1.0</h2>
        <p>
          Ra mắt Cảm. với 36 thẻ Premier League 2023/24, 72 thẻ Champions League
          2026/27, kho thẻ CLB, đội hình và Fan Room.
        </p>
      </article>
    </section>
  );
}
