"use client";
import { cardLabel } from "../../lib/catalog";
import { useEffect, useRef, useState } from "react";
import { Shield, Download, Plus, Save } from "lucide-react";
import { Ball } from "./nba-poster";
import {
  courtRoles,
  courtLabels,
  five,
  nbaSeries,
  sampleFive,
} from "../../lib/nba-2026";
import { courtSpots, drawTurf, exampleTeam, renderTeamImage } from "./field";
import { formations } from "../../lib/goods";
import {
  CardFace,
  cardOf,
  CopyBadge,
  copiesOf,
  Login,
  Modal,
  Empty,
  LinkTo,
  PageTitle,
  useCam,
} from "./context";
function Turf() {
  const surface = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = surface.current;
    if (!canvas) return;
    function paint() {
      if (!canvas) return;
      const ratio = Math.min(devicePixelRatio || 1, 2),
        w = Math.round(canvas.clientWidth * ratio),
        h = Math.round(canvas.clientHeight * ratio);
      if (!w || !h) return;
      canvas.width = w;
      canvas.height = h;
      const g = canvas.getContext("2d");
      if (g) drawTurf(g, w, h);
    }
    paint();
    const observer = new ResizeObserver(paint);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);
  return <canvas ref={surface} className="pitch-turf" aria-hidden="true" />;
}

// Preserve line breaks at spaces and hyphens, even in a five-player row.
function PlayerName({ name }: { name: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    const words = ref.current,
      plate = words?.parentElement;
    if (!words || !plate) return;
    function fit() {
      if (!words || !plate) return;
      const style = getComputedStyle(plate);
      const space =
        plate.clientWidth -
        parseFloat(style.paddingLeft) -
        parseFloat(style.paddingRight);
      const width = words.offsetWidth;
      words.style.transform =
        width > space && space > 0 ? "scaleX(" + space / width + ")" : "";
    }
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(plate);
    observer.observe(words);
    return () => observer.disconnect();
  }, [name]);
  return (
    <span className="pitch-name">
      <span ref={ref}>{name}</span>
    </span>
  );
}
function FieldCard({ id, captain = false }: { id: string; captain?: boolean }) {
  const c = cardOf(id);
  if (!c) return null;
  return (
    <>
      <span
        className={
          "pitch-card " +
          (c.collection === "ucl-2627" ? "pitch-europe" : "pitch-england")
        }
      >
        <CardFace data={c} />
        {captain && (
          <b className="captain-mark" title="Đội trưởng">
            C
          </b>
        )}
      </span>
      <PlayerName name={c.name} />
    </>
  );
}
export function Pitch({
  ids,
  formation,
  captain,
  select,
  drop,
  title,
}: {
  ids: string[];
  formation: string;
  captain: string;
  title?: string;
  select?: (i: number) => void;
  drop?: (from: number, to: number) => void;
}) {
  if (formation === five)
    return (
      <div className="field-board hoops-board">
        <div className="field-bar">
          <Ball size={20} />
          <strong>{title || "Đội hình NBA"}</strong>
          <span>{ids.filter(Boolean).length}/5</span>
          <b>NBA</b>
        </div>
        <div className="nba-court">
          {courtSpots.map(([x, y], i) => {
            const c = cardOf(ids[i]),
              role = courtRoles[i];
            return (
              <button
                key={role}
                type="button"
                className={"pitchspot nba-spot" + (c ? " has" : "")}
                style={{ left: x + "%", top: y + "%" }}
                aria-label={
                  role +
                  " · " +
                  (c
                    ? c.name + (captain === c.id ? " · Đội trưởng" : "")
                    : courtLabels[i] + " · chọn thẻ")
                }
                disabled={!select}
                draggable={!!c && !!drop}
                onDragStart={(e) => {
                  e.dataTransfer.effectAllowed = "move";
                  e.dataTransfer.setData("text/plain", String(i));
                }}
                onDragOver={(e) => {
                  if (drop) e.preventDefault();
                }}
                onDrop={(e) => {
                  e.preventDefault();
                  const from = e.dataTransfer.getData("text/plain");
                  if (/^[0-4]$/.test(from)) drop?.(+from, i);
                }}
                onClick={() => select?.(i)}
              >
                {c ? (
                  <FieldCard id={c.id} captain={c.id === captain} />
                ) : (
                  <>
                    <span className="pitch-null">
                      <Plus />
                    </span>
                    <span className="pitch-name">{courtLabels[i]}</span>
                  </>
                )}
                <span className="nba-role">{role}</span>
              </button>
            );
          })}
        </div>
      </div>
    );
  const rows = formations[formation] ?? formations["4-3-3"];
  let index = 0;
  return (
    <div className="field-board">
      <div className="field-bar">
        <Shield size={19} />
        <strong>{title || "Đội hình"}</strong>
        <span>{ids.slice(0, 11).filter(Boolean).length}/11</span>
        <b>{formation}</b>
      </div>
      <div className={"pitch" + (rows.length > 4 ? " compact-lines" : "")}>
        <Turf />
        {rows.map((n, k) => {
          const role =
            k === 0
              ? "GK"
              : k === 1
                ? "DF"
                : k === rows.length - 1
                  ? "FW"
                  : "MF";
          return (
            <div
              className="pitchrow"
              key={k}
              style={{
                gridTemplateColumns: "repeat(" + n + ", minmax(0,1fr))",
              }}
            >
              {Array.from({ length: n }, () => {
                const i = index++,
                  c = cardOf(ids[i]);
                return (
                  <button
                    type="button"
                    className={"pitchspot" + (c ? " has" : "")}
                    key={i}
                    aria-label={
                      "Vị trí " +
                      (i + 1) +
                      (c
                        ? " · " +
                          c.name +
                          (captain === c.id ? " · Đội trưởng" : "")
                        : " · " + role + " · chọn thẻ")
                    }
                    disabled={!select}
                    draggable={!!c && !!drop}
                    onDragStart={(e) => {
                      e.dataTransfer.effectAllowed = "move";
                      e.dataTransfer.setData("text/plain", String(i));
                    }}
                    onDragOver={(e) => {
                      if (drop) e.preventDefault();
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const raw = e.dataTransfer.getData("text/plain");
                      if (/^\d+$/.test(raw)) drop?.(Number(raw), i);
                    }}
                    onClick={() => select?.(i)}
                  >
                    {c ? (
                      <FieldCard id={c.id} captain={captain === c.id} />
                    ) : (
                      <>
                        <span className="pitch-null">
                          <Plus size={22} />
                        </span>
                        <span className="pitch-name">{role}</span>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
          );
        })}
      </div>
    </div>
  );
}
export function Squad() {
  const basketball = useCam().query.get("mon") === "nba";
  return (
    <SquadEditor
      key={basketball ? "nba" : "football"}
      basketball={basketball}
    />
  );
}
function SquadEditor({ basketball }: { basketball: boolean }) {
  const first = basketball ? 4 : 1,
    capacity = basketball ? 5 : 16,
    starters = basketball ? 5 : 11,
    defaultFormation = basketball ? five : "4-3-3";
  const ctx = useCam(),
    a = ctx.account,
    [slot, setSlot] = useState(first),
    [title, setTitle] = useState("Đội hình của tôi"),
    [formation, setFormation] = useState(defaultFormation),
    [ids, setIds] = useState<string[]>(Array(capacity).fill("")),
    [captain, setCaptain] = useState(""),
    [choose, setChoose] = useState<number | null>(null),
    [dirty, setDirty] = useState(false);
  useEffect(() => {
    const s = a?.squads.find((x) => x.slot === slot);
    setTitle(
      s?.title ?? (basketball ? "Đội NBA " : "Đội hình ") + (slot - first + 1),
    );
    setFormation(s?.formation ?? defaultFormation);
    setIds(s?.cards ?? Array(capacity).fill(""));
    setCaptain(s?.captain ?? "");
    setChoose(null);
    setDirty(false);
  }, [a?.id, slot]);
  const owned =
    a?.owned
      .filter((o) => o.kind === "card")
      .map((o) => cardOf(o.item)!)
      .filter((c) => !!c && !!c.hoops === basketball) ?? [];
  function swap(from: number, to: number) {
    if (from < 0 || from >= capacity || to < 0 || to >= capacity) return;
    const next = [...ids];
    [next[to], next[from]] = [next[from], next[to]];
    setIds(next);
    if (captain && !next.slice(0, starters).includes(captain)) setCaptain("");
    setDirty(true);
  }
  function fill(i: number, id: string) {
    if (id === ids[i]) {
      setChoose(null);
      return;
    }
    const c = cardOf(id),
      old = c ? ids.findIndex((v) => cardOf(v)?.name === c.name) : -1,
      next = [...ids];
    if (old >= 0) next[old] = basketball ? ids[i] : "";
    next[i] = id;
    setIds(next);
    if (captain && !next.slice(0, starters).includes(captain)) setCaptain("");
    setDirty(true);
    setChoose(null);
  }
  const [saving, setSaving] = useState(false);
  const [png, setPng] = useState("");
  useEffect(() => {
    if (!png) return;
    return () => URL.revokeObjectURL(png);
  }, [png]);
  async function exportImage() {
    if (saving) return;
    setSaving(true);
    try {
      const image = await renderTeamImage(ids, formation, captain, title);
      setPng(URL.createObjectURL(image));
    } catch {
      ctx.toast("Chưa tải được ảnh thẻ. Kiểm tra kết nối rồi thử lại.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <>
      <PageTitle kicker="Dream Team" title="Đội hình trong mơ">
        {basketball
          ? a
            ? "Chạm một vị trí để xếp thẻ NBA. Chọn cầu thủ đã có trên sân để đổi chỗ."
            : "Đội hình mẫu với 5 vị trí. Chạm vào thẻ để xem cầu thủ."
          : a
            ? "Chạm vào vị trí để chọn thẻ. Kéo cầu thủ sang vị trí khác để đổi chỗ."
            : "Thử các sơ đồ trên sân mẫu. Đăng nhập để xếp đội bằng thẻ của bạn."}
      </PageTitle>
      <div className="sport-filter" role="group" aria-label="Môn thể thao">
        {[false, true].map((nba) => (
          <button
            key={String(nba)}
            aria-pressed={basketball === nba}
            onClick={() => {
              if (
                nba !== basketball &&
                (!dirty || window.confirm("Bỏ thay đổi chưa lưu để đổi môn?"))
              )
                ctx.go("squad", nba ? { mon: "nba" } : undefined);
            }}
          >
            {nba && <Ball size={17} />}
            {nba ? "Bóng rổ · 5" : "Bóng đá · 11"}
          </button>
        ))}
      </div>
      {!a && basketball ? (
        <div className="squadlayout nba-squad">
          <Pitch
            title="Đội hình mẫu"
            ids={sampleFive}
            captain={sampleFive[0]}
            formation={five}
            select={(i) => ctx.card(sampleFive[i])}
          />
          <aside className="panel squadside">
            <h2>Đội hình NBA</h2>
            <div className="sport-guide">
              {courtRoles.map((role, i) => (
                <span key={role}>
                  <b>{role}</b>
                  {courtLabels[i]}
                </span>
              ))}
            </div>
            <p>Lưu tối đa 3 đội bóng rổ, chọn đội trưởng và xuất ảnh PNG.</p>
            <Login text="Đăng nhập để xếp đội" />
            <LinkTo
              p="album"
              args={{ bo: nbaSeries }}
              className="btn outline full"
            >
              Xem album NBA
            </LinkTo>
          </aside>
        </div>
      ) : !a ? (
        <div className="squadlayout">
          <Pitch
            title="Đội hình mẫu"
            ids={exampleTeam(formation)}
            captain="arsenal-odegaard"
            formation={formation}
          />
          <aside className="panel squadside">
            <h2>Thử sơ đồ</h2>
            <div className="formation-grid">
              {Object.keys(formations).map((f) => (
                <button
                  type="button"
                  key={f}
                  aria-pressed={formation === f}
                  onClick={() => setFormation(f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <p>
              Lưu tối đa 3 đội hình với cầu thủ trong sổ thẻ, chọn đội trưởng và
              xuất ảnh PNG.
            </p>
            <Login text="Đăng nhập để tạo đội hình" />
          </aside>
        </div>
      ) : (
        <>
          <div className="tabs">
            {[first, first + 1, first + 2].map((n) => (
              <button
                key={n}
                className={n === slot ? "sel" : ""}
                onClick={() => {
                  if (
                    n !== slot &&
                    (!dirty ||
                      window.confirm(
                        "Bỏ thay đổi chưa lưu để mở đội hình khác?",
                      ))
                  )
                    setSlot(n);
                }}
              >
                Đội hình {n - first + 1}
              </button>
            ))}
          </div>
          <div className={"squadlayout" + (basketball ? " nba-squad" : "")}>
            <Pitch
              title={title}
              ids={ids}
              formation={formation}
              captain={captain}
              select={setChoose}
              drop={swap}
            />
            <aside className="panel squadside">
              <h2>Chiến thuật</h2>
              <label>
                Tên đội
                <input
                  maxLength={40}
                  value={title}
                  onChange={(e) => {
                    setTitle(e.target.value);
                    setDirty(true);
                  }}
                />
              </label>
              {!basketball && (
                <label>
                  Sơ đồ
                  <select
                    value={formation}
                    onChange={(e) => {
                      setFormation(e.target.value);
                      setDirty(true);
                    }}
                  >
                    {Object.keys(formations).map((f) => (
                      <option key={f}>{f}</option>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Đội trưởng
                <select
                  value={captain}
                  onChange={(e) => {
                    setCaptain(e.target.value);
                    setDirty(true);
                  }}
                >
                  <option value="">Chưa chọn</option>
                  {ids
                    .slice(0, starters)
                    .filter(Boolean)
                    .map((id) => (
                      <option key={id} value={id}>
                        {cardOf(id)?.name}
                      </option>
                    ))}
                </select>
              </label>
              {basketball ? (
                <p>
                  {owned.length} thẻ NBA đã có ·{" "}
                  <LinkTo
                    p="album"
                    args={{ bo: nbaSeries }}
                    className="textlink"
                  >
                    Mở album
                  </LinkTo>
                </p>
              ) : (
                <>
                  <strong>Dự bị</strong>
                  <div className="bench">
                    {ids.slice(11).map((id, k) => (
                      <button
                        key={k}
                        aria-label={
                          "Dự bị " +
                          (k + 1) +
                          " · " +
                          (cardOf(id)?.name ?? "chọn thẻ")
                        }
                        onClick={() => setChoose(k + 11)}
                      >
                        {cardOf(id) ? (
                          <FieldCard id={id} />
                        ) : (
                          <span className="pitch-null">
                            <Plus size={18} />
                          </span>
                        )}
                      </button>
                    ))}
                  </div>
                </>
              )}
              <button
                className="btn primary full"
                disabled={ctx.busy || !title.trim()}
                onClick={async () => {
                  if (
                    await ctx.act({
                      action: "squad",
                      slot,
                      title,
                      formation,
                      cards: ids,
                      captain,
                    })
                  )
                    setDirty(false);
                }}
              >
                <Save size={16} />
                Lưu đội hình
              </button>
              <button
                className="btn outline full"
                disabled={saving || !ids.slice(0, starters).some(Boolean)}
                onClick={exportImage}
              >
                <Download size={16} />
                {saving ? "Đang xuất…" : "Xuất ảnh PNG"}
              </button>
            </aside>
          </div>
        </>
      )}
      {png && (
        <Modal title="Ảnh đội hình" close={() => setPng("")}>
          <img
            className="sheet-preview"
            src={png}
            alt={"Ảnh đội hình " + title + " · " + formation}
          />
          <a href={png} download="cam-doi-hinh.png" className="btn coral full">
            <Download size={16} />
            Tải ảnh PNG
          </a>
          <p className="note">
            Trên điện thoại, bạn cũng có thể nhấn giữ ảnh để lưu.
          </p>
        </Modal>
      )}
      {choose !== null && (
        <Modal
          title={
            basketball
              ? courtRoles[choose] + " · " + courtLabels[choose]
              : "Chọn cầu thủ · vị trí " + (choose + 1)
          }
          close={() => setChoose(null)}
        >
          {owned.length ? (
            <div className="playerlist">
              {owned.map((c) => (
                <button key={c.id} onClick={() => fill(choose, c.id)}>
                  <span className="squad-pick-art">
                    <CardFace data={c} />
                    <CopyBadge count={copiesOf(a, c.id)} />
                  </span>
                  <span>
                    <b>{c.name}</b>
                    <small>
                      {c.position} · {cardLabel(c)}
                    </small>
                  </span>
                  {ids.includes(c.id) && <small>Trong đội</small>}
                </button>
              ))}
            </div>
          ) : basketball ? (
            <Empty text="Mở pack NBA trong Túi đồ hoặc chọn thẻ NBA bằng ngày điểm danh.">
              <LinkTo
                p="bag"
                className="btn primary"
                onClick={() => setChoose(null)}
              >
                Vào Túi đồ
              </LinkTo>
            </Empty>
          ) : (
            <Empty text="Nhận bộ ba thẻ đầu tiên để xếp đội hình.">
              <LinkTo
                p="profile"
                args={{ start: "1" }}
                className="btn primary"
                onClick={() => setChoose(null)}
              >
                Chọn thẻ
              </LinkTo>
            </Empty>
          )}
          {ids[choose] && (
            <button
              className="btn outline full"
              onClick={() => fill(choose, "")}
            >
              Để trống vị trí
            </button>
          )}
        </Modal>
      )}
    </>
  );
}
