import * as T from "three";
import { type Look, piece } from "../../../lib/fan";
import { shot, stage, files, lighting } from "./room";
import { miniature, fit, dispose, chest, type Assets } from "./model";
import { software } from "./software";

export type SceneOptions = {
  look: Look;
  mode: "wear" | "room" | "item" | "case";
  box?: number;
  item?: string;
};
export function engine(el: HTMLCanvasElement) {
  let active = true,
    scene: T.Scene | undefined,
    cam: T.OrthographicCamera | undefined,
    mesh: T.Object3D | undefined;
  let angle = 0,
    view = "",
    job = 0,
    frame = 0,
    clock = 0,
    offset = 0,
    dirty = false;
  const images: Assets = new Map();
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const gl = el.getContext("webgl2", {
    alpha: true,
    preserveDrawingBuffer: true,
    antialias: true,
  });
  const gpu = gl
    ? new T.WebGLRenderer({
        canvas: el,
        context: gl,
        alpha: true,
        antialias: true,
        preserveDrawingBuffer: true,
      })
    : undefined;
  if (gpu) gpu.setClearColor(0, 0);
  function draw() {
    if (!scene || !cam || !active) return;
    if (gpu) gpu.render(scene, cam);
    else software(el, scene, cam);
  }
  function paint() {
    dirty = true;
    if (!frame) frame = requestAnimationFrame(loop);
  }
  function loop(now: number) {
    frame = 0;
    if (!active || !mesh || document.hidden) return;
    const elapsed = now - clock,
      opening = view === "case" && !reduce && elapsed < 1350;
    if (dirty || opening || (gpu && !reduce && now - offset > 60)) {
      const t = Math.min(1, Math.max(0, (elapsed - 400) / 710));
      if (view === "case") {
        const lid = mesh.getObjectByName("lid");
        if (lid) {
          const open = reduce ? 1 : 1 - (1 - t) ** 3;
          const { style, home } = lid.userData;
          if (style === 1 || style === 6 || style === 7) {
            lid.position.y = home + open * (style === 1 ? 0.76 : 0.56);
            lid.rotation.x = -open * 0.22;
            lid.rotation.z = open * (style === 1 ? -0.13 : 0.13);
          } else {
            lid.rotation.x = -1.51 * open;
          }
        }
        mesh.rotation.set(
          0.23,
          angle,
          elapsed < 480 && !reduce ? Math.sin(elapsed * 0.044) * 0.068 : 0,
        );
        const lifted = 1 - (1 - t) ** 3;
        mesh.scale.setScalar(1 - lifted * 0.23);
        mesh.position.y =
          -lifted * 0.24 +
          (opening ? Math.abs(Math.sin(elapsed * 0.008)) * 0.065 : 0);
        const glow = mesh.getObjectByName("glow");
        if (glow) glow.visible = lifted > 0;
      } else if (view === "item") {
        mesh.rotation.y =
          angle + (reduce ? 0 : Math.sin(elapsed * 0.001) * 0.42);
      } else {
        mesh.rotation.y = angle;
        const head = mesh.getObjectByName("FanHead");
        if (head && !reduce && gpu) {
          head.rotation.z = 0.018 * Math.sin(now * 0.00135);
          head.position.y = 1.995 + 0.006 * Math.sin(now * 0.0026);
        }
      }
      offset = now;
      dirty = false;
      draw();
    }
    if (opening || (gpu && !reduce && view !== "case" && elapsed < 4600))
      frame = requestAnimationFrame(loop);
  }
  const resume = () => {
    if (!document.hidden) paint();
  };
  document.addEventListener("visibilitychange", resume);
  async function change({ look, mode, item, box }: SceneOptions) {
    const ticket = ++job;
    const d = piece(item);
    const urls =
      mode === "case"
        ? []
        : files(
            mode === "item" && d ? { [d.kind]: d.id } : look,
            mode !== "wear",
          );
    await Promise.all(
      urls.map(async (url) => {
        if (images.has(url)) return;
        const img = new Image();
        img.src = url;
        try {
          await img.decode();
          if (active) images.set(url, img);
        } catch {}
      }),
    );
    if (ticket !== job || !active) return;
    if (scene) dispose(scene);
    const prev = view;
    view = mode;
    const width =
        mode === "room"
          ? gpu
            ? 1680
            : 1200
          : mode === "wear"
            ? gpu
              ? 864
              : 580
            : 544,
      height = mode === "room" ? Math.round((width * 9) / 16) : width;
    if (gpu) gpu.setSize(width, height, false);
    else {
      el.width = width;
      el.height = height;
    }
    cam = shot(mode === "case" ? "item" : mode);
    if (mode === "room" || mode === "wear") {
      scene = stage(images, look, mode === "room");
      mesh = scene.getObjectByName("hero");
    } else {
      scene = lighting();
      const o =
        mode === "item" && d ? miniature(d, images, look) : chest(box || 0);
      if (mode === "item")
        o.rotation.set(
          d?.kind === "rug" ? 0.8 : 0.18,
          d?.kind === "shoe" ? -0.7 : 0,
          0,
        );
      mesh = fit(o, mode === "case" ? 1.66 : 1.89, 1.85);
      scene.add(mesh);
    }
    if (prev !== mode)
      angle = mode === "case" ? -0.48 : mode === "item" ? -0.27 : 0.12;
    clock = performance.now();
    dirty = true;
    if (frame) cancelAnimationFrame(frame);
    loop(clock);
  }
  return {
    change,
    rotate: (d: number) => {
      angle += d;
      paint();
    },
    reset: () => {
      angle = 0;
      paint();
    },
    dispose: () => {
      job++;
      active = false;
      document.removeEventListener("visibilitychange", resume);
      cancelAnimationFrame(frame);
      if (scene) dispose(scene);
      gpu?.dispose();
      images.clear();
    },
  };
}
