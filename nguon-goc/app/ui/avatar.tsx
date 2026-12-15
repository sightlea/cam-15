"use client";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  Camera,
  Check,
  Crown,
  ImagePlus,
  Minus,
  Plus,
  Star,
  Trash2,
} from "lucide-react";
import {
  cardOf,
  ClubBadge,
  LinkTo,
  Modal,
  ownedCard,
  tone,
  useCam,
} from "./context";
import { cards, collectionList, cardLabel } from "../../lib/catalog";
import { goods } from "../../lib/goods";

type Fan = {
  id: string;
  name: string;
  avatar: string | null;
  equipped: Record<string, string>;
};
export function Portrait({
  fan,
  frame = fan.equipped.frame,
  size = "normal",
  children,
  hide = false,
}: {
  fan: Fan;
  frame?: string;
  size?: "tiny" | "normal" | "demo" | "mini";
  children?: ReactNode;
  hide?: boolean;
}) {
  const card = cardOf(frame),
    kind = card?.hoops
      ? "nba-rim"
      : card?.collection === "ucl-2627"
        ? "stars"
        : card?.collection === "epl-2627"
          ? "pl-mint"
          : card?.collection === "laliga-2627"
            ? "laliga-gold"
            : card
              ? "lion"
              : "plain",
    gear = goods.find((g) => g.id === frame);
  const badge = card ? card.name + " · " + cardLabel(card) : gear?.name;
  const [failed, fail] = useState("");
  const url =
    fan.avatar && !hide
      ? "/api/avatar?id=" +
        encodeURIComponent(fan.id) +
        "&v=" +
        encodeURIComponent(fan.avatar)
      : "";
  return (
    <span
      className={"fan-portrait " + size + " " + kind}
      style={tone(gear?.tone ?? "#f4744e")}
      title={badge ?? fan.name}
    >
      <span className="photo-round">
        {children ||
          (url && failed !== url ? (
            <img
              src={url}
              alt={"Ảnh đại diện " + fan.name}
              onError={() => fail(url)}
            />
          ) : (
            <span>{Array.from(fan.name)[0]?.toUpperCase()}</span>
          ))}
      </span>
      {card && (
        <>
          <span className="frame-no" aria-label={"Áo số " + card.number}>
            {card.number}
          </span>
          <span className="frame-club">
            <ClubBadge id={card.club} />
          </span>
          <span className="frame-jewel">
            {kind === "nba-rim" ? (
              <span aria-hidden="true">🏀</span>
            ) : kind === "stars" ? (
              <Star />
            ) : (
              <Crown />
            )}
          </span>
          <span className="frame-season">
            {kind === "lion" ? "23/24" : "26/27"}
          </span>
        </>
      )}
    </span>
  );
}
type Crop = { x: number; y: number; zoom: number };
const initial = { x: 0, y: 0, zoom: 1 };
function scale(im: HTMLImageElement, z: number) {
  return (360 * z) / Math.min(im.naturalWidth, im.naturalHeight);
}
function clamped(im: HTMLImageElement, c: Crop) {
  const ratio = scale(im, c.zoom);
  const trim = (v: number, dim: number) => {
    const m = Math.max(0, (dim * ratio - 360) / 2);
    return Math.max(-m, Math.min(m, v));
  };
  return {
    x: trim(c.x, im.naturalWidth),
    y: trim(c.y, im.naturalHeight),
    zoom: c.zoom,
  };
}
export function PortraitEditor({ close }: { close: () => void }) {
  const ctx = useCam(),
    a = ctx.account!;
  const [frame, setFrame] = useState(a.equipped.frame ?? ""),
    [im, setIm] = useState<HTMLImageElement | null>(null),
    [crop, place] = useState(initial),
    [discard, remove] = useState(false),
    [err, report] = useState(""),
    [decoding, setDecoding] = useState(false);
  const file = useRef<HTMLInputElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    drag = useRef<{ x: number; y: number; offset: Crop } | null>(null);
  useEffect(() => {
    const g = canvas.current?.getContext("2d");
    if (!im || !g) return;
    const w = im.naturalWidth * scale(im, crop.zoom),
      h = im.naturalHeight * scale(im, crop.zoom);
    g.fillStyle = "#e3e9ff";
    g.fillRect(0, 0, 360, 360);
    g.imageSmoothingQuality = "high";
    g.drawImage(im, (360 - w) / 2 + crop.x, (360 - h) / 2 + crop.y, w, h);
  }, [im, crop]);
  async function choose(f: File) {
    report("");
    if (f.size > 25 * 1024 * 1024) {
      report("Ảnh vượt 25 MB. Hãy chọn ảnh nhỏ hơn.");
      return;
    }
    if (
      f.type === "image/svg+xml" ||
      (!f.type.startsWith("image/") && f.type !== "")
    ) {
      report("Hãy chọn một tệp ảnh.");
      return;
    }
    const img = new Image(),
      url = URL.createObjectURL(f);
    setDecoding(true);
    try {
      img.src = url;
      await img.decode();
      if (!img.naturalHeight || img.naturalHeight * img.naturalWidth > 64000000)
        throw Error();
      setIm(img);
      place(initial);
      remove(false);
    } catch {
      report("Thiết bị không đọc được ảnh này. Thử ảnh JPG, PNG hoặc WebP.");
    } finally {
      URL.revokeObjectURL(url);
      setDecoding(false);
    }
  }
  async function save() {
    report("");
    let photo: string | null | undefined = discard ? null : undefined;
    if (im && canvas.current) {
      photo = canvas.current.toDataURL("image/jpeg", 0.9);
      if (photo.length > 200000)
        photo = canvas.current.toDataURL("image/jpeg", 0.75);
      if (!photo.startsWith("data:image/jpeg") || photo.length > 200000) {
        report("Chưa thể nén ảnh. Hãy thử ảnh khác.");
        return;
      }
    }
    if (await ctx.act({ action: "avatar", frame, photo })) close();
  }
  const available = cards.filter((c) => ownedCard(a, c.id)),
    ownedFrames = goods.filter((g) => g.slot === "frame" && ownedCard(a, g.id));
  return (
    <Modal title="Ảnh và khung đại diện" close={close} wide>
      <div className="portrait-top">
        <Portrait fan={a} frame={frame} size="demo" hide={discard}>
          {im && (
            <canvas
              ref={canvas}
              width={360}
              height={360}
              aria-label="Kéo để căn chỉnh ảnh"
              onPointerDown={(e) => {
                e.currentTarget.setPointerCapture(e.pointerId);
                drag.current = { x: e.clientX, y: e.clientY, offset: crop };
              }}
              onPointerMove={(e) => {
                const start = drag.current;
                if (!start) return;
                const k = 360 / e.currentTarget.getBoundingClientRect().width;
                place(
                  clamped(im, {
                    ...start.offset,
                    x: start.offset.x + (e.clientX - start.x) * k,
                    y: start.offset.y + (e.clientY - start.y) * k,
                  }),
                );
              }}
              onPointerUp={() => (drag.current = null)}
              onLostPointerCapture={() => (drag.current = null)}
              onPointerCancel={() => (drag.current = null)}
            />
          )}
        </Portrait>
        <div className="photo-options">
          <input
            type="file"
            accept="image/*"
            ref={file}
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              e.target.value = "";
              if (f) void choose(f);
            }}
          />
          <button
            className="btn primary"
            onClick={() => file.current?.click()}
            disabled={decoding || ctx.busy}
          >
            <ImagePlus size={17} />
            {decoding ? "Đang đọc ảnh…" : "Chọn ảnh từ máy"}
          </button>
          {im && (
            <>
              <label className="crop-zoom">
                <Minus size={15} />
                <input
                  type="range"
                  aria-label="Thu phóng ảnh"
                  min="1"
                  max="3.5"
                  step=".02"
                  value={crop.zoom}
                  onChange={(e) =>
                    place(
                      clamped(im, { ...crop, zoom: Number(e.target.value) }),
                    )
                  }
                />
                <Plus size={15} />
              </label>
              <small>Kéo ảnh trong vòng tròn để căn lại.</small>
            </>
          )}
          {!discard && (im || a.avatar) && (
            <button
              className="textlink clear-photo"
              disabled={decoding}
              onClick={() => {
                setIm(null);
                remove(true);
                report("");
              }}
            >
              <Trash2 size={14} /> Xóa ảnh
            </button>
          )}
          <p>
            {a.visible
              ? "Ảnh sẽ hiện trên hồ sơ công khai."
              : "Ảnh trên hồ sơ riêng tư chỉ mình bạn xem được. Bạn có thể bật hiển thị ảnh riêng trong Khán đài."}
          </p>
          {err && <p role="alert">{err}</p>}
        </div>
      </div>
      <div className="portrait-label">
        <h3>Khung của bạn</h3>
        <small>{available.length} khung thẻ</small>
      </div>
      <div className="plain-frames">
        {[{ id: "", name: "Mặc định" }, ...ownedFrames].map((g) => (
          <button
            key={g.id}
            aria-pressed={frame === g.id}
            onClick={() => setFrame(g.id)}
          >
            {frame === g.id && <Check size={14} />}
            {g.name}
          </button>
        ))}
      </div>
      {!available.length && (
        <p className="note">
          Mỗi thẻ cầu thủ bạn sở hữu mở thêm một khung.{" "}
          <LinkTo p="album" onClick={close} className="textlink">
            Mở sổ thẻ
          </LinkTo>
        </p>
      )}
      {collectionList.map((b) => {
        const list = available.filter((c) => c.collection === b.id);
        if (!list.length) return null;
        return (
          <div className="frame-set" key={b.id}>
            <b>
              {b.league} · {b.season}
            </b>
            <div>
              {list.map((c) => (
                <button
                  type="button"
                  key={c.id}
                  aria-label={"Khung " + c.name + " " + cardLabel(c)}
                  aria-pressed={frame === c.id}
                  onClick={() => setFrame(c.id)}
                >
                  <Portrait fan={a} size="mini" frame={c.id} hide>
                    <Camera size={18} />
                  </Portrait>
                  <strong>{c.short}</strong>
                  <small>{c.edition}</small>
                  {frame === c.id && (
                    <Check className="choice-tick" size={16} />
                  )}
                </button>
              ))}
            </div>
          </div>
        );
      })}
      <div className="photo-save">
        <button className="btn outline" onClick={close}>
          Hủy
        </button>
        <button
          className="btn coral"
          disabled={decoding || ctx.busy}
          onClick={save}
        >
          Lưu ảnh và khung
        </button>
      </div>
    </Modal>
  );
}
