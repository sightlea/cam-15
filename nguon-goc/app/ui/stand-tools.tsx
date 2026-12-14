"use client";
import { useState, useEffect } from "react";
import {
  Award,
  Check,
  LockKeyhole,
  ShieldCheck,
  Ban,
  Flag,
  Pin,
  PinOff,
  Trash2,
  UserRound,
  Search,
  AtSign,
  Reply,
} from "lucide-react";
import {
  badges,
  badgeKeys,
  reportReasons,
  chatText,
  clipChat,
  type Badge,
  type ChatMessage,
  type StandModeration,
  type StandPreferences,
} from "../../lib/stand";
import { cardLabel } from "../../lib/catalog";
import { five } from "../../lib/nba-2026";
import { CardFace, cardOf, clubOf, Modal, useCam, getJson } from "./context";
import { Portrait } from "./avatar";
import { Pitch } from "./squad";
import type { SavedSquad } from "../../lib/account";

export type Payload = Record<string, unknown>;
export async function postStand(body: Payload) {
  const result = await fetch("/api/stand", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await result.json()) as { message?: string };
  if (!result.ok)
    throw Error(data.message || "Không thể lưu. Vui lòng thử lại.");
}

export function BadgeLabel({ value }: { value: Badge }) {
  return (
    <span className={"stand-badge badge-" + value}>
      <span aria-hidden="true">{badges[value][0]}</span>
      {badges[value][1]}
    </span>
  );
}
export function usePreferences() {
  const [data, set] = useState<StandPreferences | null>(null),
    [error, err] = useState(""),
    [refresh, load] = useState(0);
  const { account } = useCam();
  useEffect(() => {
    const changed = () => load((n) => n + 1);
    window.addEventListener("cam-stand-changed", changed);
    return () => window.removeEventListener("cam-stand-changed", changed);
  }, []);
  useEffect(() => {
    if (!account) return;
    const ac = new AbortController();
    err("");
    void getJson<StandPreferences>("/api/stand?mode=profile", ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) set(d);
      })
      .catch(() => {
        if (!ac.signal.aborted) err("Chưa tải được danh hiệu.");
      });
    return () => ac.abort();
  }, [account?.id, refresh]);
  return { data, error, reload: () => load((n) => n + 1) };
}
export function StandWelcome({ edit }: { edit: () => void }) {
  const { account } = useCam();
  const { data } = usePreferences();
  if (!account || !data) return null;
  return (
    <button
      className="stand-sample stand-self"
      onClick={edit}
      aria-label="Xem trước và đổi danh hiệu Khán đài"
    >
      <Portrait
        fan={account}
        size="mini"
        hide={!account.visible && !data.photo}
      />
      <span>
        <BadgeLabel value={data.title} />
        <strong>{account.name}</strong>
        <small>Đổi danh hiệu</small>
      </span>
    </button>
  );
}
export function StandProfile() {
  const [edit, show] = useState(false);
  const { data, reload, error } = usePreferences();
  return (
    <section className="stand-profile">
      <span>
        <Award size={19} />
        Danh hiệu Khán đài
      </span>
      {data && <BadgeLabel value={data.title} />}
      <button
        className="btn outline small"
        onClick={() => (error ? reload() : show(true))}
        disabled={!data && !error}
      >
        {error ? "Thử lại" : "Chọn danh hiệu"}
      </button>
      {edit && (
        <StandSettings
          close={() => show(false)}
          saved={() => window.dispatchEvent(new Event("cam-stand-changed"))}
        />
      )}
    </section>
  );
}
export function StandSettings({
  close,
  saved,
}: {
  close: () => void;
  saved: () => void;
}) {
  const { account } = useCam();
  const { data, error, reload } = usePreferences();
  const [selection, choose] = useState<Badge>(),
    [showPhoto, enable] = useState<boolean>(),
    [busy, wait] = useState(false),
    [warning, warn] = useState("");
  const title = selection ?? data?.title ?? "rookie",
    photo = showPhoto ?? data?.photo ?? false;
  async function update(body: Payload) {
    try {
      wait(true);
      warn("");
      await postStand(body);
      saved();
      if (body.action === "profile") close();
      else reload();
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Danh hiệu Khán đài" close={close}>
      {error ? (
        <button className="textlink" onClick={reload}>
          {error} Thử lại
        </button>
      ) : !data || !account ? (
        <p>Đang tải…</p>
      ) : (
        <>
          <div className="stand-sample">
            <Portrait
              fan={account}
              size="mini"
              hide={!account.visible && !photo}
            />
            <div>
              <BadgeLabel value={title} />
              <strong>{account.name}</strong>
              <small>Người khác sẽ thấy bạn như thế này</small>
            </div>
          </div>
          {!account.visible && (
            <label className="stand-consent">
              <input
                type="checkbox"
                checked={photo}
                onChange={(e) => enable(e.target.checked)}
              />
              <span>
                Hiện ảnh đại diện công khai trong Khán đài
                <small>
                  Hồ sơ vẫn riêng tư. Nếu tắt, người khác chỉ thấy chữ cái trong
                  khung.
                </small>
              </span>
            </label>
          )}
          <div className="stand-options">
            {badgeKeys.map((k) => {
              const ready = data.unlocked.includes(k);
              return (
                <button
                  key={k}
                  aria-pressed={k === title}
                  disabled={!ready || busy}
                  onClick={() => choose(k)}
                >
                  <span>
                    <BadgeLabel value={k} />
                    <small>{badges[k][2]}</small>
                  </span>
                  {!ready ? (
                    <LockKeyhole size={16} />
                  ) : k === title ? (
                    <Check size={20} />
                  ) : null}
                </button>
              );
            })}
          </div>
          {warning && <p role="alert">{warning}</p>}
          <button
            className="btn coral full"
            disabled={busy}
            onClick={() => update({ action: "profile", title, photo })}
          >
            Lưu danh hiệu
          </button>
          {data.blocked.length > 0 && (
            <section className="stand-blocked">
              <h3>Đã chặn</h3>
              {data.blocked.map((x) => (
                <div key={x.id} className="row between">
                  <strong>{x.name}</strong>
                  <button
                    className="textlink"
                    disabled={busy}
                    onClick={() => update({ action: "unblock", target: x.id })}
                  >
                    Bỏ chặn
                  </button>
                </div>
              ))}
            </section>
          )}
        </>
      )}
    </Modal>
  );
}
export function SquadPost({
  team,
  close,
}: {
  team: SavedSquad;
  close: () => void;
}) {
  const ctx = useCam();
  return (
    <Modal title={team.title} close={close} wide>
      <Pitch
        ids={team.cards}
        formation={team.formation}
        captain={team.captain}
        title={team.title}
        select={(i) => {
          if (team.cards[i]) ctx.card(team.cards[i]);
        }}
      />
    </Modal>
  );
}
export type Attachment = { card: string } | { slot: number };
export function SharePicker({
  close,
  pick,
}: {
  close: () => void;
  pick: (v: Attachment) => void;
}) {
  const { account } = useCam();
  const [query, setQuery] = useState(""),
    [squad, setSquad] = useState(false);
  const filter = (s: string) =>
    s
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toLowerCase();
  const owned = (account?.owned ?? [])
    .filter((o) => o.kind === "card")
    .map((o) => cardOf(o.item)!)
    .filter(
      (c) =>
        c &&
        filter(
          c.name + " " + clubOf(c.club).name + " " + cardLabel(c),
        ).includes(filter(query.trim())),
    );
  const teams = account?.squads.filter((t) => t.cards.some(Boolean)) ?? [];
  return (
    <Modal title="Chia sẻ lên Khán đài" close={close}>
      <div className="tabs">
        <button className={squad ? "" : "sel"} onClick={() => setSquad(false)}>
          Thẻ của tôi
        </button>
        <button className={squad ? "sel" : ""} onClick={() => setSquad(true)}>
          Đội hình đã lưu
        </button>
      </div>
      {squad ? (
        <div className="stand-team-select">
          {teams.map((team) => (
            <button key={team.slot} onClick={() => pick({ slot: team.slot })}>
              <span className="stand-stack">
                {team.cards
                  .filter(Boolean)
                  .slice(0, 3)
                  .map((id) => (
                    <CardFace data={cardOf(id)!} key={id} />
                  ))}
              </span>
              <span>
                <strong>{team.title}</strong>
                <small>
                  {team.formation === five ? "Bóng rổ" : "Bóng đá"} ·{" "}
                  {team.formation}
                </small>
              </span>
            </button>
          ))}
          {!teams.length && <p>Bạn cần lưu một đội hình trước khi chia sẻ.</p>}
        </div>
      ) : (
        <>
          <label className="search">
            <Search size={18} />
            <input
              value={query}
              aria-label="Tìm thẻ để chia sẻ"
              placeholder="Cầu thủ, đội hoặc mùa thẻ"
              onChange={(e) => setQuery(e.target.value)}
            />
          </label>
          <div className="stand-picker">
            {owned.map((c) => (
              <button key={c.id} onClick={() => pick({ card: c.id })}>
                <CardFace data={c} />
                <strong>{c.name}</strong>
                <small>{cardLabel(c)}</small>
              </button>
            ))}
          </div>
          {!owned.length && (
            <p>
              {query ? "Không tìm thấy thẻ." : "Bạn chưa có thẻ để chia sẻ."}
            </p>
          )}
        </>
      )}
    </Modal>
  );
}
export function PostMenu({
  post,
  admin,
  close,
  act,
  quote,
  mention,
  visit,
}: {
  post: ChatMessage;
  admin: boolean;
  close: () => void;
  act: (v: Payload, success?: string) => Promise<boolean>;
  quote: () => void;
  mention: () => void;
  visit: () => void;
}) {
  const [pending, change] = useState(""),
    [busy, wait] = useState(false),
    [err, warn] = useState("");
  const { account } = useCam(),
    a = post.author,
    own = account?.id === a.id;
  async function run(action: string, done: string, extra: Payload = {}) {
    wait(true);
    const ok = await act({ action, id: post.id, target: a.id, ...extra }, done);
    if (ok) close();
    else warn("Chưa thể thực hiện. Hãy đóng và thử lại.");
    wait(false);
  }
  return (
    <Modal title={a.name} close={close}>
      <div className="stand-sample">
        <Portrait fan={a} size="mini" />
        <div>
          <BadgeLabel value={a.title} />
          <strong>Cấp {a.level}</strong>
          <small>{clipChat(chatText(post))}</small>
        </div>
      </div>
      <div className="stand-actions">
        {!pending ? (
          <>
            {a.visible || own ? (
              <button onClick={visit}>
                <UserRound />
                Xem hồ sơ
              </button>
            ) : (
              <span>Hồ sơ riêng tư</span>
            )}
            <button onClick={quote}>
              <Reply />
              Trả lời
            </button>
            {!own && (
              <button onClick={mention}>
                <AtSign />
                Nhắc tên
              </button>
            )}
            {admin && (
              <button
                disabled={busy}
                onClick={() =>
                  run(
                    post.pinned ? "unpin" : "pin",
                    post.pinned ? "Đã bỏ ghim." : "Đã ghim tin nhắn.",
                  )
                }
              >
                {post.pinned ? <PinOff /> : <Pin />}
                {post.pinned ? "Bỏ ghim" : "Ghim lên đầu"}
              </button>
            )}
            {!own && (
              <>
                <button onClick={() => change("report")}>
                  <Flag />
                  Báo cáo
                </button>
                <button onClick={() => change("block")}>
                  <Ban />
                  Chặn người này
                </button>
              </>
            )}
            {admin && !own && (
              <button onClick={() => change("mute")}>
                <ShieldCheck />
                Cấm chat
              </button>
            )}
            {(own || admin) && (
              <button className="stand-danger" onClick={() => change("delete")}>
                <Trash2 />
                Xóa tin nhắn
              </button>
            )}
          </>
        ) : pending === "report" ? (
          <>
            <p>Chọn lý do báo cáo. Chỉ quản trị viên xem được báo cáo.</p>
            {reportReasons.map((reason) => (
              <button
                key={reason}
                disabled={busy}
                onClick={() => run("report", "Đã gửi báo cáo.", { reason })}
              >
                {reason}
              </button>
            ))}
          </>
        ) : pending === "mute" ? (
          <>
            <button
              disabled={busy}
              onClick={() =>
                run("mute", "Đã cấm chat 24 giờ.", { period: "day" })
              }
            >
              Cấm chat 24 giờ
            </button>
            <button disabled={busy} onClick={() => run("mute", "Đã cấm chat.")}>
              Cấm đến khi mở lại
            </button>
          </>
        ) : (
          <>
            <p>
              {pending === "block"
                ? "Hai tài khoản sẽ không thấy tin của nhau khi đăng nhập. Có thể bỏ chặn trong mục Danh hiệu Khán đài."
                : "Tin này sẽ biến mất khỏi Khán đài của mọi người."}
            </p>
            <button
              disabled={busy}
              className="stand-danger"
              onClick={() =>
                run(
                  pending,
                  pending === "delete"
                    ? "Đã xóa tin nhắn."
                    : "Đã chặn người này.",
                )
              }
            >
              {pending === "delete" ? "Xác nhận xóa" : "Xác nhận chặn"}
            </button>
          </>
        )}
        {pending && <button onClick={() => change("")}>Quay lại</button>}
      </div>
      {err && <p role="alert">{err}</p>}
    </Modal>
  );
}

export function ModDesk({
  close,
  refresh,
}: {
  close: () => void;
  refresh: () => void;
}) {
  const [data, set] = useState<StandModeration | null>(null),
    [busy, wait] = useState(false),
    [issue, warn] = useState(""),
    [version, bump] = useState(0),
    [confirm, ask] = useState<Payload | null>(null);
  useEffect(() => {
    const ac = new AbortController();
    getJson<StandModeration>("/api/stand?mode=moderate", ac.signal)
      .then((d) => {
        if (!ac.signal.aborted) set(d);
      })
      .catch(() => {
        if (!ac.signal.aborted) warn("Chưa tải được báo cáo.");
      });
    return () => ac.abort();
  }, [version]);
  async function manage(v: Payload) {
    try {
      wait(true);
      warn("");
      await postStand(v);
      ask(null);
      refresh();
      bump((n) => n + 1);
    } catch (e) {
      warn((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Quản trị Khán đài" close={close}>
      {issue && <p role="alert">{issue}</p>}
      {confirm ? (
        <>
          <p>
            {confirm.action === "mute"
              ? "Cấm tài khoản này gửi tin nhắn trong 24 giờ?"
              : "Xóa tin bị báo cáo khỏi Khán đài?"}
          </p>
          <button
            className="btn coral full"
            disabled={busy}
            onClick={() => manage(confirm)}
          >
            Xác nhận
          </button>
          <button className="btn outline full" onClick={() => ask(null)}>
            Hủy
          </button>
        </>
      ) : (
        <>
          <div className="row between">
            <h3>Báo cáo</h3>
            <button className="textlink" onClick={() => bump((n) => n + 1)}>
              Làm mới
            </button>
          </div>
          {!data && !issue && <p>Đang tải…</p>}
          {data && !data.reports.length && <p>Chưa có báo cáo cần xử lý.</p>}
          {data?.reports.map((r, i) => (
            <div key={r.id + "-" + i} className="stand-modrow">
              <strong>{r.name}</strong>
              <small>{r.reason}</small>
              <p>{r.text}</p>
              <div>
                <button
                  disabled={busy}
                  onClick={() => manage({ action: "resolve", id: r.id })}
                >
                  Đã xử lý
                </button>
                <button
                  disabled={busy}
                  onClick={() => ask({ action: "delete", id: r.id })}
                >
                  Xóa tin
                </button>
                <button
                  disabled={busy}
                  onClick={() =>
                    ask({ action: "mute", target: r.author, period: "day" })
                  }
                >
                  Cấm 24 giờ
                </button>
              </div>
            </div>
          ))}
          <h3>Tài khoản đang bị cấm chat</h3>
          {data && !data.muted.length && <p>Chưa có tài khoản nào bị cấm.</p>}
          {data?.muted.map((u) => (
            <div key={u.id} className="stand-modrow">
              <strong>{u.name}</strong>
              <small>
                {u.until > 1e14
                  ? "Đến khi gỡ cấm"
                  : "Đến " +
                    new Date(u.until).toLocaleString("vi-VN", {
                      timeZone: "Asia/Ho_Chi_Minh",
                    })}
              </small>
              <button
                disabled={busy}
                onClick={() => manage({ action: "unmute", target: u.id })}
              >
                Gỡ cấm
              </button>
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}
