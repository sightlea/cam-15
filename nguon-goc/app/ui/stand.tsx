"use client";
import {
  createContext,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useCallback,
  type ReactNode,
} from "react";
import {
  MessagesSquare,
  MessageCircle,
  Send,
  Plus,
  Pin,
  X,
  Reply,
  Ellipsis,
  SmilePlus,
  ShieldCheck,
  Award,
  ArrowDown,
  AtSign,
} from "lucide-react";
import {
  type StandFeed,
  type ChatMessage,
  type ChatPerson,
  emojis,
  clipChat,
  chatText,
} from "../../lib/stand";
import { cardLabel } from "../../lib/catalog";
import { five } from "../../lib/nba-2026";

import {
  cardOf,
  clubOf,
  CardFace,
  useCam,
  Login,
  getJson,
  Modal,
} from "./context";
import { Portrait } from "./avatar";
import {
  BadgeLabel,
  StandSettings,
  StandWelcome,
  PostMenu,
  ModDesk,
  SharePicker,
  SquadPost,
  postStand,
  type Payload,
  type Attachment,
} from "./stand-tools";

const localTime = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  hour12: false,
  timeZone: "Asia/Ho_Chi_Minh",
});
const calendar = new Intl.DateTimeFormat("vi-VN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});
const fullTime = new Intl.DateTimeFormat("vi-VN", {
  hour: "2-digit",
  minute: "2-digit",
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  timeZone: "Asia/Ho_Chi_Minh",
});
const Stamp = ({ when }: { when: number }) => (
  <time dateTime={new Date(when).toISOString()} title={fullTime.format(when)}>
    {localTime.format(when)}
  </time>
);
type RoomState = {
  feed: StandFeed | null;
  failed: boolean;
  open: () => void;
  reload: () => void;
};
const StandContext = createContext<RoomState>(null!);

// Keep the chat shortcut clear of the team and bid buttons.
export function StandLauncher({ header = false }: { header?: boolean }) {
  const { page } = useCam();
  const { feed, open } = useContext(StandContext);
  if (
    header !==
    (page === "shop" ||
      page === "matches" ||
      page === "studio" ||
      page === "bag")
  )
    return null;
  const unread = feed?.unread ?? 0;
  return (
    <button
      className={header ? "headicon stand-tool" : "stand-fab"}
      onClick={open}
      title="Mở Khán đài"
      aria-label={
        "Mở Khán đài" + (unread ? ", " + unread + " tin chưa đọc" : "")
      }
    >
      <MessagesSquare size={23} />
      {!header && <b>Khán đài</b>}
      {unread > 0 && <span>{unread > 99 ? "99+" : unread}</span>}
    </button>
  );
}

export function StandPeek() {
  const { feed, failed, open } = useContext(StandContext);
  return (
    <section className="stand-peek" aria-label="Tin nhắn Khán đài">
      <div className="stand-peek-intro">
        <span className="stand-mark">
          <MessagesSquare size={25} />
        </span>
        <div>
          <h2>Khán đài</h2>
          <p>Trò chuyện cùng cổ động viên</p>
        </div>
      </div>
      {feed?.messages.length ? (
        <div className="stand-preview-list">
          {feed.messages.slice(-3).map((m) => (
            <button key={m.id} className="stand-preview-item" onClick={open}>
              <Portrait fan={m.author} size="tiny" />
              <span>
                <span>
                  <b>{m.author.name}</b> <BadgeLabel value={m.author.title} />
                </span>
                <span>{chatText(m)}</span>
              </span>
              <Stamp when={m.sent} />
            </button>
          ))}
        </div>
      ) : (
        <span className="stand-intro-text">
          {failed
            ? "Chưa kết nối được Khán đài."
            : feed
              ? "Khoe thẻ vừa sưu tầm hoặc chia sẻ đội hình yêu thích."
              : "Đang tải tin nhắn…"}
        </span>
      )}
      <button className="btn primary" onClick={open}>
        Mở Khán đài
      </button>
    </section>
  );
}

export function StandRoot({ children }: { children: ReactNode }) {
  const { account, page, loading } = useCam();
  const [open, setOpen] = useState(false),
    [feed, update] = useState<StandFeed | null>(null),
    [failed, error] = useState(false),
    [size, expand] = useState(50);
  const key = "cam-stand-seen-" + (account?.id ?? "guest");
  const read = useRef(-1),
    pending = useRef<AbortController | null>(null);
  const rows = open ? size : page === "home" ? 3 : 0;
  const fetchFeed = useCallback(
    async (force = true) => {
      if (pending.current && !force) return;
      pending.current?.abort();
      const control = new AbortController();
      pending.current = control;
      try {
        const result = await getJson<StandFeed>(
          "/api/stand?size=" + rows + "&after=" + read.current,
          control.signal,
        );
        if (control.signal.aborted) return;
        if (read.current < 0) {
          read.current = result.latest;
          try {
            localStorage.setItem(key, String(read.current));
          } catch {}
        }
        if (read.current >= result.latest) result.unread = 0;
        update(result);
        error(false);
      } catch {
        if (!control.signal.aborted) error(true);
      } finally {
        if (pending.current === control) pending.current = null;
      }
    },
    [key, rows],
  );
  useEffect(() => {
    read.current = -1;
    update(null);
    setOpen(false);
    try {
      const value = Number(localStorage.getItem(key) ?? -1);
      if (Number.isSafeInteger(value)) read.current = value;
    } catch {}
  }, [key]);
  useEffect(() => {
    setOpen(false);
  }, [page]);
  useEffect(() => {
    if (loading) return;
    void fetchFeed();
    const poll = () => {
      if (!document.hidden) void fetchFeed(false);
    };
    const timer = setInterval(poll, open ? 4000 : 25000);
    const changed = () => void fetchFeed();
    document.addEventListener("visibilitychange", poll);
    window.addEventListener("focus", poll);
    window.addEventListener("cam-stand-changed", changed);
    return () => {
      clearInterval(timer);
      pending.current?.abort();
      pending.current = null;
      document.removeEventListener("visibilitychange", poll);
      window.removeEventListener("focus", poll);
      window.removeEventListener("cam-stand-changed", changed);
    };
  }, [fetchFeed, loading, open]);
  const mark = useCallback(
    (latest: number) => {
      if (document.hidden || !latest) return;
      read.current = Math.max(latest, read.current);
      try {
        localStorage.setItem(key, String(read.current));
      } catch {}
      update((prev) =>
        prev && prev.unread && prev.latest <= read.current
          ? { ...prev, unread: 0 }
          : prev,
      );
    },
    [key],
  );
  const launch = () => {
    expand(50);
    setOpen(true);
  };
  return (
    <StandContext.Provider
      value={{ feed, failed, open: launch, reload: fetchFeed }}
    >
      {children}
      {!open && <StandLauncher />}
      {open && (
        <Room
          key={key}
          close={() => setOpen(false)}
          mark={mark}
          size={size}
          more={() => expand((n) => Math.min(n + 50, 200))}
        />
      )}
    </StandContext.Provider>
  );
}

function Room({
  close,
  mark,
  size,
  more,
}: {
  close: () => void;
  mark: (id: number) => void;
  size: number;
  more: () => void;
}) {
  const { feed, failed, reload } = useContext(StandContext);
  const ctx = useCam(),
    a = ctx.account;
  const drawer = useRef<HTMLDialogElement>(null),
    box = useRef<HTMLDivElement>(null),
    editor = useRef<HTMLTextAreaElement>(null);
  const atEnd = useRef(true),
    lock = useRef(false),
    prior = useRef<{ height: number; top: number } | null>(null);
  const [draft, write] = useState(""),
    [sending, sendState] = useState(false),
    [notice, notify] = useState(""),
    [cooldown, cool] = useState(false);
  const [reply, quote] = useState<ChatMessage | null>(null),
    [attachment, attach] = useState<Attachment | null>(null);
  const [modal, show] = useState<"settings" | "share" | "moderate" | null>(
      null,
    ),
    [menu, options] = useState<number | null>(null),
    [reactions, reactTo] = useState<number | null>(null),
    [squad, displaySquad] = useState<ChatMessage["squad"]>(null);
  const [down, showDown] = useState(false),
    [showPin, expandPin] = useState(false);
  const nonce = useRef(""),
    signature = useRef("");
  const posts = feed?.messages ?? [],
    pinned = feed?.pinned,
    latest = feed?.latest ?? 0;
  const selected =
    posts.find((p) => p.id === menu) ?? (pinned?.id === menu ? pinned : null);
  const byAuthor = Array.from(
    new Map(
      posts
        .slice()
        .reverse()
        .filter((m) => m.author.id !== a?.id)
        .map((m) => [m.author.id, m.author]),
    ).values(),
  );
  const team =
    attachment && "slot" in attachment
      ? a?.squads.find((t) => t.slot === attachment.slot)
      : null;
  const card =
    attachment && "card" in attachment ? cardOf(attachment.card) : null;
  const ownCount = Array.from(draft).length;

  const query = draft.match(/(?:^|\s)@([\p{L}\p{N}.'’_-]{0,28})$/u);
  const suggested = byAuthor
    .filter(
      (person) =>
        !query || person.name.toLowerCase().startsWith(query[1].toLowerCase()),
    )
    .slice(0, 6);
  useEffect(() => {
    const dialog = drawer.current!;
    const prior = document.body.style.overflow;
    dialog.showModal();
    document.body.style.overflow = "hidden";
    const fit = () => {
      const view = window.visualViewport;
      if (!view) return;
      dialog.style.setProperty("--stand-h", view.height + "px");
      dialog.style.setProperty("--stand-y", view.offsetTop + "px");
    };
    fit();
    window.visualViewport?.addEventListener("resize", fit);
    window.visualViewport?.addEventListener("scroll", fit);
    return () => {
      dialog.close();
      document.body.style.overflow = prior;
      window.visualViewport?.removeEventListener("resize", fit);
      window.visualViewport?.removeEventListener("scroll", fit);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => notify(""), 5000);
    return () => clearTimeout(t);
  }, [notice]);
  useEffect(() => {
    if (!cooldown) return;
    const t = setTimeout(() => cool(false), 3000);
    return () => clearTimeout(t);
  }, [cooldown]);
  function toEnd() {
    const b = box.current;
    if (!b) return;
    atEnd.current = true;
    showDown(false);
    b.scrollTop = b.scrollHeight;
    mark(latest);
  }
  useLayoutEffect(() => {
    const b = box.current;
    if (!b) return;
    if (prior.current) {
      b.scrollTop = prior.current.top + b.scrollHeight - prior.current.height;
      prior.current = null;
    } else if (atEnd.current) {
      b.scrollTop = b.scrollHeight;
      mark(latest);
    }
  }, [latest, posts.length, mark]);
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const observer = new ResizeObserver(() => {
      if (atEnd.current && !prior.current) b.scrollTop = b.scrollHeight;
    });
    observer.observe(b);
    if (b.firstElementChild) observer.observe(b.firstElementChild);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const seen = () => {
      if (!document.hidden && atEnd.current) mark(latest);
    };
    document.addEventListener("visibilitychange", seen);
    return () => document.removeEventListener("visibilitychange", seen);
  }, [latest, mark]);
  function jump(id: number) {
    const target = box.current?.querySelector<HTMLElement>(
      '[data-post="' + id + '"]',
    );
    if (!target) {
      notify("Tin này nằm ngoài phần hội thoại đang mở.");
      return;
    }
    target.scrollIntoView({ block: "center" });
    target.classList.remove("stand-flash");
    requestAnimationFrame(() => target.classList.add("stand-flash"));
  }
  function memberOnly() {
    if (!a) {
      notify("Hãy đăng nhập để tham gia trò chuyện.");
      return false;
    }
    return true;
  }
  async function act(b: Payload, success?: string) {
    if (!memberOnly() || lock.current) return false;
    lock.current = true;
    try {
      await postStand(b);
      if (success) notify(success);
      reload();
      return true;
    } catch (e) {
      notify((e as Error).message || "Chưa gửi được. Hãy thử lại.");
      return false;
    } finally {
      lock.current = false;
    }
  }
  async function send() {
    if (
      sending ||
      cooldown ||
      (!draft.trim() && !attachment) ||
      ownCount > 250 ||
      !a ||
      feed?.muted
    )
      return;
    const msg = {
      action: "send",
      body: draft.trim(),
      reply: reply?.id,
      ...attachment,
    };
    const key = JSON.stringify(msg);
    if (signature.current !== key || !nonce.current) {
      nonce.current = crypto.randomUUID();
      signature.current = key;
    }
    sendState(true);
    const ok = await act({ ...msg, receipt: nonce.current });
    if (ok) {
      nonce.current = "";
      cool(true);
      write("");
      quote(null);
      attach(null);
      reactTo(null);
      show(null);
      notify("");
      toEnd();
    }
    sendState(false);
  }
  function focus() {
    requestAnimationFrame(() => editor.current?.focus());
  }
  function startReply(m: ChatMessage) {
    if (!memberOnly()) return;
    options(null);
    quote(m);
    reactTo(null);
    focus();
  }
  function mention(person: ChatPerson) {
    if (!memberOnly()) return;
    const start = query
      ? draft.slice(0, draft.lastIndexOf("@"))
      : draft + (draft && !/\s$/.test(draft) ? " " : "");
    if (Array.from(start + "@" + person.name + " ").length > 250) {
      notify("Hãy rút ngắn tin nhắn để nhắc tên.");
      return;
    }
    write(start + "@" + person.name + " ");
    show(null);
    options(null);
    focus();
  }
  function visit(p: ChatPerson) {
    if (p.id === a?.id) {
      close();
      ctx.go("profile");
    } else if (p.visible) {
      close();
      ctx.go("community", { id: p.id });
    } else notify("Người chơi này giữ hồ sơ riêng tư.");
  }
  function emoji(p: ChatMessage, value: string) {
    if (!memberOnly()) return;
    reactTo(null);
    void act({
      action: "react",
      id: p.id,
      emoji: p.reactions.some((r) => r.emoji === value && r.mine) ? "" : value,
    });
  }
  function shared(m: ChatMessage) {
    const c = m.card ? cardOf(m.card) : null;
    return (
      <>
        {" "}
        {c && (
          <button onClick={() => ctx.card(c.id)} className="stand-share">
            <CardFace data={c} />
            <span>
              <small>{cardLabel(c)}</small>
              <strong>{c.name}</strong>
              <span>{clubOf(c.club).name}</span>
              <b>Xem thẻ</b>
            </span>
          </button>
        )}
        {m.squad && (
          <button
            className="stand-share team"
            onClick={() => displaySquad(m.squad)}
          >
            <span className="stand-stack">
              {m.squad.cards
                .filter(Boolean)
                .slice(0, 3)
                .map((id) => (
                  <CardFace data={cardOf(id)!} key={id} />
                ))}
            </span>
            <span>
              <small>
                {m.squad.formation === five ? "Bóng rổ" : "Bóng đá"} ·{" "}
                {m.squad.formation}
              </small>
              <strong>{m.squad.title}</strong>
              <b>Xem đội hình</b>
            </span>
          </button>
        )}
      </>
    );
  }
  return (
    <dialog
      className="stand-drawer"
      ref={drawer}
      aria-label="Khán đài"
      onCancel={(e) => {
        if (e.target === drawer.current) {
          e.preventDefault();
          close();
        }
      }}
      onClick={(e) => {
        if (e.target === drawer.current) close();
      }}
    >
      <div className="stand-room">
        <header className="stand-head">
          <span className="stand-mark">
            <MessagesSquare size={24} />
          </span>
          <div>
            <h2>Khán đài</h2>
            <small>{failed ? "Đang kết nối lại…" : "Phòng chat chung"}</small>
          </div>
          {feed?.admin && (
            <button
              title="Quản trị"
              aria-label="Quản trị Khán đài"
              onClick={() => show("moderate")}
            >
              <ShieldCheck />
            </button>
          )}
          {a && (
            <button
              title="Danh hiệu và người bị chặn"
              aria-label="Danh hiệu và người bị chặn"
              onClick={() => show("settings")}
            >
              <Award />
            </button>
          )}
          <button title="Đóng" aria-label="Đóng Khán đài" onClick={close}>
            <X />
          </button>
        </header>
        {pinned && (
          <div className="stand-pin">
            <button
              onClick={() => {
                if (posts.some((p) => p.id === pinned.id)) jump(pinned.id);
                else expandPin(true);
              }}
            >
              <Pin size={16} />
              <strong>{pinned.author.name}</strong>
              <span>{chatText(pinned)}</span>
            </button>
            {a && (
              <button
                aria-label="Tùy chọn tin ghim"
                onClick={() => options(pinned.id)}
              >
                <Ellipsis size={19} />
              </button>
            )}
          </div>
        )}
        <div
          className="stand-stream"
          ref={box}
          role="log"
          aria-label="Trò chuyện công khai"
          aria-live="polite"
          onScroll={(e) => {
            const b = e.currentTarget;
            atEnd.current = b.scrollHeight - b.scrollTop - b.clientHeight < 50;
            showDown(!atEnd.current);
            if (atEnd.current) mark(latest);
          }}
        >
          <div className="stand-history">
            {feed?.older && size < 200 && (
              <button
                className="stand-more"
                onClick={() => {
                  const b = box.current;
                  if (b)
                    prior.current = {
                      height: b.scrollHeight,
                      top: b.scrollTop,
                    };
                  more();
                }}
              >
                Xem tin trước
              </button>
            )}
            {!posts.length && (
              <div className="stand-empty">
                {a && feed && !failed ? (
                  <StandWelcome edit={() => show("settings")} />
                ) : (
                  <div className="stand-empty-art">
                    <MessageCircle size={45} />
                    <span>✦</span>
                  </div>
                )}
                <h3>
                  {failed
                    ? "Mất kết nối"
                    : feed
                      ? "Chào sân Khán đài!"
                      : "Đang kết nối…"}
                </h3>
                {failed ? (
                  <button className="textlink" onClick={() => reload()}>
                    Kết nối lại
                  </button>
                ) : (
                  feed && (
                    <p>
                      Chia sẻ thẻ đầu tiên, khoe đội hình hoặc trò chuyện về
                      trận đấu cùng mọi người.
                    </p>
                  )
                )}
              </div>
            )}
            {posts.map((m, i) => {
              const author = m.author,
                mine = author.id === a?.id;
              const hasMention = a && !mine && m.body.includes("@" + a.name);
              const newDay =
                i === 0 ||
                calendar.format(m.sent) !== calendar.format(posts[i - 1].sent);
              return (
                <div key={m.id}>
                  {newDay && (
                    <div className="stand-date">{calendar.format(m.sent)}</div>
                  )}
                  <article
                    data-post={m.id}
                    className={
                      "stand-message" +
                      (mine ? " mine" : hasMention ? " mentioned" : "")
                    }
                  >
                    <button
                      className="stand-avatar"
                      aria-label={"Hồ sơ " + author.name}
                      onClick={() => visit(author)}
                    >
                      <Portrait fan={author} size="mini" />
                    </button>
                    <div className="stand-main">
                      <div className="stand-prize">
                        <BadgeLabel value={author.title} />
                        {author.admin && (
                          <ShieldCheck size={16} aria-label="Quản trị viên" />
                        )}
                        <Stamp when={m.sent} />
                        {a && (
                          <button
                            aria-label={"Tùy chọn tin của " + author.name}
                            onClick={() => options(m.id)}
                          >
                            <Ellipsis size={20} />
                          </button>
                        )}
                      </div>
                      <div className="stand-who">
                        <button onClick={() => visit(author)}>
                          {author.name}
                        </button>
                        <span>Cấp {author.level}</span>
                      </div>
                      {m.parent && (
                        <button
                          className="stand-parent"
                          disabled={!m.parent.name}
                          onClick={() => jump(m.parent!.id)}
                        >
                          <strong>{m.parent.name}</strong>
                          <span>{m.parent.body}</span>
                        </button>
                      )}
                      {m.body && (
                        <div className="stand-text">
                          {hasMention
                            ? m.body.split("@" + a.name).map((part, n) => (
                                <span key={n}>
                                  {n > 0 && <mark>@{a.name}</mark>}
                                  {part}
                                </span>
                              ))
                            : m.body}
                        </div>
                      )}
                      {m.body === "Ghé thăm Fan Room của mình nhé!" &&
                        author.visible && (
                          <button
                            className="textlink"
                            onClick={() => visit(author)}
                          >
                            Xem Fan Room
                          </button>
                        )}
                      {shared(m)}
                      <div className="stand-meta">
                        {m.reactions.map((r) => (
                          <button
                            disabled={!a}
                            className="stand-reaction"
                            key={r.emoji}
                            onClick={() => emoji(m, r.emoji)}
                            aria-pressed={r.mine}
                          >
                            {r.emoji} {r.total}
                          </button>
                        ))}
                        {a && (
                          <>
                            <button
                              aria-label={"Thả cảm xúc cho " + author.name}
                              onClick={() =>
                                reactTo(reactions === m.id ? null : m.id)
                              }
                            >
                              <SmilePlus size={17} />
                            </button>
                            <button onClick={() => startReply(m)}>
                              <Reply size={15} />
                              Trả lời
                            </button>
                            {!mine && (
                              <button
                                aria-label={"Nhắc tên " + author.name}
                                onClick={() => mention(author)}
                              >
                                <AtSign size={16} />
                              </button>
                            )}
                          </>
                        )}
                      </div>
                      {reactions === m.id && (
                        <div className="stand-emojis">
                          {emojis.map((value) => (
                            <button key={value} onClick={() => emoji(m, value)}>
                              {value}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  </article>
                </div>
              );
            })}
          </div>
        </div>
        {down && (
          <button className="stand-bottom" onClick={toEnd}>
            <ArrowDown size={15} />
            {feed?.unread ? feed.unread + " tin mới" : "Tin mới nhất"}
          </button>
        )}
        {notice && (
          <p role="status" className="stand-notice">
            {notice}
          </p>
        )}
        {!a ? (
          <footer className="stand-login">
            <p>Đăng nhập để gửi tin, trả lời và chia sẻ thẻ.</p>
            <Login text="Đăng nhập" />
          </footer>
        ) : feed?.muted ? (
          <p className="stand-notice">
            Tài khoản đang bị hạn chế gửi tin nhắn.
          </p>
        ) : (
          <footer className="stand-composer">
            {(reply || attachment) && (
              <div className="stand-refs">
                {reply && (
                  <div>
                    <Reply size={15} />
                    <span>
                      Trả lời {reply.author.name} · {clipChat(chatText(reply))}
                    </span>
                    <button
                      aria-label="Hủy trả lời"
                      onClick={() => quote(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
                {attachment && (
                  <div>
                    {card && <CardFace data={card} />}
                    <span>
                      {card
                        ? card.name + " · " + cardLabel(card)
                        : "Đội hình · " + team?.title}
                    </span>
                    <button
                      aria-label="Gỡ nội dung chia sẻ"
                      onClick={() => attach(null)}
                    >
                      <X size={16} />
                    </button>
                  </div>
                )}
              </div>
            )}
            {query && suggested.length > 0 && (
              <div className="stand-mentions">
                {suggested.map((person) => (
                  <button key={person.id} onClick={() => mention(person)}>
                    <Portrait fan={person} size="tiny" />
                    {person.name}
                  </button>
                ))}
              </div>
            )}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void send();
              }}
            >
              <button
                type="button"
                title="Chia sẻ thẻ hoặc đội hình"
                aria-label="Chia sẻ thẻ hoặc đội hình"
                onClick={() => show("share")}
              >
                <Plus size={22} />
              </button>
              <textarea
                ref={editor}
                rows={1}
                placeholder="Nhắn vào Khán đài…"
                aria-label="Tin nhắn công khai"
                value={draft}
                readOnly={sending}
                onChange={(e) => {
                  show(null);
                  write(Array.from(e.target.value).slice(0, 250).join(""));
                }}
                onKeyDown={(e) => {
                  if (
                    e.key === "Enter" &&
                    !e.shiftKey &&
                    !e.nativeEvent.isComposing &&
                    window.matchMedia("(pointer:fine)").matches
                  ) {
                    e.preventDefault();
                    void send();
                  }
                }}
              />
              <button
                className="stand-send"
                aria-label="Gửi tin"
                disabled={
                  sending ||
                  cooldown ||
                  ownCount > 250 ||
                  (!draft.trim() && !attachment)
                }
              >
                <Send size={19} />
              </button>
            </form>
            <div className="stand-hint">
              <span>
                {cooldown
                  ? "Mỗi tin cách nhau 3 giây."
                  : "Chat công khai · Giữ kín thông tin cá nhân."}
              </span>
              <span>{ownCount}/250</span>
            </div>
          </footer>
        )}
        {showPin && pinned && (
          <Modal title="Tin nhắn đã ghim" close={() => expandPin(false)}>
            <div className="stand-sample">
              <Portrait fan={pinned.author} size="mini" />
              <div>
                <BadgeLabel value={pinned.author.title} />
                <strong>{pinned.author.name}</strong>
                <small>{fullTime.format(pinned.sent)}</small>
              </div>
            </div>
            <div className="stand-pin-detail">
              <div className="stand-text">{pinned.body}</div>
              {shared(pinned)}
            </div>
            {a && (
              <button
                className="btn outline full"
                onClick={() => {
                  expandPin(false);
                  startReply(pinned);
                }}
              >
                Trả lời
              </button>
            )}
          </Modal>
        )}
        {selected && (
          <PostMenu
            post={selected}
            admin={!!feed?.admin}
            close={() => options(null)}
            act={act}
            mention={() => mention(selected.author)}
            quote={() => startReply(selected)}
            visit={() => visit(selected.author)}
          />
        )}
        {modal === "settings" && (
          <StandSettings
            close={() => show(null)}
            saved={() => window.dispatchEvent(new Event("cam-stand-changed"))}
          />
        )}
        {modal === "share" && (
          <SharePicker
            close={() => show(null)}
            pick={(value) => {
              attach(value);
              show(null);
              focus();
            }}
          />
        )}
        {modal === "moderate" && (
          <ModDesk close={() => show(null)} refresh={reload} />
        )}
        {squad && <SquadPost team={squad} close={() => displaySquad(null)} />}
      </div>
    </dialog>
  );
}
