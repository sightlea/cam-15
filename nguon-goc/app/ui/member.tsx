"use client";
import { useEffect, useState } from "react";
import {
  Check,
  Gift,
  CalendarDays,
  Coins,
  UserRound,
  Shirt,
  Flag,
  House,
  Star,
  Frame,
  Bookmark,
  Settings,
  Camera,
  Users,
  Layers,
  Plus,
  Trophy,
} from "lucide-react";
import { Portrait, PortraitEditor } from "./avatar";
import { StandProfile } from "./stand-tools";
import { FanRoom } from "./fan/studio";
export { FanRoom };
import { legacySlots } from "../../lib/fan";
import { ChestBag, GoodsBag, ClubSets } from "./fan/chests";
import { CardShop } from "./card-shop";
import { PackShelf } from "./packs";
import { cards, clubs, eplClubs, isStarter } from "../../lib/catalog";
import {
  goods,
  slotNames,
  fanTitle,
  dailyTasks,
  weeklyTasks,
  type Good,
} from "../../lib/goods";
import {
  vietnamDay,
  formatNum,
  baseReward,
  milestones,
  milestoneBonus,
} from "../../lib/rules";
import {
  CardButton,
  CardFace,
  ClubBadge,
  GearArt,
  Login,
  LinkTo,
  Empty,
  Modal,
  PageTitle,
  Section,
  Wallet,
  BunHelp,
  cardOf,
  clubOf,
  itemName,
  stampDay,
  useCam,
  tone,
} from "./context";
export function Tasks() {
  const ctx = useCam(),
    a = ctx.account,
    day = a?.day ?? vietnamDay(),
    n = a?.attendance.length ?? 0,
    checked = !!a?.attendance.some((v) => v.day === day),
    [wk, setWk] = useState(false);
  const daily =
      a?.tasks ??
      dailyTasks.map((t) => ({ ...t, done: false, claimed: false })),
    weekly =
      a?.weekly ??
      weeklyTasks.map((t) => ({
        ...t,
        done: false,
        claimed: false,
        progress: 0,
      }));
  return (
    <>
      <PageTitle kicker="Hoạt động" title="Điểm danh & nhiệm vụ">
        Điểm danh thủ công mỗi ngày. Tiến độ trong tháng được giữ khi bạn vắng
        một ngày.
      </PageTitle>
      <div className="panel attendance">
        <div className="headingrow">
          <div>
            <span className="eyebrow">
              Tháng {day.slice(5, 7)} / {day.slice(0, 4)}
            </span>
            <h2>{n} ngày điểm danh</h2>
          </div>
          {a ? (
            <button
              className="btn coral"
              disabled={ctx.busy || checked}
              onClick={() => ctx.act({ action: "checkin" })}
            >
              {checked ? "Đã điểm danh" : "Điểm danh +" + baseReward(day)}
            </button>
          ) : (
            <Login />
          )}
        </div>
        <div className="milestones">
          {milestones.map((m) => (
            <div key={m} className={n >= m ? "filled" : ""}>
              <span>{n >= m ? <Check size={17} /> : <Gift size={17} />}</span>
              <b>{m} ngày</b>
              <small>+{formatNum(milestoneBonus(m))}</small>
            </div>
          ))}
        </div>
        <p className="muted">
          Thứ Hai–Thứ Bảy +100 bánh bao. Chủ nhật +500. Mỗi mốc tháng nhận thêm
          số bánh hiển thị.
        </p>
      </div>
      <div className="albumdays">
        <Layers size={21} />
        <div>
          <strong>
            {a
              ? a.collectionDays + " ngày tích lũy để chọn thẻ"
              : "Tích lũy ngày để chọn thẻ"}
          </strong>
          <p>
            Ngày điểm danh trên Cảm. được cộng dồn qua các tháng. Mở thẻ vẫn giữ
            nguyên tiến độ thưởng bánh bao.
          </p>
        </div>
        <LinkTo p="album" className="textlink">
          Mở album
        </LinkTo>
      </div>
      <Section title="Nhiệm vụ">
        <div className="tabs">
          <button className={!wk ? "sel" : ""} onClick={() => setWk(false)}>
            Hôm nay
          </button>
          <button className={wk ? "sel" : ""} onClick={() => setWk(true)}>
            Tuần này
          </button>
        </div>
        <div className="tasklist">
          {(wk ? weekly : daily).map((t) => (
            <div className="taskrow" key={t.id}>
              <span className={"taskicon " + (t.claimed ? "complete" : "")}>
                {t.claimed ? <Check /> : <Flag />}
              </span>
              <div>
                <strong>{t.label}</strong>
                <small>
                  +{formatNum(t.buns)} bánh bao · +{t.xp} EXP{" "}
                  {"progress" in t && "goal" in t
                    ? " · " +
                      Math.min(Number(t.progress), Number(t.goal)) +
                      "/" +
                      String(t.goal)
                    : ""}
                </small>
              </div>
              {t.done || t.claimed ? (
                <button
                  disabled={ctx.busy || t.claimed}
                  className="btn small outline"
                  onClick={() =>
                    ctx.act({
                      action: "task",
                      id: t.id,
                      period: wk ? "week" : "day",
                    })
                  }
                >
                  {t.claimed ? "Đã nhận" : "Nhận thưởng"}
                </button>
              ) : !a ? (
                <Login text="Đăng nhập" />
              ) : (
                <LinkTo
                  className="textlink"
                  p={
                    t.id === "match"
                      ? "matches"
                      : ["quiz", "quizzes", "journey"].includes(t.id)
                        ? "journey"
                        : ["discover", "clubs"].includes(t.id)
                          ? "album"
                          : "tasks"
                  }
                >
                  {t.id === "all" || (wk && ["visits", "tasks"].includes(t.id))
                    ? "Đang tích lũy"
                    : "Đi tới"}
                </LinkTo>
              )}
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
type GiftView = {
  code: string;
  buns: number;
  items: string[];
  until: string;
};
export function GiftDesk() {
  const ctx = useCam(),
    preset = ctx.query.get("code") ?? "",
    [value, setValue] = useState(preset),
    [preview, setPreview] = useState<GiftView | null>(null),
    [issue, setIssue] = useState(""),
    [working, setWorking] = useState(false);
  useEffect(() => {
    setValue(preset);
    setPreview(null);
    setIssue("");
  }, [preset]);
  async function look() {
    if (!ctx.requireUser()) return;
    setWorking(true);
    setPreview(null);
    setIssue("");
    try {
      const r = await fetch("/api/cam", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "preview", code: value }),
      });
      const d = (await r.json()) as { message: string; gift: GiftView };
      if (!r.ok) throw Error(d.message || "Chưa kiểm tra được mã.");
      setPreview(d.gift);
    } catch (e) {
      setIssue((e as Error).message);
    } finally {
      setWorking(false);
    }
  }
  return (
    <>
      <PageTitle kicker="Quầy sự kiện" title="Nhập mã quà tặng">
        Xem trước thẻ, đồ trang trí và bánh bao trong từng mã. Quà đã nhận được
        lưu vào tài khoản.
      </PageTitle>
      <div className="twocol">
        <section className="panel giftpanel">
          <Gift size={30} />
          <h2>Mã của bạn</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void look();
            }}
          >
            <label htmlFor="gift">Mã quà tặng</label>
            <input
              id="gift"
              className="codeinput"
              autoCapitalize="characters"
              autoComplete="off"
              maxLength={40}
              placeholder="CAMKHAIMAC"
              value={value}
              onChange={(e) => {
                setValue(e.target.value.toUpperCase());
                setPreview(null);
                setIssue("");
              }}
            />
            <button className="btn primary" disabled={working || !value.trim()}>
              {working ? "Đang kiểm tra…" : "Xem quà"}
            </button>
          </form>
          {issue && (
            <p role="alert" className="error">
              {issue}
            </p>
          )}
          {preview && (
            <div className="giftpreview">
              <strong>Quà từ {preview.code}</strong>
              <ul>
                {preview.buns > 0 && (
                  <li>{formatNum(preview.buns)} bánh bao</li>
                )}
                {preview.items.map((id) => (
                  <li key={id}>
                    {itemName(id)}
                    {ctx.account?.owned.some((o) => o.item === id)
                      ? " · đã sở hữu"
                      : ""}
                  </li>
                ))}
              </ul>
              <small>
                Hạn dùng {preview.until.split("-").reverse().join("/")}
              </small>
              <button
                className="btn coral"
                disabled={ctx.busy}
                onClick={async () => {
                  if (await ctx.act({ action: "redeem", code: preview.code })) {
                    setPreview(null);
                    setValue("");
                  }
                }}
              >
                Nhận quà
              </button>
            </div>
          )}
        </section>
        <section className="panel">
          <span className="eyebrow">Mã đang mở</span>
          <h2>Quà mùa khai mạc</h2>
          {[
            ["CAMKHAIMAC", "100 bánh bao và khung Khai mạc"],
            ["FANROOM", "Cờ tam giác và thẻ Base Bukayo Saka"],
          ].map(([k, v]) => (
            <button
              key={k}
              className="coupon"
              onClick={() => {
                setValue(k);
                setIssue("");
                setPreview(null);
                document.getElementById("gift")?.focus();
              }}
            >
              <b>{k}</b>
              <small>{v}</small>
            </button>
          ))}
          <p className="note">
            Mỗi tài khoản chỉ nhận được quà từ một mã một lần.
          </p>
        </section>
      </div>
      <Section title="Lịch sử nhận quà">
        {ctx.account?.gifts.length ? (
          <div className="list">
            {ctx.account.gifts.map((g) => (
              <div className="row between" key={g.code}>
                <strong>{g.code}</strong>
                <small>{stampDay(g.stamp)} · Đã nhận</small>
              </div>
            ))}
          </div>
        ) : (
          <Empty text="Chưa có mã quà tặng đã nhận." />
        )}
      </Section>
    </>
  );
}
export function Store({ inventory = false }: { inventory?: boolean }) {
  const ctx = useCam(),
    a = ctx.account,
    [category, setCategory] = useState("all"),
    [confirm, setConfirm] = useState<Good | null>(null);
  const requested = ctx.query.get("muc") || "";
  const tab = inventory
    ? requested || "pack"
    : ["ruong", "decor", "do"].includes(requested)
      ? "decor"
      : "cards";
  const showCards = !inventory && tab === "cards";
  const tabs = inventory
    ? [
        ["pack", "Pack cầu thủ"],
        ["ruong", "Rương vật phẩm"],
        ["mac", "Tủ đồ"],
        ["phong", "Đồ trang trí"],
        ["bo-clb", "Bộ CLB"],
        ["do", "Đồ nguyên bản"],
      ]
    : [
        ["cards", "Đấu giá thẻ"],
        ["decor", "Đấu giá vật phẩm"],
      ];
  const mine = (id: string) => a?.owned.find((o) => o.item === id);
  const isOn = (g: Good) =>
    (g.slot === "frame"
      ? a?.equipped.frame
      : a?.studio.look[legacySlots[g.slot]]) === g.id;
  const all = goods.filter(
    (g) =>
      (category === "all" || g.slot === category) &&
      (g.price === 0 || mine(g.id)),
  );
  return (
    <>
      <PageTitle
        kicker={inventory ? "Tài khoản" : "Thẻ & vật phẩm"}
        title={inventory ? "Túi đồ" : "Cửa hàng"}
      >
        {inventory
          ? "Quản lý pack cầu thủ, rương, trang phục và đồ trưng bày."
          : showCards
            ? "Mỗi phiên có 9 thẻ, mỗi thẻ một bản. Khởi điểm 1.500 bánh bao, bước giá 50."
            : "Mỗi phiên có 9 vật phẩm, đổi sau 6 giờ. Khởi điểm 1.500 bánh bao, bước giá 50."}
      </PageTitle>
      <div className="headingrow">
        {a ? (
          <Wallet balance={a.balance} />
        ) : (
          <Login text={inventory ? undefined : "Đăng nhập"} />
        )}
        <LinkTo p={inventory ? "shop" : "bag"} className="btn outline">
          {inventory ? "Mở cửa hàng" : "Mở túi đồ"}
        </LinkTo>
      </div>
      <nav
        className="market-nav fr-tabs"
        aria-label={inventory ? "Kho của tôi" : "Quầy hàng"}
      >
        {tabs.map(([id, label]) => (
          <LinkTo
            key={id}
            p={inventory ? "bag" : "shop"}
            args={{ muc: id }}
            className={tab === id ? "sel" : ""}
          >
            {label}
            {id === "ruong" && a?.studio.chests.some((c) => !c.opened) && (
              <span className="pack-dot" />
            )}
          </LinkTo>
        ))}
        <LinkTo p="studio">Fan Room 3D</LinkTo>
      </nav>
      {!inventory ? (
        <CardShop decor={!showCards} key={tab} />
      ) : tab === "ruong" ? (
        <ChestBag key={(a?.id || "guest") + (ctx.query.get("code") || "")} />
      ) : inventory && tab === "pack" ? (
        <PackShelf />
      ) : inventory && tab === "bo-clb" ? (
        <ClubSets />
      ) : inventory && ["mac", "phong"].includes(tab) ? (
        <GoodsBag decor={tab === "phong"} key={tab} />
      ) : (
        <>
          <div className="tabs">
            <button
              className={category === "all" ? "sel" : ""}
              onClick={() => setCategory("all")}
            >
              Tất cả đồ
            </button>
            {Object.entries(slotNames).map(([k, v]) => (
              <button
                className={category === k ? "sel" : ""}
                key={k}
                onClick={() => setCategory(k)}
              >
                {v}
              </button>
            ))}
            {inventory && <LinkTo p="album">Thẻ của tôi</LinkTo>}
          </div>
          <div className="shopgrid">
            {all.map((g) => (
              <button
                className="product"
                key={g.id}
                onClick={() => setConfirm(g)}
              >
                <GearArt g={g} />
                <span className="productbody">
                  <small>{slotNames[g.slot]}</small>
                  <strong>{g.name}</strong>
                  <span>
                    {mine(g.id)
                      ? isOn(g)
                        ? "Đang trang bị"
                        : "Đã sở hữu"
                      : "Miễn phí"}
                  </span>
                </span>
              </button>
            ))}
          </div>
          {!all.length && <Empty text="Chưa có vật phẩm trong mục này." />}
        </>
      )}
      {confirm && (
        <Modal title={confirm.name} close={() => setConfirm(null)}>
          <div className="roompreview">
            <FanRoom
              equipment={{ ...a?.equipped, [confirm.slot]: confirm.id }}
              look={
                a && confirm.slot !== "frame"
                  ? {
                      ...a.studio.look,
                      [legacySlots[confirm.slot]]: confirm.id,
                    }
                  : a?.studio.look
              }
              pins={a?.pins ?? []}
            />
            <span>Xem thử trong Fan Room</span>
          </div>
          <div className="row between">
            <span>{slotNames[confirm.slot]}</span>
            <b>{mine(confirm.id) ? "Đã sở hữu" : "Miễn phí"}</b>
          </div>
          {mine(confirm.id) && (
            <p className="note">Nguồn nhận · {mine(confirm.id)!.source}</p>
          )}
          <button
            className="btn coral full"
            disabled={ctx.busy}
            onClick={async () => {
              if (!ctx.requireUser()) return;
              const ok = await ctx.act(
                mine(confirm.id)
                  ? {
                      action: "equip",
                      item: confirm.id,
                      remove: isOn(confirm),
                    }
                  : { action: "buy", item: confirm.id },
              );
              if (ok) setConfirm(null);
            }}
          >
            {mine(confirm.id)
              ? isOn(confirm)
                ? "Tháo vật phẩm"
                : "Trang bị"
              : "Nhận áo miễn phí"}
          </button>
        </Modal>
      )}
    </>
  );
}
function Starter({ close }: { close: () => void }) {
  const ctx = useCam(),
    [club, setClub] = useState(
      eplClubs.find((c) => c.id === ctx.account?.favorite)?.id ?? "arsenal",
    ),
    [ids, setIds] = useState<string[]>([]);
  return (
    <Modal title="Chọn bộ khởi đầu" wide close={close}>
      <p>
        Chọn một CLB và ba thẻ Base EPL 2023/24. Bộ khởi đầu có thêm một áo khán
        đài.
      </p>
      <label>
        Câu lạc bộ
        <select
          value={club}
          onChange={(e) => {
            setClub(e.target.value);
            setIds([]);
          }}
        >
          {eplClubs.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </select>
      </label>
      <div className="startergrid">
        {cards
          .filter((c) => c.club === club && isStarter(c))
          .map((c) => (
            <button
              key={c.id}
              aria-pressed={ids.includes(c.id)}
              className={ids.includes(c.id) ? "selectedcard" : ""}
              onClick={() =>
                setIds((prev) =>
                  prev.includes(c.id)
                    ? prev.filter((id) => id !== c.id)
                    : prev.length < 3
                      ? [...prev, c.id]
                      : prev,
                )
              }
            >
              <CardFace data={c} />
              <small>
                {ids.includes(c.id) ? "✓ " : ""}
                {c.short}
              </small>
            </button>
          ))}
      </div>
      <button
        disabled={ctx.busy || ids.length !== 3}
        className="btn coral full"
        onClick={async () => {
          if (await ctx.act({ action: "starter", club, cards: ids })) close();
        }}
      >
        Nhận bộ khởi đầu ({ids.length}/3)
      </button>
    </Modal>
  );
}
export function Profile() {
  const ctx = useCam(),
    a = ctx.account,
    [edit, setEdit] = useState(false),
    [portrait, showPortrait] = useState(ctx.query.get("photo") === "1"),
    [start, setStart] = useState(ctx.query.get("start") === "1"),
    [name, setName] = useState(""),
    [fav, setFav] = useState(""),
    [pub, setPub] = useState(false);
  if (!a)
    return (
      <>
        <PageTitle title="Hồ sơ cổ động viên" />
        <div className="panel">
          <UserRound />
          <h2>
            {ctx.loading ? "Đang tải tài khoản…" : "Lưu bộ sưu tập của bạn"}
          </h2>
          <p>
            Đăng nhập để chọn CLB, nhận bộ ba thẻ đầu tiên và trưng bày đội
            hình.
          </p>
          <Login />
        </div>
      </>
    );
  const titles = [
    [5, "Tập sự"],
    [20, "Bình luận viên"],
    [50, "Chuyên gia"],
    [100, "Nhà tiên tri"],
  ] as const;
  const lv = fanTitle(a.xp),
    count = a.owned.filter((o) => o.kind === "card").length,
    rate = a.stats.settled
      ? Math.round((100 * a.stats.correct) / a.stats.settled)
      : 0;
  return (
    <>
      <PageTitle kicker="Cá nhân" title={a.name} />
      <div className="profilehead">
        <button
          className="profile-photo"
          onClick={() => showPortrait(true)}
          aria-label="Đổi ảnh và khung đại diện"
        >
          <Portrait fan={a} />
          <span>
            <Camera size={15} />
          </span>
        </button>
        <div>
          <span className="eyebrow">
            Cấp {lv.level} · {lv.name}
          </span>
          <h2>{a.favorite ? clubOf(a.favorite).name : "Chọn CLB yêu thích"}</h2>
          <small>
            Gia nhập {a.joined.split("-").reverse().join("/")} · {a.xp} EXP
          </small>
          <button
            className="textlink edit-photo-label"
            onClick={() => showPortrait(true)}
          >
            Đổi ảnh và khung
          </button>
        </div>
        <button
          className="btn outline"
          onClick={() => {
            setName(a.name);
            setFav(a.favorite);
            setPub(a.visible);
            setEdit(true);
          }}
        >
          <Settings size={16} />
          Sửa hồ sơ
        </button>
      </div>
      <StandProfile />
      {a.exchange && (
        <div className="credit-receipt">
          <Coins size={20} />
          <div>
            <strong>Đã cộng {formatNum(a.exchange.credit)} bánh bao</strong>
            <small>
              Đổi {a.exchange.packs + a.exchange.codes} phiếu dư × 100 bánh bao
              · {stampDay(a.exchange.stamp)}. Đã loại trừ lượt miễn phí hằng
              ngày.
            </small>
          </div>
        </div>
      )}
      <div className="statboxes">
        <div>
          <small className="balance-line">
            Khả dụng <BunHelp />
          </small>
          <b>{formatNum(a.balance)}</b>
          <small>
            bánh bao{a.held > 0 ? " · Đang giữ " + formatNum(a.held) : ""}
          </small>
        </div>
        <div>
          <small>Thẻ của tôi</small>
          <LinkTo p="album" className="profile-deck">
            <b>
              {count} / {cards.length}
            </b>
          </LinkTo>
          <small>thẻ đã sở hữu</small>
        </div>
        <div>
          <small>Thành tích Cảm</small>
          <b>
            {a.stats.correct} / {a.stats.settled}
          </b>
          <small>đúng · {rate}%</small>
        </div>
        <div>
          <small>Chuỗi đúng</small>
          <b>{a.stats.current}</b>
          <small>kỷ lục {a.stats.best}</small>
        </div>
      </div>
      {!a.starter && (
        <div className="callout">
          <div>
            <b>Ba thẻ Base đầu tiên</b>
            <p>Chọn cầu thủ của CLB bạn yêu thích.</p>
          </div>
          <button className="btn coral" onClick={() => setStart(true)}>
            Chọn thẻ
          </button>
        </div>
      )}
      <div className="profilelinks">
        {(
          [
            ["bag", "Túi đồ", Shirt],
            ["album", "Thẻ của tôi", Layers],
            ["updates", "Lịch sử cập nhật", Bookmark],
            ["squad", "Đội hình", Flag],
            ["gift", "Nhập mã", Gift],
            ["tasks", "Nhiệm vụ", CalendarDays],
            ["rank", "Xếp hạng", Trophy],
            ["community", "Cộng đồng", Users],
          ] as const
        ).map(([p, n, I]) => (
          <LinkTo p={p} key={p}>
            <I size={19} />
            {n}
          </LinkTo>
        ))}
      </div>
      <Section
        title="Fan Room"
        action={
          <LinkTo p="studio" className="textlink">
            Trang trí phòng
          </LinkTo>
        }
      >
        <FanRoom equipment={a.equipped} pins={a.pins} look={a.studio.look} />
      </Section>
      <Section
        title="Thẻ đã ghim"
        action={
          <LinkTo p="album" className="textlink">
            Mở album
          </LinkTo>
        }
      >
        {a.pins.length ? (
          <div className="cardgrid pins">
            {a.pins.map((id) => (
              <CardButton key={id} c={cardOf(id)!} />
            ))}
          </div>
        ) : (
          <Empty text="Mở một thẻ đã sở hữu và chọn Ghim lên hồ sơ." />
        )}
      </Section>
      <Section title="Danh hiệu Cảm">
        <div className="badges">
          {titles.map(([n, label]) => (
            <span key={n} className={a.stats.correct >= n ? "unlocked" : ""}>
              <Trophy size={17} />
              {label} · {n} trận đúng
            </span>
          ))}
          <span className={a.stats.best >= 10 ? "unlocked" : ""}>
            <Trophy size={17} />
            Thánh phán · 10 trận đúng liên tiếp
          </span>
        </div>
      </Section>
      <p className="note">
        ID · {a.id} &nbsp;·&nbsp;{" "}
        {a.visible ? "Hồ sơ công khai" : "Hồ sơ riêng tư"}
      </p>
      <a
        className="textlink"
        href="/signout-with-chatgpt?return_to=/"
        target="_top"
      >
        Đăng xuất
      </a>
      {portrait && <PortraitEditor close={() => showPortrait(false)} />}
      {edit && (
        <Modal title="Sửa hồ sơ" close={() => setEdit(false)}>
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (
                await ctx.act({
                  action: "profile",
                  name,
                  favorite: fav,
                  visible: pub,
                })
              )
                setEdit(false);
            }}
          >
            <button
              type="button"
              className="textlink"
              onClick={() => {
                setEdit(false);
                showPortrait(true);
              }}
            >
              Đổi ảnh và khung đại diện
            </button>
            <label>
              Biệt danh
              <input
                required
                minLength={2}
                maxLength={28}
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </label>
            <label>
              CLB yêu thích
              <select value={fav} onChange={(e) => setFav(e.target.value)}>
                <option value="">Chưa chọn</option>
                {clubs.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="checkbox">
              <input
                type="checkbox"
                checked={pub}
                onChange={(e) => setPub(e.target.checked)}
              />
              Cho phép cộng đồng xem ảnh đại diện, khung, thẻ ghim, đội hình và
              Fan Room
            </label>
            <button className="btn primary full" disabled={ctx.busy}>
              Lưu hồ sơ
            </button>
          </form>
        </Modal>
      )}
      {start && !a.starter && <Starter close={() => setStart(false)} />}
    </>
  );
}
