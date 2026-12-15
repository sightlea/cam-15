"use client";
import { useState } from "react";
import {
  BookOpen,
  Check,
  Bookmark,
  Layers,
  Gift,
  Flag,
  CalendarDays,
  Goal,
} from "lucide-react";
import { unlockDays, requiredBase } from "../../lib/collection-rules";
import { portraitSources } from "../../lib/portraits";
import { serial, release, packPercentage } from "../../lib/pack";
import { StandPeek } from "./stand";
import { PackLink } from "./packs";
import { SeasonBillboard, NbaPoster } from "./nba-poster";
import {
  nbaDate,
  nbaSeries,
  nbaById,
  nbaCards,
  nbaIndex,
} from "../../lib/nba-2026";
import { PremierPoster } from "./premier-poster";
import { LaLigaPoster } from "./laliga-poster";
import { premierStats, premierSnapshot } from "../../lib/epl-2026";
import { laligaSnapshot, laligaStats } from "../../lib/laliga-2026";
import { uclDate, uclStatsSource, uclMatchday } from "../../lib/ucl-2026";
import {
  cards,
  clubs,
  questions,
  type Card,
  collections,
  cardLabel,
  isStarter,
  eplClubs,
} from "../../lib/catalog";

import {
  CardButton,
  CardFace,
  ClubBadge,
  LinkTo,
  Login,
  Modal,
  PageTitle,
  Section,
  clubOf,
  CopyBadge,
  ownedCard,
  positionNames,
  useCam,
  tone,
} from "./context";
export function Home() {
  const { account: a } = useCam(),
    collection = a?.owned.filter((o) => o.kind === "card").length ?? 0,
    featured = [201939, 203507, 1628983, 2544].map(nbaById);
  return (
    <>
      <RoomBanner />
      <SeasonBillboard />
      <PackLink />
      <div className="homestrip">
        <LinkTo p="album">
          <Layers />
          <span>
            <strong>
              {collection} / {cards.length}
            </strong>
            <small>Thẻ của tôi</small>
          </span>
        </LinkTo>
        <LinkTo p="journey">
          <BookOpen />
          <span>
            <strong>
              {a?.solved.length ?? 0} / {questions.length}
            </strong>
            <small>Chặng đã hoàn thành</small>
          </span>
        </LinkTo>
        <LinkTo p="matches">
          <Goal />
          <span>
            <strong>Cảm. bóng</strong>
            <small>Miễn phí · Không giới hạn trận</small>
          </span>
        </LinkTo>
      </div>
      {a && !a.starter && (
        <div className="callout">
          <div>
            <b>Chọn ba thẻ đầu tiên</b>
            <p>Chọn ba thẻ EPL 2023/24 của một CLB và nhận áo khán đài.</p>
          </div>
          <LinkTo p="profile" args={{ start: "1" }} className="btn primary">
            Chọn thẻ
          </LinkTo>
        </div>
      )}
      <StandPeek />
      <Section
        title="Thẻ NBA tiêu điểm"
        action={
          <LinkTo p="album" args={{ bo: nbaSeries }} className="textlink">
            Xem album
          </LinkTo>
        }
      >
        <div className="cardgrid homecards">
          {featured.map((c) => (
            <CardButton c={c} key={c.id} />
          ))}
        </div>
      </Section>
      <Section
        title="Khám phá câu lạc bộ"
        action={
          <LinkTo p="album" args={{ view: "clubs" }} className="textlink">
            Xem {clubs.length} CLB
          </LinkTo>
        }
      >
        <div className="clubrow">
          {["arsenal", "man-city", "man-utd", "nba-lal", "nba-sas", "nba-gsw"]
            .map(clubOf)
            .map((c) => (
              <LinkTo
                key={c.id}
                p="album"
                args={{ club: c.id }}
                className="clubtile"
              >
                <ClubBadge id={c.id} />
                <strong>{c.name}</strong>
                <small>{cards.filter((x) => x.club === c.id).length} thẻ</small>
              </LinkTo>
            ))}
        </div>
      </Section>
      <div className="twocol">
        <section className="panel accentpanel">
          <CalendarDays />
          <h2>Điểm danh tháng này</h2>
          <p>
            Đã ghi nhận {a?.attendance.length ?? 0} ngày. Thưởng thêm tại các
            mốc 7, 14, 21 và 28 ngày.
          </p>
          <LinkTo p="tasks" className="btn outline">
            Mở điểm danh
          </LinkTo>
        </section>
        <section className="panel">
          <Gift />
          <h2>Quà khai mạc</h2>
          <p>
            Mã <strong>CAMKHAIMAC</strong> tặng khung hồ sơ Khai mạc và 100 bánh
            bao.
          </p>
          <LinkTo
            p="gift"
            args={{ code: "CAMKHAIMAC" }}
            className="btn outline"
          >
            Xem quà
          </LinkTo>
        </section>
      </div>
    </>
  );
}
export function CardDetail({ c, close }: { c: Card; close: () => void }) {
  const [back, flip] = useState(false);
  const ctx = useCam(),
    owned = ctx.account?.owned.find((o) => o.item === c.id),
    days = ctx.account?.collectionDays ?? 0,
    needed = unlockDays(c),
    bases = requiredBase(c),
    missing = bases.filter((id) => !ownedCard(ctx.account, id)),
    variants = cards.filter(
      (x) => x.id !== c.id && x.name === c.name && x.club === c.club,
    ),
    premier = c.collection === "epl-2627",
    laliga = c.collection === "laliga-2627",
    photo = c.portrait ?? portraitSources[c.id.replace(/-heroes$/, "")],
    pinned = ctx.account?.pins.includes(c.id);
  return (
    <Modal title={c.name} close={close} wide>
      <div className="carddetail">
        <button
          className="flipbutton"
          onClick={() => flip(!back)}
          aria-label={back ? "Xem mặt trước" : "Lật thẻ"}
        >
          <span className={"flipwrap " + (back ? "flipped" : "")}>
            <span className="flipfront">
              <CardFace data={c} />
              <CopyBadge count={owned?.copies ?? 0} />
            </span>
            <span className="flipback" style={tone(clubOf(c.club).color)}>
              <b>
                Cảm<span>.</span>
              </b>
              <strong>{c.short}</strong>
              <span>{cardLabel(c)}</span>
              <small>
                {clubOf(c.club).short} / {serial(c)}
              </small>
            </span>
          </span>
          <small>{back ? "Xem mặt trước" : "Lật thẻ"}</small>
        </button>
        <div>
          <span className="eyebrow">
            {c.edition === "Base" ? "Thẻ Base" : c.edition + " · " + c.rarity} ·
            #{serial(c)}
          </span>
          <h3>
            <LinkTo
              p="album"
              args={{ club: c.club }}
              onClick={close}
              title="Xem kho thẻ CLB"
            >
              {clubOf(c.club).name} <span className="textlink">Kho CLB</span>
            </LinkTo>
          </h3>
          <dl className="facts">
            {[
              ["Mùa giải", collections[c.collection].short + " " + c.season],
              ["Số áo", String(c.number)],
              [
                "Vị trí",
                c.hoops
                  ? c.position + " · " + positionNames[c.position]
                  : positionNames[c.position],
              ],
              ...(c.hoops ? [["Chiều cao", c.hoops.cm + " cm"]] : []),
              ["Quốc tịch", c.country],
              ["Tỉ lệ trong pack", packPercentage(c)],
              ["Số bản đã có", String(owned?.copies ?? 0)],
            ].map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
          {c.hoops && (
            <div className="stat-block nba-stat">
              <small>NBA 2026/27 · Trung bình mỗi trận · {nbaDate}</small>
              {c.hoops.pts === null ? (
                <p>Chưa có thống kê mùa này.</p>
              ) : (
                <dl className="card-stats">
                  {[
                    ["Điểm", c.hoops.pts],
                    ["Rebound", c.hoops.reb],
                    ["Kiến tạo", c.hoops.ast],
                  ].map(([k, v]) => (
                    <div key={String(k)}>
                      <dt>{k}</dt>
                      <dd>
                        {typeof v === "number"
                          ? v.toLocaleString("vi-VN", {
                              minimumFractionDigits: 1,
                            })
                          : "–"}
                      </dd>
                    </div>
                  ))}
                </dl>
              )}
            </div>
          )}
          {c.stats && (
            <div className="stat-block">
              <small>
                {laliga
                  ? "La Liga EA Sports · " + laligaSnapshot
                  : "Vòng phân hạng · Lượt 1–" + uclMatchday + " · " + uclDate}
              </small>
              <dl className="card-stats">
                {[
                  ["Trận", c.stats.matches],
                  ["Phút", c.stats.minutes],
                  ...(c.position === "GK"
                    ? [
                        ["Cứu thua", c.stats.saves],
                        ["Sạch lưới", c.stats.cleanSheets],
                      ]
                    : [
                        ["Bàn", c.stats.goals],
                        ["Kiến tạo", c.stats.assists],
                      ]),
                  [
                    "Điểm",
                    c.stats.rating.toLocaleString("vi-VN", {
                      minimumFractionDigits: 2,
                      maximumFractionDigits: 2,
                    }),
                  ],
                ].map(([k, v]) => (
                  <div key={k}>
                    <dt>{k}</dt>
                    <dd>{v ?? "–"}</dd>
                  </div>
                ))}
              </dl>
            </div>
          )}
          {premier && (
            <small className="note">Premier League · {premierSnapshot}</small>
          )}
          <p>{c.fact}</p>
          <div className="source-links">
            <a
              className="textlink"
              href={c.source}
              target="_blank"
              rel="noreferrer"
            >
              {c.hoops
                ? "Hồ sơ NBA"
                : premier
                  ? "Hồ sơ Premier League"
                  : laliga
                    ? "Hồ sơ La Liga"
                    : c.stats
                      ? "Hồ sơ UEFA"
                      : "Nguồn tư liệu"}
            </a>
            {c.stats && !laliga && (
              <a
                className="textlink"
                href={uclStatsSource}
                target="_blank"
                rel="noreferrer"
              >
                Số liệu FotMob
              </a>
            )}
            {laliga && (
              <a
                className="textlink"
                href={laligaStats}
                target="_blank"
                rel="noreferrer"
              >
                Thống kê La Liga
              </a>
            )}
            {premier && (
              <a
                className="textlink"
                href={premierStats}
                target="_blank"
                rel="noreferrer"
              >
                Thống kê FPL
              </a>
            )}
            {c.hoops && (
              <a
                href={c.hoops.roster}
                className="textlink"
                target="_blank"
                rel="noreferrer"
              >
                Danh sách đội
              </a>
            )}
            {photo && (
              <a
                className="textlink"
                href={photo}
                target="_blank"
                rel="noreferrer"
              >
                {premier || laliga || c.hoops
                  ? "Ảnh cầu thủ"
                  : "Ảnh tham chiếu"}
              </a>
            )}
          </div>
          <small className="note">
            {c.hoops ? (
              <>
                <a href={nbaIndex} target="_blank" rel="noreferrer">
                  Số liệu NBA.com
                </a>{" "}
                · Ảnh từ {c.hoops.photoSource}.
              </>
            ) : premier ? (
              "Ảnh từ Premier League. Số liệu chốt sau vòng 14, kiến tạo tính theo FPL."
            ) : laliga ? (
              "Ảnh từ La Liga. Số liệu chốt sau vòng 16."
            ) : (
              <>Tranh minh họa AI dựa trên ảnh thật của {c.name}.</>
            )}
          </small>
        </div>
      </div>
      {owned && (
        <div className="variant-links">
          <strong>Khung đại diện</strong>
          <button
            disabled={ctx.busy}
            onClick={() =>
              ctx.act({
                action: "avatar",
                frame: ctx.account?.equipped.frame === c.id ? "" : c.id,
              })
            }
          >
            {ctx.account?.equipped.frame === c.id
              ? "Tháo khung"
              : "Dùng khung thẻ này"}
          </button>
          <LinkTo
            p="profile"
            args={{ photo: "1" }}
            onClick={close}
            className="textlink"
          >
            Xem khung
          </LinkTo>
        </div>
      )}
      {variants.length > 0 && (
        <div className="variant-links">
          <strong>Phiên bản khác</strong>
          {variants.map((v) => (
            <button type="button" key={v.id} onClick={() => ctx.card(v.id)}>
              {cardLabel(v)}
              {v.edition === "Base" ? " · Base" : ""}
            </button>
          ))}
        </div>
      )}
      <div className="detailfoot">
        <p>
          <b>{owned ? "Trong bộ sưu tập" : "Cách mở thẻ"}</b>
          <br />
          {owned ? (
            owned.source === "Hành trình CLB" ? (
              "Đã nhận ở phiên bản trước"
            ) : (
              owned.source
            )
          ) : (
            <>
              {bases.length > 0 && (
                <>
                  {bases.length - missing.length}/{bases.length} thẻ Base EPL
                  2023/24 của {clubOf(c.club).name} ·{" "}
                </>
              )}
              {Math.min(days, needed)}/{needed} ngày tích lũy.
              {missing.length > 0
                ? " Cần thêm " +
                  missing.length +
                  " thẻ Base EPL 2023/24 của CLB."
                : days < needed
                  ? " Điểm danh thêm " + (needed - days) + " ngày để mở thẻ."
                  : " Dùng " + needed + " ngày tích lũy để nhận thẻ này."}
            </>
          )}
        </p>
        {owned ? (
          <button
            className="btn outline"
            disabled={ctx.busy}
            onClick={() => {
              const pins = ctx.account!.pins;
              if (!pinned && pins.length >= 5) {
                ctx.toast(
                  "Hãy bỏ ghim một thẻ. Hồ sơ trưng bày tối đa năm thẻ.",
                );
                return;
              }
              void ctx.act({
                action: "pins",
                cards: pinned
                  ? pins.filter((id) => id !== c.id)
                  : [...pins, c.id],
              });
            }}
          >
            <Bookmark size={15} />
            {pinned ? "Bỏ ghim" : "Ghim lên hồ sơ"}
          </button>
        ) : !ctx.account ? (
          <Login />
        ) : missing.length > 0 ? (
          <LinkTo
            p="album"
            args={{ club: c.club }}
            className="btn primary"
            onClick={close}
          >
            Xem thẻ Base EPL
          </LinkTo>
        ) : days >= needed ? (
          <button
            disabled={ctx.busy}
            className="btn coral"
            onClick={() => ctx.act({ action: "collect", item: c.id })}
          >
            Nhận thẻ · {needed} ngày
          </button>
        ) : !ctx.account.starter && isStarter(c) ? (
          <LinkTo
            p="profile"
            args={{ start: "1" }}
            className="btn primary"
            onClick={close}
          >
            Chọn bộ khởi đầu
          </LinkTo>
        ) : (
          <LinkTo p="tasks" className="btn primary" onClick={close}>
            Mở điểm danh
          </LinkTo>
        )}
      </div>
    </Modal>
  );
}
export { Album } from "./albums";
export function Journey() {
  const ctx = useCam(),
    club =
      eplClubs.find(
        (t) => t.id === (ctx.query.get("club") ?? ctx.account?.favorite),
      ) ?? eplClubs[0],
    steps = questions.filter((z) => z.club === club.id),
    [active, setActive] = useState(""),
    [answer, setAnswer] = useState(-1);
  const z = steps.find((s) => s.id === active);
  return (
    <>
      <PageTitle kicker="Fan Journey" title="Hành trình câu lạc bộ">
        Thử trí nhớ về từng câu lạc bộ qua ba chặng. Câu trả lời đúng được ghi
        vào bảng xếp hạng kiến thức.
      </PageTitle>
      <div className="tabs">
        {eplClubs.map((c) => (
          <LinkTo
            p="journey"
            args={{ club: c.id }}
            key={c.id}
            className={club.id === c.id ? "sel" : ""}
            onClick={() => setActive("")}
          >
            {c.name}
          </LinkTo>
        ))}
      </div>
      <section className="clubhead" style={tone(club.color)}>
        <ClubBadge id={club.id} />
        <div>
          <span className="eyebrow">Hồ sơ mùa 2023/24</span>
          <h2>{club.name}</h2>
          <p>{club.story}</p>
        </div>
      </section>
      <div className="journeylist">
        {steps.map((s, i) => {
          const done = ctx.account?.solved.includes(s.id),
            open = i === 0 || ctx.account?.solved.includes(steps[i - 1].id);
          return (
            <section className="panel quest" key={s.id}>
              <span className={"stepno " + (done ? "done" : "")}>
                {done ? <Check /> : String(i + 1).padStart(2, "0")}
              </span>
              <div>
                <span className="eyebrow">
                  Chặng {i + 1} · {done ? "Đã hoàn thành" : "Kiến thức CLB"}
                </span>
                <h3>{s.title}</h3>
                <p>{s.prompt}</p>
              </div>
              <button
                className="btn outline"
                disabled={!open}
                onClick={() => {
                  if (ctx.requireUser()) {
                    setAnswer(-1);
                    setActive(s.id);
                  }
                }}
              >
                {done ? "Ôn lại" : open ? "Trả lời" : "Chưa mở"}
              </button>
            </section>
          );
        })}
      </div>
      {z && (
        <Modal
          title={"Chặng " + (steps.indexOf(z) + 1) + " · " + club.short}
          close={() => setActive("")}
        >
          <p className="bigcopy">{z.prompt}</p>
          <div className="choices">
            {z.options.map((opt, i) => (
              <button
                key={opt}
                className={answer === i ? "sel" : ""}
                onClick={() => setAnswer(i)}
              >
                {opt}
              </button>
            ))}
          </div>
          <button
            className="btn primary full"
            disabled={ctx.busy || answer < 0}
            onClick={async () => {
              if (await ctx.act({ action: "quiz", question: z.id, answer }))
                setActive("");
            }}
          >
            Xác nhận câu trả lời
          </button>
        </Modal>
      )}
    </>
  );
}
function RoomBanner() {
  return (
    <div className="fr-announce">
      <img
        alt="Phòng trưng bày với 5 thẻ, trang phục sân nhà và kệ cúp"
        src="/fan/room.webp"
      />
      <div>
        <small>Cảm. 1.5</small>
        <h2>My Fan Room</h2>
        <p>
          Mặc áo đội mình yêu, trưng bày 5 thẻ và mở 8 rương quà trong Túi đồ.
        </p>
        <div className="fr-action">
          <LinkTo p="studio" className="btn coral">
            Vào phòng 3D
          </LinkTo>
          <LinkTo p="bag" args={{ muc: "ruong" }} className="textlink">
            Mở quà
          </LinkTo>
        </div>
      </div>
    </div>
  );
}
export function News() {
  return (
    <>
      <PageTitle kicker="Sự kiện" title="Mùa thẻ 2026/27" />
      <LaLigaPoster />
      <RoomBanner />
      <NbaPoster />
      <div className="callout">
        <div>
          <b>Quà chào sân NBA</b>
          <p>Mỗi tài khoản nhận 1 pack bóng rổ miễn phí.</p>
        </div>
        <LinkTo p="bag" className="btn primary">
          Vào Túi đồ
        </LinkTo>
      </div>
      <PremierPoster />
      <LinkTo p="updates" className="textlink">
        Xem lịch sử cập nhật · {release.version}
      </LinkTo>
      <div className="callout">
        <div>
          <b>UEFA Champions League 2026/27</b>
          <p>
            24 CLB, mỗi đội 3 thẻ minh họa toàn thân. Xem thông số sau lượt 6
            ngay trên thẻ.
          </p>
        </div>
        <LinkTo p="album" args={{ bo: "ucl-2627" }} className="btn coral">
          Mở bộ C1
        </LinkTo>
      </div>
      <div className="twocol">
        <div className="panel">
          <Gift />
          <h2>Quà chào sân</h2>
          <p>
            Nhập CAMKHAIMAC để nhận khung Khai mạc và 100 bánh bao. Xem trước
            từng món trước khi nhận.
          </p>
          <LinkTo p="gift" args={{ code: "CAMKHAIMAC" }} className="btn coral">
            Xem mã sự kiện
          </LinkTo>
        </div>
        <div className="panel">
          <Flag />
          <h2>Hành trình Premier League</h2>
          <p>
            Sáu CLB, 18 chặng kiến thức. Khám phá những cột mốc của từng đội và
            thử sức trên bảng xếp hạng kiến thức.
          </p>
          <LinkTo p="journey" className="btn outline">
            Chọn câu lạc bộ
          </LinkTo>
        </div>
      </div>
      <Section title="Lịch mở rộng bộ sưu tập">
        <div className="roadmap">
          {[
            [
              "Đang mở",
              "La Liga 2026/27",
              collections["laliga-2627"].cards.length +
                " thẻ La Liga EA Sports và 20 CLB Tây Ban Nha.",
            ],
            [
              "Đang mở",
              "NBA 2026/27",
              nbaCards.length + " thẻ bóng rổ, 30 đội và sân 5 người.",
            ],
            [
              "Đang mở",
              "EPL và Champions League",
              "300 thẻ EPL 2026/27, 72 thẻ C1 2026/27 và 36 thẻ EPL 2023/24.",
            ],
            [
              "Kế tiếp",
              "Các giải bóng đá lớn",
              "Bổ sung thẻ Serie A, Bundesliga và Ligue 1.",
            ],
            [
              "Tiếp theo",
              "Việt Nam & quốc tế",
              "V.League, đội tuyển Việt Nam và các giải đội tuyển.",
            ],
          ].map(([k, n, s]) => (
            <div key={n}>
              <span className="eyebrow">{k}</span>
              <h3>{n}</h3>
              <p>{s}</p>
            </div>
          ))}
        </div>
      </Section>
    </>
  );
}
