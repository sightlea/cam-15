"use client";
import { AlbumRewards } from "./album-rewards";
import { albumRewards } from "../../lib/album-rewards";
import { Binder, Slot } from "./binder";
import { PackLink } from "./packs";
import {
  nbaStars,
  nbaSeries,
  nbaDate,
  nbaIndex,
  nbaTeams,
} from "../../lib/nba-2026";
import { Ball } from "./nba-poster";
import { posterPlayers } from "./premier-poster";
import { laligaPosterPlayers } from "./laliga-poster";
import { serial } from "../../lib/pack";
import { useState } from "react";
import {
  ArrowRight,
  CalendarDays,
  ChevronRight,
  Gift,
  Search,
  Trophy,
} from "lucide-react";
import {
  cards,
  clubs,
  collectionList,
  eplCards,
  uclCards,
  type CollectionKey,
  type Card,
  type Club,
} from "../../lib/catalog";
import {
  uclDate,
  uclMatchday,
  uclStandings,
  uclStatsSource,
} from "../../lib/ucl-2026";
import {
  premierSquads,
  premierSnapshot,
  premierStats,
} from "../../lib/epl-2026";
import {
  laligaSnapshot,
  laligaSquads,
  laligaStats,
} from "../../lib/laliga-2026";
import { baseDays, heroDays } from "../../lib/collection-rules";
import {
  CardFace,
  ClubBadge,
  LinkTo,
  PageTitle,
  Empty,
  Section,
  clubOf,
  ownedCard,
  positionNames,
  useCam,
} from "./context";

const alphabetic = [...clubs].sort((a, b) =>
  a.name.localeCompare(b.name, "vi"),
);
function normalize(s: string) {
  return s
    .trim()
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replaceAll("đ", "d")
    .replaceAll("ø", "o")
    .replaceAll("ı", "i")
    .replace(/[^a-z0-9]+/g, "");
}
function matches(c: Card, term: string) {
  if (/^\d{1,3}$/.test(term)) return serial(c) === term.padStart(3, "0");
  const team = clubOf(c.club);
  return [team.name, team.short, team.id, c.name, c.short, c.country].some(
    (x) => normalize(x).includes(term),
  );
}
const countPlayers = (deck: Card[]) =>
  new Set(deck.map((c) => normalize(c.name))).size;
const countBooks = (deck: Card[]) =>
  new Set(deck.map((c) => c.collection)).size;

function Fan({ series }: { series: CollectionKey }) {
  const picks =
    series === nbaSeries
      ? nbaStars
      : series === "epl-2627"
        ? posterPlayers
        : series === "laliga-2627"
          ? laligaPosterPlayers
          : series === "epl-2324"
            ? [eplCards[5], eplCards[6], eplCards[12]]
            : [uclCards[0], uclCards[30], uclCards[3]];
  return (
    <div className="season-fan" aria-hidden="true">
      {picks.map((c) => (
        <CardFace data={c} key={c.id} />
      ))}
    </div>
  );
}
function Finder({
  text,
  setText,
}: {
  text: string;
  setText: (s: string) => void;
}) {
  return (
    <label className="search">
      <Search size={18} />
      <input
        type="search"
        aria-label="Tìm CLB, cầu thủ, quốc tịch hoặc số thẻ"
        placeholder="Cầu thủ, CLB, số thẻ…"
        value={text}
        onChange={(e) => setText(e.target.value)}
      />
    </label>
  );
}
function ClubVault({ team }: { team: Club }) {
  const { account } = useCam(),
    deck = cards.filter((c) => c.club === team.id),
    n = deck.filter((c) => ownedCard(account, c.id)).length;
  return (
    <LinkTo p="album" args={{ club: team.id }} className="vault-club">
      <ClubBadge id={team.id} />
      <span>
        <strong>{team.name}</strong>
        <small>
          {countBooks(deck)} bộ · {countPlayers(deck)} cầu thủ
        </small>
      </span>
      <span className="vault-total">
        {n}/{deck.length}
        <small>thẻ</small>
      </span>
      <ChevronRight size={16} aria-hidden="true" />
    </LinkTo>
  );
}
function Directory({ onlyClubs }: { onlyClubs: boolean }) {
  const { account, query } = useCam(),
    [sport, setSport] = useState(query.get("mon") === "nba" ? "nba" : "all"),
    inSport = (basket: boolean) =>
      sport === "all" || (sport === "nba") === basket,
    [text, setText] = useState(""),
    term = normalize(text),
    found = cards.filter(
      (c) => inSport(!!c.hoops) && (!term || matches(c, term)),
    );
  const sports = (
    <div className="sport-filter" role="group" aria-label="Môn thể thao">
      {[
        ["all", "Tất cả"],
        ["nba", "Bóng rổ"],
        ["football", "Bóng đá"],
      ].map(([value, label]) => (
        <button
          type="button"
          key={value}
          aria-pressed={sport === value}
          onClick={() => setSport(value)}
        >
          {value === "nba" && <Ball size={17} />}
          {label}
        </button>
      ))}
    </div>
  );
  const list = alphabetic.filter((t) => found.some((c) => c.club === t.id));
  const n = cards.filter((c) => ownedCard(account, c.id)).length;
  return (
    <>
      {onlyClubs ? (
        <>
          <nav className="tabs collection-mode" aria-label="Kiểu bộ sưu tập">
            <LinkTo p="album">Mùa thẻ</LinkTo>
            <LinkTo p="album" className="sel" args={{ view: "clubs" }}>
              CLB
            </LinkTo>
          </nav>
          {sports}
          <PageTitle kicker="Tất cả các mùa" title="Kho thẻ CLB">
            Chọn một trong {clubs.length} câu lạc bộ để xem toàn bộ các phiên
            bản thẻ của đội.
          </PageTitle>
        </>
      ) : (
        <>
          <div className="directory-title">
            <PageTitle
              kicker={"Album của bạn · " + n + "/" + cards.length + " thẻ"}
              title="Thẻ của tôi"
            />
            <LinkTo p="album" args={{ bo: "all" }} className="textlink">
              Tất cả {cards.length} thẻ <ArrowRight size={16} />
            </LinkTo>
          </div>
          <nav className="tabs collection-mode" aria-label="Kiểu bộ sưu tập">
            <LinkTo className="sel" p="album">
              Mùa thẻ
            </LinkTo>
            <LinkTo p="album" args={{ view: "clubs" }}>
              CLB
            </LinkTo>
          </nav>
          {sports}
          <div className={"season-covers scope-" + sport}>
            {collectionList
              .filter((book) => inSport(book.id === nbaSeries))
              .map((book) => {
                const have = book.cards.filter((c) =>
                  ownedCard(account, c.id),
                ).length;
                const ready = albumRewards(book.id).filter(
                  (g) =>
                    have >= g.target && !account?.claimedAlbums.includes(g.key),
                ).length;
                return (
                  <LinkTo
                    p="album"
                    key={book.id}
                    args={{ bo: book.id }}
                    className={
                      "book-cover " +
                      (book.id === nbaSeries
                        ? "night-sky nba-book"
                        : book.id === "epl-2627"
                          ? "night-sky premier-sky"
                          : book.id === "laliga-2627"
                            ? "night-sky laliga-sky"
                            : book.id === "epl-2324"
                              ? "league-violet"
                              : "night-sky")
                    }
                  >
                    <div className="cover-copy">
                      <span className="season-kicker">
                        {book.id === nbaSeries ? (
                          <Ball size={17} />
                        ) : (
                          <Trophy size={15} />
                        )}{" "}
                        {book.id === nbaSeries ? "Bóng rổ" : book.short} ·{" "}
                        {book.season}
                      </span>
                      <h2>{book.league}</h2>
                      <span>
                        {book.clubs.length} CLB · {book.cards.length} thẻ
                      </span>
                      <progress
                        aria-label={"Số thẻ đã có trong bộ " + book.league}
                        value={have}
                        max={book.cards.length}
                      />
                      <strong>
                        {have}/{book.cards.length} đã có{" "}
                        {ready > 0 ? (
                          <span className="book-claim">
                            <Gift size={14} /> {ready} mốc quà
                          </span>
                        ) : (
                          <ArrowRight size={17} />
                        )}
                      </strong>
                    </div>
                    <Fan series={book.id} />
                  </LinkTo>
                );
              })}
          </div>
          <PackLink />
          {sport !== "nba" && account && !account.starter && (
            <div className="callout">
              <div>
                <b>Bắt đầu với 3 thẻ EPL 2023/24</b>
                <p>Chọn một CLB và ba cầu thủ mà bạn yêu thích.</p>
              </div>
              <LinkTo p="profile" args={{ start: "1" }} className="btn primary">
                Chọn thẻ
              </LinkTo>
            </div>
          )}
        </>
      )}
      <div className="vault-header">
        {!onlyClubs && (
          <h2>
            Kho thẻ CLB <small>{list.length}</small>
          </h2>
        )}
        <Finder text={text} setText={setText} />
      </div>
      <div className="vault-grid">
        {list.map((team) => (
          <ClubVault team={team} key={team.id} />
        ))}
      </div>
      {term && found.length > 0 && (
        <Section title={found.length + " thẻ phù hợp"}>
          <div className="cardgrid vault-matches">
            {found.map((c) => (
              <Slot card={c} key={c.id} />
            ))}
          </div>
        </Section>
      )}
      {!found.length && (
        <Empty text="Chưa tìm thấy CLB hoặc cầu thủ phù hợp.">
          <button className="textlink" onClick={() => setText("")}>
            Xóa tìm kiếm
          </button>
        </Empty>
      )}
    </>
  );
}

function Shelf() {
  const ctx = useCam(),
    q = ctx.query,
    club = clubs.find((t) => t.id === q.get("club")),
    book = collectionList.find((b) => b.id === q.get("bo"));
  const [text, setText] = useState(""),
    [filter, setFilter] = useState(""),
    [region, setRegion] = useState(""),
    [rarity, setRarity] = useState(""),
    [position, setPosition] = useState(""),
    [team, setTeam] = useState("");
  if (!club && !book && q.get("bo") !== "all")
    return <Directory onlyClubs={q.get("view") === "clubs"} />;
  const term = normalize(text),
    deck = club
      ? cards.filter((c) => c.club === club.id)
      : (book?.cards ?? cards);
  const have = (items: Card[]) =>
    items.filter((c) => ownedCard(ctx.account, c.id)).length;
  const subset = deck.filter(
    (c) =>
      (!team || c.club === team) &&
      (!region || clubOf(c.club).story === region) &&
      (!term || matches(c, term)) &&
      (!rarity || c.rarity === rarity) &&
      (!position || c.position === position) &&
      (!filter ||
        (filter === "copies"
          ? ctx.account?.owned.some((o) => o.item === c.id && o.copies > 1)
          : ownedCard(ctx.account, c.id) === (filter === "owned"))),
  );
  const total = have(deck);
  const nba = book?.id === nbaSeries || !!club?.id.startsWith("nba-");
  const inC1 = book?.short === "C1",
    inPremier = book?.id === "epl-2627",
    inLaLiga = book?.id === "laliga-2627";
  const clear = () => {
    setRegion("");
    setTeam("");
    setFilter("");
    setText("");
    setPosition("");
    setRarity("");
  };
  return (
    <>
      <nav className="tabs book-tabs" aria-label="Chọn bộ sưu tập">
        <LinkTo p="album">← Thẻ của tôi</LinkTo>
        {collectionList.map((b) => (
          <LinkTo
            p="album"
            key={b.id}
            args={{ bo: b.id }}
            className={b === book ? "sel" : ""}
          >
            {b.short} {b.season}
          </LinkTo>
        ))}
        <LinkTo
          p="album"
          args={{ view: "clubs" }}
          className={club ? "sel" : ""}
        >
          Kho thẻ CLB
        </LinkTo>
        <LinkTo
          p="album"
          args={{ bo: "all" }}
          className={!book && !club ? "sel" : ""}
        >
          Tất cả thẻ
        </LinkTo>
      </nav>
      <div className="shelf-head">
        {club && <ClubBadge id={club.id} />}
        <div>
          <span className="eyebrow">
            {club
              ? "Kho thẻ CLB · " + countBooks(deck) + " bộ thẻ"
              : book
                ? "Mùa giải " + book.season
                : "Tất cả các mùa"}
          </span>
          <h1>{club?.name ?? book?.league ?? "Tất cả thẻ"}</h1>
          <p>
            {club
              ? countPlayers(deck) + " cầu thủ"
              : (book?.clubs.length ?? clubs.length) + " CLB"}{" "}
            · {deck.length} thẻ
            {nba
              ? club
                ? " · " + club.story
                : " · Bóng rổ"
              : inPremier || inLaLiga
                ? " · 15 thẻ Base mỗi CLB"
                : inC1
                  ? " · 3 thẻ mỗi CLB"
                  : book
                    ? " · 30 thẻ Base và 6 thẻ Club Heroes"
                    : ""}
          </p>
        </div>
        <div className="shelf-owned">
          <strong>
            {total}/{deck.length} đã có
          </strong>
          <progress
            aria-label="Số thẻ đã sở hữu"
            value={total}
            max={deck.length}
          />
        </div>
      </div>
      {nba && (
        <div className="nba-book-links">
          <span>
            Cập nhật {nbaDate} ·{" "}
            <a
              className="textlink"
              href={nbaIndex}
              target="_blank"
              rel="noreferrer"
            >
              NBA.com
            </a>
          </span>
          <LinkTo p="squad" args={{ mon: "nba" }} className="textlink">
            Xếp đội 5 người
          </LinkTo>
          <LinkTo p="bag" className="textlink">
            Pack NBA
          </LinkTo>
        </div>
      )}
      {inPremier && (
        <p className="shelf-source">
          <span>{premierSnapshot}</span>{" "}
          <a
            className="textlink"
            href={premierSquads}
            target="_blank"
            rel="noreferrer"
          >
            Danh sách Premier League
          </a>
          {" · "}
          <a
            className="textlink"
            href={premierStats}
            target="_blank"
            rel="noreferrer"
          >
            Thống kê FPL
          </a>
        </p>
      )}
      {inLaLiga && (
        <p className="shelf-source">
          <span>{laligaSnapshot}</span>{" "}
          <a
            className="textlink"
            href={laligaSquads}
            target="_blank"
            rel="noreferrer"
          >
            Danh sách La Liga
          </a>
          {" · "}
          <a
            className="textlink"
            href={laligaStats}
            target="_blank"
            rel="noreferrer"
          >
            Thống kê La Liga
          </a>
        </p>
      )}
      {inC1 && (
        <p className="shelf-source">
          <span>
            Vòng phân hạng sau lượt {uclMatchday} · {uclDate}
          </span>{" "}
          <a
            className="textlink"
            href={uclStandings}
            target="_blank"
            rel="noreferrer"
          >
            BXH UEFA
          </a>{" "}
          ·{" "}
          <a
            className="textlink"
            href={uclStatsSource}
            target="_blank"
            rel="noreferrer"
          >
            Thống kê FotMob
          </a>
        </p>
      )}
      {book && !club && <AlbumRewards series={book.id} total={total} />}
      <div className="day-tip">
        <CalendarDays size={18} />
        <div>
          {ctx.account && <b>{ctx.account.collectionDays} ngày tích lũy · </b>}
          Dùng {baseDays} ngày điểm danh để chọn 1 thẻ Base.
          {deck.some((c) => c.edition !== "Base") &&
            " Club Heroes cần " +
              heroDays +
              " ngày và 5 thẻ Base EPL 2023/24 cùng CLB."}
        </div>
        <LinkTo p="tasks" className="textlink">
          Điểm danh
        </LinkTo>
      </div>
      {book?.id === nbaSeries && !club && (
        <div className="conference-row">
          <div className="sport-filter" aria-label="Chọn miền" role="group">
            {["", "Miền Đông", "Miền Tây"].map((r) => (
              <button
                key={r}
                aria-pressed={region === r}
                onClick={() => {
                  setTeam("");
                  setRegion(r);
                }}
              >
                {r || "Cả hai miền"}
              </button>
            ))}
          </div>
          <select
            aria-label="Đội NBA"
            value={team}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="">Tất cả đội</option>
            {nbaTeams
              .filter((t) => !region || t.story === region)
              .map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
          </select>
        </div>
      )}
      <details
        className="book-search"
        open={
          !!(text || (!nba && team) || filter || position || rarity) ||
          undefined
        }
      >
        <summary>Tìm và lọc thẻ</summary>
        <div className="filters shelf-filters">
          <Finder text={text} setText={setText} />
          {club ? (
            <select
              aria-label="Chuyển kho CLB"
              value={club.id}
              onChange={(e) => ctx.go("album", { club: e.target.value })}
            >
              {alphabetic.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          ) : nba ? null : (
            <select
              aria-label="Lọc câu lạc bộ"
              value={team}
              onChange={(e) => setTeam(e.target.value)}
            >
              <option value="">Mọi CLB</option>
              {alphabetic
                .filter((t) => deck.some((c) => c.club === t.id))
                .map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
            </select>
          )}
          <select
            aria-label="Trạng thái thẻ"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          >
            <option value="">Mọi trạng thái</option>
            <option value="owned">Đã sở hữu</option>
            <option value="copies">Thẻ trùng</option>
            <option value="locked">Chưa sở hữu</option>
          </select>
          <select
            aria-label="Vị trí"
            value={position}
            onChange={(e) => setPosition(e.target.value)}
          >
            <option value="">Mọi vị trí</option>
            {Object.entries(positionNames)
              .filter(([k]) => deck.some((c) => c.position === k))
              .map(([k, v]) => (
                <option key={k} value={k}>
                  {k} · {v}
                </option>
              ))}
          </select>
          {deck.some((c) => c.rarity === "Rare") && (
            <select
              aria-label="Độ hiếm"
              value={rarity}
              onChange={(e) => setRarity(e.target.value)}
            >
              <option value="">Mọi độ hiếm</option>
              <option>Base</option>
              <option>Rare</option>
            </select>
          )}
        </div>
      </details>
      {(text || region || team || filter || position || rarity) && (
        <div className="filtered-total">
          {subset.length} thẻ phù hợp{" "}
          <button className="textlink" onClick={clear}>
            Xóa bộ lọc
          </button>
        </div>
      )}
      <Binder
        key={[text, region, team, filter, position, rarity].join("|")}
        deck={deck}
        subset={subset}
        club={club}
      />
      {!subset.length && <Empty text="Chưa có thẻ phù hợp với bộ lọc." />}
    </>
  );
}
export function Album() {
  const ctx = useCam();
  return <Shelf key={ctx.query.toString()} />;
}
