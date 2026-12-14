import * as T from "three";
import {
  piece,
  wear,
  slotGroups,
  area,
  type Look,
  demoLook,
} from "../../../lib/fan";
import { cards, clubs } from "../../../lib/catalog";
import {
  body,
  put,
  measure,
  mesh,
  mat,
  rod,
  plane,
  tex,
  canvas,
  ink,
  box,
  orb,
  light,
  tilt,
  text,
  image,
  fit,
  miniature,
  emblem,
  shade,
  crest,
  type Assets,
  type Pen,
} from "./model";
import { cardDemo } from "../../../lib/fan-demo";
export const showLook = () => ({
  ...demoLook(),
  ...Object.fromEntries(cardDemo.map((id, i) => ["card" + (i + 1), id])),
});
const plist = new Map(cards.map((c) => [c.id, c]));
const frameUrl = "/art/premier-base.svg";
export function files(look: Look, room = true) {
  const links = new Set<string>();
  for (const [k, v] of Object.entries(look)) {
    if (!room && slotGroups[area(k)]) continue;
    const item = piece(v);
    if (item?.team) links.add(crest(item.team));
    if (k === "ground" && item) links.add("/fan/grounds/" + item.idx + ".svg");
    if (area(k) === "card" && plist.has(v)) {
      links.add("/art/players/" + v + ".webp");
      if (v.startsWith("epl-2627")) links.add(frameUrl);
    }
  }
  return Array.from(links);
}
export const points: Record<string, number[]> = {
  wall1: [-1.55, 4.79, -2, 2.29, 1.39],
  wall2: [1.12, 4.79, -2, 2.72, 1.34],
  wall3: [3.97, 4.79, -2, 2.3, 1.39],
  wall4: [-2.36, 3.14, -2, 0.94, 1.12],
  wall5: [4.46, 3.14, -2, 1, 1.14],
  wall6: [5.22, 1.54, -2, 1.27, 1.53],
  trophy1: [-0.98, 2.69, -1.7, 1.03, 1.01],
  trophy2: [0.38, 2.69, -1.7, 1.12, 1.03],
  trophy3: [1.74, 2.69, -1.7, 1.12, 1.03],
  trophy4: [3.1, 2.69, -1.7, 1.12, 1.03],
  floor1: [-2.36, 0.025, 1.53, 1.05, 1.04],
  floor2: [-5.32, 0.025, -0.36, 1.02, 1.52],
  floor3: [4.92, 0.025, 0.73, 1.55, 1.245],
  rug: [1.1, 0.02, 0.4, 6.25, 3.87],
  ground: [-4.52, 3.54, -2.3, 2.86, 3.99],
};
slotGroups.card.forEach(
  (k, i) => (points[k] = [-1.56 + i * 1.288, 0.67, -1.72, 1.115, 1.56]),
);
export function roomCam() {
  const c = new T.OrthographicCamera(-6, 6, 3.375, -3.375, 0.1, 80);
  c.position.set(0, 6.42, 18);
  c.lookAt(0, 2.92, 0);
  c.updateMatrixWorld();
  return c;
}
export function shot(which: "room" | "wear" | "item") {
  if (which === "room") return roomCam();
  const d = which === "wear" ? 1.55 : 1.29,
    y = which === "wear" ? 1.34 : 0;
  const cam = new T.OrthographicCamera(-d, d, d, -d, 0.1, 50);
  cam.position.set(0, y + 0.47, 9);
  cam.lookAt(0, y, 0);
  return cam;
}
export function lighting() {
  const s = new T.Scene(),
    key = new T.DirectionalLight(0xfff2da, 2.22);
  key.position.set(-4.2, 6, 5);
  s.add(key);
  const back = new T.DirectionalLight(0xffdfbe, 2.1);
  back.position.set(3, 4, -4);
  s.add(back);
  const fill = new T.DirectionalLight(0xe1f2ff, 1.16);
  fill.position.set(2.5, 1.2, 5);
  s.add(fill);
  s.add(new T.HemisphereLight(0xfff9ed, 0xe1ceda, 1.52));
  return s;
}
function radial(
  c: Pen,
  x: number,
  y: number,
  w: number,
  h: number,
  from: string,
) {
  c.save();
  c.translate(x, y);
  c.scale(w, h);
  const fill = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  fill.addColorStop(0, from);
  fill.addColorStop(1, from.slice(0, 7) + "00");
  c.fillStyle = fill;
  c.fillRect(-1, -1, 2, 2);
  c.restore();
}
function soft(
  p: T.Object3D,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  wall = false,
) {
  const bl = plane(
    p,
    tex(
      canvas(128, 128, (c) => radial(c, 64, 64, 64, 64, "#191020a6")),
      true,
      true,
    ),
    x,
    y,
    z,
    w,
    h,
  );
  if (!wall) tilt(bl);
  return bl;
}
const wallThemes = [
  ["#524956", "#bc9580", "#765344"],
  ["#654758", "#dfa9a0", "#9a5d53"],
  ["#175a74", "#68abb2", "#a27c61"],
  ["#563938", "#b77745", "#744439"],
  ["#1a2644", "#485979", "#433644"],
];
function roomBase(p: T.Group, look: Look, a: Assets) {
  const ground = piece(look.ground);
  const mood = look.ground === "room-night" ? 4 : Number(look.season) || 0;
  const [deep, pale, timber] = wallThemes[mood];
  const wood = mat(timber),
    rim = mat("#d89b58", 0.22),
    gold = light("#fff2c2"),
    walnut = mat("#402832");
  const wall = canvas(1728, 900, (c, w, h) => {
    const grad = c.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, deep);
    grad.addColorStop(0.34, pale);
    grad.addColorStop(1, deep);
    c.fillStyle = grad;
    c.fillRect(0, 0, w, h);
    for (let i = 0; i < w; i += 96) {
      c.fillStyle = "#1a112309";
      c.fillRect(i, 0, 2, h);
      c.fillStyle = "#fff7d808";
      c.fillRect(i + 2, 0, 2, h);
    }
    for (const x of [640, 1022, 1434]) {
      radial(c, x, 55, 148, 322, "#ffe4a5d9");
      radial(c, x, 235, 190, 284, "#ffc36560");
    }
    for (const [x, y, width] of [
      [1018, 547, 467],
      [1018, 837, 553],
    ]) {
      radial(c, x, y, width, 115, "#f8964799");
      radial(c, x, y, width, 60, "#ffc671bd");
      radial(c, x, y, width, 28, "#ffd282b9");
    }
    radial(c, 0, 480, 620, 620, "#fde0ac87");
    const ao = c.createLinearGradient(0, 0, w, 0);
    ao.addColorStop(0, "#261725aa");
    ao.addColorStop(0.13, "#26172500");
    ao.addColorStop(0.9, "#26172500");
    ao.addColorStop(1, "#261725ae");
    c.fillStyle = ao;
    c.fillRect(0, 0, w, h);
  });
  plane(p, tex(wall, true), 0, 3, -2.42, 12.4, 6.22);
  const floor = canvas(1280, 640, (c, w, h) => {
    c.fillStyle = timber;
    c.fillRect(0, 0, w, h);
    for (let y = 0; y < h; y += 50) {
      for (let x = ((y / 50) % 3) * 110 - 330; x < w; x += 330) {
        const gr = c.createLinearGradient(0, y, 0, y + 50);
        gr.addColorStop(0, "#2609002c");
        gr.addColorStop(0.08, "#ffddbc44");
        gr.addColorStop(1, "#fffedc19");
        c.fillStyle = gr;
        c.fillRect(x, y, 328, 49);
        for (let z = 0; z < 20; z++) {
          c.fillStyle = z % 2 ? "#2a10220c" : "#ffdfa610";
          c.fillRect(
            x + ((z * 31) % 83),
            y + z * 2.35,
            193 + Math.sin(z) * 45,
            1,
          );
        }
      }
    }
    const ao = c.createLinearGradient(0, 0, 0, h);
    ao.addColorStop(0, "#14091eae");
    ao.addColorStop(0.21, "#45272d04");
    ao.addColorStop(0.92, "#180d1d44");
    ao.addColorStop(1, "#200f21cc");
    c.fillStyle = ao;
    c.fillRect(0, 0, w, h);
    radial(c, 164, 304, 446, 316, "#ffce8b99");
    radial(c, 998, 17, 342, 124, "#ffbe8199");
  });
  tilt(plane(p, tex(floor, true), 0, 0, 1.56, 13, 8));
  box(p, walnut, 0, 0.075, -2.295, 12.4, 0.15, 0.17);
  box(p, rim, 0, 0.16, -2.3, 12.4, 0.03, 0.17);
  box(p, walnut, 0, 5.99, -2.06, 12.4, 0.29, 0.96);
  box(p, light("#ffcb8f"), 0, 5.886, -1.58, 12.4, 0.031, 0.06);
  for (const x of [-1.55, 1.12, 3.97]) {
    rod(p, rim, x, 5.85, -1.8, 0.161, 0.097);
    rod(p, gold, x, 5.787, -1.8, 0.136, 0.036);
  }
  const win = canvas(540, 730, (c, w, h) => {
    const sky = c.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(
      0,
      ["#4290c1", "#ffb3ad", "#1597dc", "#ff8254", "#12243f"][mood],
    );
    sky.addColorStop(
      0.56,
      ["#ffddb2", "#ffddb8", "#c6edfc", "#ffde8c", "#617696"][mood],
    );
    sky.addColorStop(1, "#233648");
    c.fillStyle = sky;
    c.fillRect(0, 0, w, h);
    radial(c, 333, 225, 236, 264, "#fffbd6bc");
    for (let i = 0; i < 44; i++) {
      c.fillStyle = i % 3 ? "#43607766" : "#3d4f6499";
      c.fillRect(
        (i * 41) % 550,
        413 + Math.sin(i * 24) * 116,
        24 + Math.cos(i) * 22,
        500,
      );
    }
    for (let j = 0; j < 64; j++) {
      c.fillStyle = ["#4b683c", "#e2849b", "#4e824c", "#ce7639", "#abbccc"][
        mood
      ];
      c.globalAlpha = 0.76;
      c.beginPath();
      c.arc((j * 39) % 570, 540 + Math.cos(j) * 57, 52, 0, Math.PI * 2);
      c.fill();
    }
    if (ground) {
      c.globalAlpha = 1;
      image(c, a, "/fan/grounds/" + ground.idx + ".svg", -349, 0, 1238, 730);
    }
    if (mood === 4)
      for (let k = 0; k < 128; k++) {
        c.fillStyle = "#ffffffbb";
        c.beginPath();
        c.arc(
          (k * 83) % 544,
          (k * k * 33) % 730,
          1.5 + (k % 4),
          0,
          Math.PI * 2,
        );
        c.fill();
      }
  });
  plane(p, tex(win, true), -4.54, 3.45, -2.36, 2.8, 4.06);
  const trim = mat("#ffe6c7");
  for (const x of [-5.968, -3.12, -4.72])
    box(
      p,
      trim,
      x,
      3.45,
      -2.275,
      x === -4.72 ? 0.055 : 0.126,
      4.27,
      0.148,
      0.024,
    );
  for (const y of [1.365, 4.66, 5.512])
    box(
      p,
      trim,
      -4.54,
      y,
      -2.22,
      2.977,
      y === 4.66 ? 0.064 : 0.136,
      0.313,
      0.022,
    );
  for (let j = 0; j < 5; j++) {
    const bar = box(
      p,
      wood,
      -4.54,
      5.475 - j * 0.105,
      -2.134,
      2.91,
      0.09,
      0.06,
      0.02,
    );
    bar.rotation.x = 0.4;
  }
  for (const [y, w] of [
    [0.598, 6.68],
    [2.62, 5.52],
  ]) {
    soft(p, 1.04, y - 0.08, -2.405, w * 1.35, 0.45, true);
    box(p, wood, 1.04, y, -1.87, w, 0.141, 1.008, 0.036);
    box(p, rim, 1.04, y + 0.023, -1.36, w - 0.036, 0.035, 0.01);
    box(p, gold, 1.04, y - 0.068, -1.426, w - 0.14, 0.023, 0.033, 0.01);
  }
}
function displayCard(parent: T.Group, id: string, a: Assets) {
  const c = plist.get(id);
  const frame = mat(c ? "#e3b672" : "#d2b19b", 0.27, 0.34);
  box(parent, frame, 0, 0.026, 0, 1.119, 0.052, 0.274, 0.015);
  if (!c) return;
  const paint = canvas(300, 400, (ctx, w, h) => {
    const club = clubs.find((t) => t.id === c.club);
    const url = "/art/players/" + id + ".webp";
    if (c.hoops) {
      image(ctx, a, url, 0, 0, w, h);
      return;
    }
    const epl = c.collection === "epl-2627";
    ctx.fillStyle = club?.color || "#303261";
    ctx.fillRect(0, 0, w, h);
    if (epl) image(ctx, a, frameUrl, 0, 0, w, h);
    image(ctx, a, url, 3, 1, 294, epl ? 294 : 326);
    const gradient = ctx.createLinearGradient(0, 200, 0, h);
    gradient.addColorStop(0, "#100a2200");
    gradient.addColorStop(0.72, "#160e31f9");
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 200, w, 200);
    text(ctx, c.short.toUpperCase(), 150, 302, 257, 35, "#ffffff");
    text(
      ctx,
      "#" +
        c.number +
        "    " +
        c.position +
        "    •    " +
        (c.collection === "ucl-2627" ? "C1" : epl ? "EPL 26/27" : "EPL 23/24"),
      150,
      350,
      250,
      23,
      "#f7da90",
    );
  });
  box(parent, frame, 0, 0.807, 0, 1.138, 1.507, 0.092, 0.055);
  plane(parent, tex(paint, true, true), 0, 0.808, 0.049, 1.087, 1.439);
  for (const x of [-0.536, 0.536])
    for (const y of [0.102, 1.51])
      orb(parent, light("#fff4e1"), x, y, 0.053, 0.018, 0.018, 0.018);
}
export function stage(a: Assets, look: Look, room = true) {
  const s = lighting(),
    p = put(new T.Group(), s);
  const hero = body(look, a);
  hero.name = "hero";
  if (!room) {
    put(hero, p);
    soft(p, 0, -0.002, 0, 1.57, 0.993);
    return s;
  }
  roomBase(p, look, a);
  put(hero, p, -3.918, 0.203, 1.03);
  hero.scale.setScalar(1.618);
  soft(p, -3.918, 0.012, 1.1, 3.9, 2.8);
  rod(p, mat("#302831", 0.2), -3.918, 0.074, 1.03, 1.056, 0.148, 1.09);
  rod(p, light("#ffda88"), -3.918, 0.142, 1.03, 1.058, 0.028);
  rod(p, "#5b4e4a", -3.918, 0.177, 1.03, 0.99, 0.051, 1.048);
  soft(p, -3.93, 0.208, 1.13, 1.91, 1.14);
  for (const [k, [x, y, z, w, h]] of Object.entries(points)) {
    const group = area(k),
      v = look[k],
      d = piece(v);
    if (group === "ground") continue;
    if (group === "card") {
      const parent = put(new T.Group(), p, x, y, z);
      displayCard(parent, v, a);
      if (v) soft(p, x, y + 0.68, -2.38, w * 1.55, 2.35, true);
      continue;
    }
    if (!d && !(v === "wall-pennant" || v === "wall-poster")) continue;
    const item =
      d ?? piece(v === "wall-poster" ? "fr-art-4-0" : "fr-flag-0-0")!;
    if (group === "rug") {
      const rug = emblem(item, a, look);
      rug.scale.set(w / 2, h, 0.87);
      tilt(put(rug, p, x, y, z));
      continue;
    }
    const onFloor = group !== "wall";
    const prop = miniature(item, a, look);
    if (onFloor) {
      prop.rotation.y = k.endsWith("2") ? 0.28 : -0.32;
      const height = group === "floor" && item.idx < 2 ? 0.76 : h;
      const obj = fit(prop, w, height, true);
      put(obj, p, x, y, z);
      const size = measure(obj).size;
      soft(p, x, y + 0.006, z, size.x * 1.62, size.z * 1.9);
    } else {
      const obj = fit(prop, w, h);
      put(obj, p, x, y, z);
      if (item.kind !== "art" || item.idx > 2)
        soft(p, x + 0.04, y - 0.096, -2.398, w * 1.58, h * 1.51, true);
    }
  }
  return s;
}
