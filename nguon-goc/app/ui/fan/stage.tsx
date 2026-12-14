"use client";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import { Camera, Expand, Minimize, RotateCcw, RotateCw } from "lucide-react";
import type { SceneOptions, engine } from "./engine";
import { area, interior } from "../../../lib/fan";
import { useCam } from "../context";
import { cardOf } from "../context";
export const zoneNames: Record<string, string> = {
  card: "Thẻ",
  wall: "Tường",
  trophy: "Kệ cúp",
  floor: "Sàn",
  ground: "Bối cảnh",
  rug: "Thảm",
};
// Screen-space targets mirror the orthographic shelf and are independent of DPR.
const coords: Record<string, number[]> = {
  wall1: [36.9, 17.9, 18, 20],
  wall2: [59.3, 17.9, 21, 20],
  wall3: [83, 17.9, 19, 20],
  wall4: [30.2, 41.2, 8, 17],
  wall5: [87.2, 41.2, 8.4, 17],
  wall6: [93.5, 65.7, 10.5, 21],
  ground: [12, 21, 22, 24],
  rug: [59, 94, 50, 9],
  floor1: [29.9, 90, 9, 16],
  floor2: [5.6, 82, 10, 19],
  floor3: [91, 86, 13, 18],
};
for (let i = 0; i < 5; i++)
  coords["card" + (i + 1)] = [37 + i * 10.74, 66, 9.8, 23.3];
for (let i = 0; i < 4; i++)
  coords["trophy" + (i + 1)] = [41.7 + i * 11.34, 41, 9.4, 16];
type View = SceneOptions & {
  edit?: (slot: string) => void;
  focus?: string;
  tools?: boolean;
  inspect?: (slot: string) => void;
};
export function Stage({
  look,
  mode,
  box,
  item,
  edit,
  focus,
  tools = false,
  inspect,
}: View) {
  const ctx = useCam(),
    ref = useRef<HTMLCanvasElement>(null),
    holder = useRef<HTMLDivElement>(null);
  const renderer = useRef<ReturnType<typeof engine> | null>(null);
  const [large, expand] = useState(false),
    [loaded, set] = useState(false),
    [failed, fail] = useState(false);
  const start = useRef<number | null>(null),
    json = JSON.stringify(look);
  useEffect(
    () => () => {
      renderer.current?.dispose();
      renderer.current = null;
    },
    [],
  );
  useEffect(() => {
    let cancelled = false;
    async function run() {
      try {
        const { engine } = await import("./engine");
        if (!ref.current || cancelled) return;
        if (!renderer.current) renderer.current = engine(ref.current);
        await renderer.current.change({
          look: JSON.parse(json),
          mode,
          item,
          box,
        });
        if (!cancelled) set(true);
      } catch (e) {
        if (!cancelled) {
          console.error(e);
          fail(true);
        }
      }
    }
    void run();
    return () => {
      cancelled = true;
    };
  }, [json, mode, item, box]);
  useEffect(() => {
    if (!large) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") expand(false);
    };
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", close);
    return () => {
      window.removeEventListener("keydown", close);
      document.body.style.overflow = previous;
    };
  }, [large]);
  const room = mode === "room",
    spin = mode === "wear" || mode === "item";
  function save() {
    if (!ref.current) return;
    const link = document.createElement("a");
    link.download = room ? "Cam-Fan-Room.png" : "Cam-Outfit.png";
    link.href = ref.current.toDataURL("image/png");
    link.click();
  }
  return (
    <div
      ref={holder}
      className={"fr-view v-" + mode + (large ? " fr-max" : "")}
    >
      <div className="fr-render">
        {!loaded && !failed && (
          <div role="status" className="fr-pending">
            Đang dựng {mode === "case" ? "rương" : "mô hình"}…
          </div>
        )}
        {failed && (
          <div className="fr-pending" role="alert">
            Chưa tải được mô hình. Hãy thử tải lại trang.
          </div>
        )}
        <canvas
          ref={ref}
          style={{ touchAction: spin ? "pan-y" : "auto" }}
          aria-label={
            room
              ? "Phòng trưng bày 3D"
              : mode === "wear"
                ? "Nhân vật 3D, vuốt ngang để xoay"
                : "Mô hình 3D"
          }
          onPointerDown={(e) => {
            if (!spin) return;
            start.current = e.clientX;
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerUp={() => (start.current = null)}
          onPointerCancel={() => (start.current = null)}
          onPointerMove={(e) => {
            if (start.current !== null && spin) {
              renderer.current?.rotate((e.clientX - start.current) * 0.016);
              start.current = e.clientX;
            }
          }}
        />
        {room &&
          interior.map((k) => {
            const [x, y, w, h] = coords[k],
              id = look[k],
              c = area(k) === "card" && cardOf(id);
            if (!edit && !c && !(inspect && id)) return null;
            const label = zoneNames[area(k)] + " " + k.replace(/\D/g, "");
            return (
              <button
                key={k}
                type="button"
                className={
                  "fr-hot" +
                  (focus === k ? " active" : "") +
                  (edit ? " editing" : "") +
                  (id ? " filled" : "")
                }
                title={c ? c.name : label}
                aria-label={c ? label + " " + c.name : label}
                style={{
                  left: x + "%",
                  top: y + "%",
                  width: w + "%",
                  height: h + "%",
                }}
                onClick={() => {
                  expand(false);
                  if (edit) edit(k);
                  else if (c) ctx.card(c.id);
                  else inspect?.(k);
                }}
              >
                {edit && !id && "+"}
              </button>
            );
          })}
      </div>
      {tools && (
        <div className="fr-controls">
          {spin && (
            <>
              <button
                onClick={() => renderer.current?.rotate(-Math.PI / 4)}
                aria-label="Xoay trái"
              >
                <RotateCcw />
              </button>
              <button onClick={() => renderer.current?.reset()}>
                Chính diện
              </button>
              <button
                onClick={() => renderer.current?.rotate(Math.PI / 4)}
                aria-label="Xoay phải"
              >
                <RotateCw />
              </button>
            </>
          )}
          <button onClick={save} disabled={!loaded} aria-label="Lưu ảnh PNG">
            <Camera /> <span>Lưu ảnh</span>
          </button>
          <button
            onClick={() => expand(!large)}
            aria-label={large ? "Thu nhỏ" : "Phóng to"}
          >
            {large ? <Minimize /> : <Expand />}
          </button>
        </div>
      )}
    </div>
  );
}
