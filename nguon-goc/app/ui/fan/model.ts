import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { fanHead, skinColors } from "./head";
import { fanProp } from "./props";
import {
  edition,
  piece,
  metals,
  boxColors,
  boxNames,
  type Look,
  type Piece,
  type Design,
  type Team,
  flags,
} from "../../../lib/fan";
import { goods } from "../../../lib/goods";
type Node = T.Object3D;
export type Pen = CanvasRenderingContext2D;
export type Assets = Map<string, CanvasImageSource>;
export type Paint = string | T.Material;
export function canvas(
  w: number,
  h: number,
  draw: (c: Pen, w: number, h: number) => void,
) {
  const a = document.createElement("canvas");
  a.width = w;
  a.height = h;
  const c = a.getContext("2d")!;
  draw(c, w, h);
  const map = new T.CanvasTexture(a);
  map.colorSpace = T.SRGBColorSpace;
  map.anisotropy = 4;
  return map;
}
export function mat(v: Paint, m = 0.04, r = 0.58) {
  return typeof v === "string"
    ? new T.MeshStandardMaterial({ color: v, metalness: m, roughness: r })
    : v;
}
export function tex(map: T.Texture, light = false, trans = false) {
  const options = {
    map,
    transparent: trans,
    depthWrite: !trans,
    side: T.DoubleSide,
  };
  return light
    ? new T.MeshBasicMaterial(options)
    : new T.MeshStandardMaterial({ ...options, roughness: 0.65 });
}
export const light = (color: string) => new T.MeshBasicMaterial({ color });
export function put<O extends Node>(o: O, parent: Node, x = 0, y = 0, z = 0) {
  o.position.set(x, y, z);
  parent.add(o);
  return o;
}
export function mesh(
  p: Node,
  g: T.BufferGeometry,
  m: Paint,
  x: number,
  y: number,
  z: number,
) {
  const a = put(new T.Mesh(g, mat(m)), p, x, y, z);
  a.receiveShadow = true;
  a.castShadow = !a.material.transparent;
  return a;
}
export function box(
  p: Node,
  m: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
  r = 0,
) {
  return mesh(
    p,
    r
      ? new RoundedBoxGeometry(w, h, d, 2, Math.min(w / 2, h / 2, d / 2, r))
      : new T.BoxGeometry(w, h, d),
    m,
    x,
    y,
    z,
  );
}
export function orb(
  p: Node,
  m: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const a = mesh(p, new T.SphereGeometry(1, 20, 14), m, x, y, z);
  a.scale.set(w, h, d);
  return a;
}
export function rod(
  p: Node,
  m: Paint,
  x: number,
  y: number,
  z: number,
  r: number,
  h: number,
  bt = r,
) {
  return mesh(p, new T.CylinderGeometry(r, bt, h, 32), m, x, y, z);
}
export function plane(
  p: Node,
  m: Paint,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
) {
  return mesh(p, new T.PlaneGeometry(w, h), m, x, y, z);
}
export const tilt = (o: Node) => {
  o.rotation.x = -Math.PI / 2;
  return o;
};
export function stroke(p: Node, m: Paint, coords: number[][], r: number) {
  return mesh(
    p,
    new T.TubeGeometry(
      new T.CatmullRomCurve3(coords.map((v) => new T.Vector3(...v))),
      16,
      r,
      7,
      false,
    ),
    m,
    0,
    0,
    0,
  );
}
export function text(
  c: Pen,
  s: string,
  x: number,
  y: number,
  max: number,
  size: number,
  col: string,
  style = "bold",
  font = "Arial, sans-serif",
) {
  c.fillStyle = col;
  c.font = style + " " + size + "px " + font;
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(s, x, y, max);
}
export function image(
  c: Pen,
  a: Assets,
  src: string,
  x: number,
  y: number,
  w: number,
  h: number,
) {
  const i = a.get(src);
  if (i) c.drawImage(i, x, y, w, h);
}
export const crest = (t: Team) => "/crests/" + t.badge + ".webp";
export const ink = (hex: string) => {
  const c = new T.Color(hex);
  return c.r * 0.24 + c.g * 0.66 + c.b * 0.1 > 0.48 ? "#14233d" : "#fffdfa";
};
export function shade(hex: string, k: number) {
  return "#" + new T.Color(hex).multiplyScalar(k).getHexString();
}
export function rings(parent: Node, m: Paint, profile: number[][]) {
  const xyz: number[] = [],
    uv: number[] = [],
    idx: number[] = [],
    N = 44;
  const h = profile.at(-1)![0] - profile[0][0];
  for (let j = 0; j < profile.length; j++) {
    const [y, w, d] = profile[j];
    for (let i = 0; i <= N; i++) {
      const a = (i / N - 0.5) * Math.PI * 2;
      xyz.push(Math.sin(a) * w, y, Math.cos(a) * d);
      uv.push(i / N, (y - profile[0][0]) / h);
      const k = j * (N + 1) + i;
      if (i < N && j < profile.length - 1)
        idx.push(k, k + 1, k + N + 1, k + N + 1, k + 1, k + N + 2);
    }
  }
  const g = new T.BufferGeometry();
  g.setAttribute("position", new T.Float32BufferAttribute(xyz, 3));
  g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  const a = mesh(parent, g, m, 0, 0, 0);
  a.material.side = T.DoubleSide;
  return a;
}
const white = "#fffaf3",
  navy = "#10203a";
const trainers = [
  "#212837",
  "#f6faff",
  "#f45d0b",
  "#a0b1c8",
  "#69ce20",
  "#f47f99",
  "#1356cc",
  "#58efc5",
  "#dd1c32",
  "#e8ac44",
  "#6a42b2",
  "#c22a33",
  "#fa936a",
  "#297ddb",
  "#9067bb",
  "#eee4d3",
  "#ec9524",
  "#2b8156",
  "#15171f",
  "#64c3e6",
];
function boot(p: Node, id: number, side: number, tier: number) {
  const m = trainers[id] ?? navy,
    high = id >= 10,
    color = tier >= 3 ? "#ffd989" : ink(m),
    sole = high ? white : shade(m, 0.41);
  const foot = put(new T.Group(), p, side * 0.151, 0, 0.02);
  foot.rotation.y = side * 0.122;
  box(foot, sole, 0, 0.049, 0.054, 0.214, 0.079, 0.378, 0.038);
  box(foot, m, 0, 0.097, 0.054, 0.212, 0.12, 0.37, 0.054);
  orb(foot, m, 0, 0.133, 0.002, 0.104, high ? 0.113 : 0.086, 0.13);
  rod(foot, m, 0, 0.164, -0.014, 0.096, high ? 0.15 : 0.07, 0.1);
  rod(foot, color, 0, high ? 0.23 : 0.19, -0.014, 0.096, 0.015);
  for (let k = 0; k < 4; k++) {
    box(
      foot,
      color,
      0,
      0.2 - 0.012 * k,
      0.075 + 0.025 * k,
      0.095,
      0.012,
      0.019,
      0.005,
    ).rotation.x = 0.45;
  }
  for (const d of [-1, 1])
    for (let i = 0; i < 3; i++) {
      box(
        foot,
        color,
        d * 0.105,
        0.11,
        0.012 + 0.047 * i,
        0.007,
        0.066,
        0.018,
        0.002,
      ).rotation.x = -0.6;
    }
  if (!high)
    for (const z of [-0.076, 0.026, 0.172])
      for (const x of [-0.068, 0.068])
        rod(foot, color, x, 0.018, z, 0.017, 0.036, 0.014);
}
function fabric(
  t: Team | undefined,
  base: string,
  trim: string,
  look: Look,
  a: Assets,
  tier: number,
) {
  const hoops = t?.league === "nba";
  return tex(
    canvas(768, 320, (c, w, h) => {
      c.fillStyle = base;
      c.fillRect(0, 0, w, h);
      c.fillStyle = trim;
      c.strokeStyle = trim;
      switch (t?.pattern) {
        case "stripes":
        case "pinstripe":
          for (let x = 0; x < w; x += 64)
            c.fillRect(x - 12, 0, t.pattern === "stripes" ? 30 : 4, h);
          break;
        case "halves":
          c.fillRect(0, 0, w / 2, h);
          break;
        case "sash":
          c.lineWidth = 43;
          c.beginPath();
          c.moveTo(248, 0);
          c.lineTo(510, h);
          c.stroke();
          break;
        case "hoops":
          for (let y = 20; y < h; y += 57) c.fillRect(0, y, w, 26);
          break;
        case "center":
        case "cross":
          c.fillRect(w * 0.46, 0, w * 0.08, h);
          if (t.pattern === "center") {
            c.fillStyle = white;
            c.fillRect(w * 0.45, 0, 4, h);
            c.fillRect(w * 0.55, 0, 4, h);
          } else c.fillRect(0, 95, w, 29);
          break;
        case "band":
          c.fillRect(0, 85, w, 57);
          break;
      }
      c.fillStyle = trim;
      for (const x of [179, 563]) c.fillRect(x, 0, hoops ? 24 : 10, h);
      for (let y = 0; y < h; y += 5) {
        c.fillStyle = "rgba(255,255,255,.055)";
        c.fillRect(0, y, w, 1);
      }
      const accent = tier >= 3 ? metals[tier] : trim;
      c.fillStyle = accent;
      c.fillRect(0, h - 13, w, 7);
      const main = ink(base);
      c.shadowColor = base;
      c.shadowBlur = 8;
      c.lineWidth = 3;
      if (hoops)
        text(
          c,
          t!.name.split(" ").at(-1)!.toUpperCase(),
          384,
          104,
          193,
          36,
          main,
          "900 italic",
        );
      else {
        if (t) image(c, a, crest(t), 427, 70, 53, 53);
        text(c, "Cảm.", 318, 98, 51, 21, main, "bold italic");
      }
      text(
        c,
        look.number || "10",
        384,
        hoops ? 189 : 188,
        146,
        hoops ? 114 : 102,
        main,
        "900",
      );
      for (const x of [0, w]) {
        text(c, (look.print || "CẢM").toUpperCase(), x, 91, 208, 36, main);
        text(c, look.number || "10", x, 190, 182, 142, main, "900");
      }
      if (tier >= 1) {
        c.shadowBlur = 0;
        text(c, "★".repeat(tier), 450, 64, 56, 13, metals[tier]);
      }
    }),
  );
}
export function body(look: Look, a: Assets, only = "") {
  const p = new T.Group();
  const v = (k: string) => piece(look[k]),
    index = (k: string, i = -1) => v(k)?.idx ?? i;
  const face = index("face", 0),
    skin = skinColors[face],
    shirt = v("shirt"),
    trunk = v("shorts"),
    sock = v("socks");
  const team = shirt?.team,
    hoops = team?.league === "nba",
    long = trunk?.team?.league === "nba";
  const top =
      team?.shirt ?? goods.find((g) => g.id === look.shirt)?.tone ?? "#fffaf5",
    trim = team?.trim ?? "#0a645c";
  const shorts = trunk?.team?.shorts ?? "#fffaf5",
    st = trunk?.team?.trim ?? "#13675f";
  const sockC = sock?.team?.socks ?? "#fffcf4",
    band = sock?.team?.shirt ?? "#106459";
  const pantsEnd = long ? 0.49 : 0.598;
  if (!only || ["face", "hair", "hat", "eyes", "mask"].includes(only)) {
    const head = fanHead(
      face,
      index("hair", 0),
      index("hat", look.hat === "cap-navy" ? 1 : -1),
      index("eyes"),
      index("mask"),
    );
    put(head, p, 0, 1.995, 0);
    head.rotation.y = look.pose === "1" ? -0.15 : look.pose === "2" ? 0.18 : 0;
  }
  if (!only) rod(p, skin, 0, 1.51, 0, 0.139, 0.255, 0.122);
  if (!only || only === "shirt") {
    rings(p, fabric(team, top, trim, look, a, shirt?.tier || 0), [
      [0.865, 0.27, 0.182],
      [0.882, 0.277, 0.19],
      [0.922, 0.269, 0.181],
      [1.034, 0.246, 0.18],
      [1.21, 0.26, 0.191],
      [1.335, 0.28, 0.169],
      [1.37, 0.26, 0.158],
      [1.414, 0.146, 0.119],
      [1.418, 0.118, 0.109],
    ]);
    rings(p, trim, [
      [1.396, 0.185, 0.14],
      [1.427, 0.146, 0.125],
      [1.427, 0.128, 0.112],
    ]);
    stroke(
      p,
      trim,
      [
        [-0.125, 1.414, 0.08],
        [0, 1.343, 0.174],
        [0.125, 1.414, 0.08],
      ],
      0.015,
    );
    if (look.scarf && !only) {
      const c = look.scarf === "scarf-blue" ? "#258ed0" : "#b9283e";
      orb(p, c, 0, 1.438, 0, 0.24, 0.063, 0.195);
      box(p, c, 0.114, 1.27, 0.194, 0.091, 0.34, 0.043, 0.02);
      box(p, white, 0.114, 1.154, 0.217, 0.09, 0.03, 0.004);
    }
  }
  for (const side of [-1, 1]) {
    if (!only || only === "shirt") {
      const arm = put(new T.Group(), p, side * 0.256, 1.29, 0);
      arm.rotation.z =
        side *
        (look.pose === "1" && side === 1
          ? 1.06
          : look.pose === "2"
            ? 0.444
            : 0.21);
      if (!only) {
        rod(arm, skin, 0, -0.176, 0, 0.086, 0.35, 0.072);
        if (hoops) orb(arm, skin, 0, 0, 0, 0.093, 0.099, 0.104);
        const elbow = put(new T.Group(), arm, 0, -0.32, 0);
        elbow.rotation.x = look.pose === "1" && side === 1 ? -1.24 : -0.18;
        orb(elbow, skin, 0, 0, 0, 0.074, 0.084, 0.076);
        rod(elbow, skin, 0, -0.098, 0, 0.078, 0.19, 0.061);
        orb(elbow, skin, 0, -0.224, 0.003, 0.076, 0.102, 0.082);
        orb(elbow, skin, -side * 0.041, -0.207, 0.062, 0.045, 0.055, 0.04);
      }
      if (!hoops) {
        const sleeve = team?.pattern === "sleeves" ? trim : top;
        orb(arm, sleeve, 0, -0.002, 0, 0.109, 0.102, 0.126);
        const roll = rod(arm, sleeve, 0, -0.077, 0, 0.108, 0.159, 0.113);
        roll.scale.z = 1.13;
        rod(
          arm,
          team?.pattern === "sleeves" ? top : trim,
          0,
          -0.158,
          0,
          0.114,
          0.027,
          0.113,
        ).scale.z = 1.125;
        rod(arm, ink(top), 0, -0.13, 0, 0.114, 0.009).scale.z = 1.135;
      } else {
        const ring = mesh(
          p,
          new T.TorusGeometry(0.114, 0.012, 8, 36),
          trim,
          0.241 * side,
          1.272,
          0,
        );
        ring.rotation.y = Math.PI / 2;
        ring.scale.y = 1.09;
      }
    }
    const mid = side * 0.151;
    if (!only || only === "shorts") {
      const leg = put(new T.Group(), p, mid * 0.88, 0, 0);
      rings(leg, shorts, [
        [pantsEnd, 0.138, 0.149],
        [pantsEnd + 0.025, 0.14, 0.15],
        [0.74, 0.136, 0.15],
        [0.799, 0.129, 0.145],
        [0.845, 0.118, 0.125],
        [0.895, 0.109, 0.106],
      ]);
      rings(leg, st, [
        [pantsEnd + 0.015, 0.142, 0.151],
        [pantsEnd + 0.038, 0.141, 0.152],
      ]);
      box(
        leg,
        st,
        side * 0.135,
        (0.87 + pantsEnd) / 2,
        0,
        0.015,
        0.87 - pantsEnd,
        0.04,
        0.006,
      );
      if (side === 1 && trunk?.team) {
        const url = crest(trunk.team);
        plane(
          leg,
          tex(
            canvas(120, 120, (c) => image(c, a, url, 0, 0, 120, 120)),
            false,
            true,
          ),
          0.01,
          pantsEnd + 0.101,
          0.153,
          0.084,
          0.084,
        );
      }
    }
    if (!only) {
      rod(
        p,
        skin,
        mid,
        (pantsEnd + 0.425) / 2,
        0,
        0.096,
        pantsEnd - 0.4,
        0.082,
      );
    }
    if (!only || only === "socks") {
      const h = sock?.team?.league === "nba" ? 0.345 : 0.434;
      rings(put(new T.Group(), p, mid, 0, 0), sockC, [
        [0.153, 0.075, 0.073],
        [0.255, 0.075, 0.073],
        [h - 0.048, 0.092, 0.091],
        [h, 0.09, 0.09],
      ]);
      for (let j = 0; j < 2; j++)
        rod(
          p,
          j === 0 && band === sockC ? ink(band) : band,
          mid,
          h - 0.016 - 0.032 * j,
          0,
          0.092,
          0.018,
        );
      if (!only && h < 0.4) rod(p, skin, mid, 0.383, 0, 0.083, 0.091, 0.081);
    }
    if (!only || only === "shoe")
      boot(p, index("shoe", 0), side, v("shoe")?.tier || 0);
  }
  if (!only || only === "shorts")
    rings(p, shorts, [
      [0.739, 0.19, 0.086],
      [0.778, 0.226, 0.121],
      [0.805, 0.239, 0.139],
      [0.837, 0.252, 0.163],
      [0.875, 0.254, 0.167],
      [0.898, 0.244, 0.163],
    ]);
  if (only === "shorts")
    rings(p, st, [
      [0.875, 0.255, 0.168],
      [0.899, 0.254, 0.168],
    ]);
  return p;
}

export function emblem(g: Design, a: Assets, look: Look = {}) {
  const p = new T.Group(),
    t = g.team,
    i = g.idx;
  if (g.kind === "ground") {
    box(p, "#273449", 0, 0, 0, 2.08, 1.08, 0.08, 0.04);
    plane(
      p,
      tex(
        canvas(960, 480, (c) =>
          image(c, a, "/fan/grounds/" + i + ".svg", 0, 0, 960, 480),
        ),
        true,
      ),
      0,
      0,
      0.045,
      2,
      1,
    );
    return p;
  }
  if (g.kind === "rug" && t) {
    const color = t.shirt;
    const tile = canvas(768, 384, (c, w, h) => {
      c.fillStyle = color;
      c.fillRect(0, 0, w, h);
      c.fillStyle = t.trim;
      c.globalAlpha = 0.17;
      for (let n = 0; n < 12; n++) c.fillRect(n * 75 - 26, 0, 32, h);
      c.globalAlpha = 0.9;
      c.lineWidth = 5;
      c.strokeStyle = ink(color);
      c.strokeRect(17, 17, w - 34, h - 34);
      c.lineWidth = 3;
      c.strokeRect(29, 29, w - 58, h - 58);
      c.beginPath();
      c.moveTo(w / 2, 29);
      c.lineTo(w / 2, h - 29);
      c.stroke();
      for (const side of [-1, 1]) {
        c.strokeRect(side === 1 ? w - 140 : 29, 89, 111, 206);
        c.strokeRect(side === 1 ? w - 76 : 29, 130, 47, 124);
      }
      c.beginPath();
      c.ellipse(w / 2, h / 2, 62, 151, 0, 0, Math.PI * 2);
      c.stroke();
      c.fillStyle = ink(color);
      c.fill();
      image(c, a, crest(t), 337, 69, 94, 246);
      for (let y = 0; y < h; y += 4) {
        c.fillStyle = "#301d161b";
        c.fillRect(0, y, w, 1);
      }
    });
    box(p, shade(color, 0.6), 0, 0, 0, 2, 1, 0.03, 0.015);
    plane(p, tex(tile), 0, 0, 0.017, 1.99, 0.99);
    return p;
  }
  if (g.kind === "art" && i < 3) {
    const glow = look.neon || "#ffba67",
      word = i === 1 ? "# " + (look.number || "10") : look.sign || "Cảm.";
    const map = canvas(600, 304, (c, w, h) => {
      c.shadowColor = glow;
      c.lineWidth = 5;
      c.lineCap = "round";
      c.strokeStyle = glow;
      for (let j = 0; j < 3; j++) {
        c.shadowBlur = 50 - j * 17;
        text(
          c,
          word,
          300,
          145,
          w - 66,
          i === 0 ? 140 : 113,
          j === 2 ? "#fffaf0" : glow,
          i === 0 ? "bold italic" : "bold",
          i === 0 ? "Georgia,serif" : "Arial, sans-serif",
        );
        if (i === 0) {
          c.beginPath();
          c.moveTo(73, 252);
          c.quadraticCurveTo(260, 192, 510, 210);
          c.stroke();
        }
        if (i === 2) {
          c.beginPath();
          c.roundRect(32, 39, 536, 222, 34);
          c.stroke();
        }
      }
    });
    plane(p, tex(map, true, true), 0, 0, 0.045, 2, 1);
    return p;
  }
  const flag = g.kind === "flag",
    art = g.kind === "art",
    color =
      t?.shirt ??
      (art ? "#173547" : ["#442775", "#1246b4", "#712292", "#20304e"][i]);
  const w = art ? 1 : 1.56,
    h = art ? 1.33 : 1;
  const paint = canvas(450, art ? 600 : 288, (c, W, H) => {
    const grad = c.createLinearGradient(0, 0, W, H);
    grad.addColorStop(0, shade(color, 1.38));
    grad.addColorStop(1, shade(color, 0.54));
    c.fillStyle = grad;
    c.fillRect(0, 0, W, H);
    c.strokeStyle = ink(color);
    c.globalAlpha = 0.34;
    c.lineWidth = 4;
    c.strokeRect(14, 14, W - 28, H - 28);
    if (t || flag) {
      c.lineWidth = 27;
      c.beginPath();
      c.arc(40, -90, 352, 0, Math.PI);
      c.stroke();
      c.strokeStyle = t?.trim ?? "#ffffff";
      c.lineWidth = 54;
      c.beginPath();
      c.arc(W + 22, H + 10, 252, 0, 2 * Math.PI);
      c.stroke();
    }
    c.globalAlpha = 1;
    if (t) image(c, a, crest(t), 112, 31, 226, 226);
    if (flag) {
      text(c, i === 3 ? "●" : "✦", 225, 71, 130, 70, "#fce2a4");
      text(c, flags[i].split(" ")[0], 225, 145, 400, 93, white, "900 italic");
      text(c, flags[i].split(" ")[1], 225, 222, 300, 42, "#fdeac3");
    }
    if (art && i === 3) {
      c.fillStyle = "#edd1a6";
      c.fillRect(0, 0, W, H);
      c.fillStyle = "#c75032";
      c.beginPath();
      c.arc(236, 233, 165, 0, Math.PI * 2);
      c.fill();
      c.strokeStyle = navy;
      c.lineWidth = 22;
      c.beginPath();
      c.moveTo(55, 455);
      c.lineTo(184, 385);
      c.lineTo(266, 442);
      c.lineTo(385, 352);
      c.stroke();
      text(c, "Cảm.", 216, 520, 320, 87, navy, "900 italic");
    } else if (art && i === 4) {
      c.strokeStyle = "#ffffff";
      c.strokeRect(33, 33, 384, 534);
      c.strokeRect(135, 33, 180, 82);
      c.strokeRect(135, 485, 180, 82);
      c.strokeRect(33, 300, 384, 1);
      c.beginPath();
      c.arc(225, 300, 65, 0, Math.PI * 2);
      c.stroke();
      for (let j = 0; j < 20; j++) {
        c.fillStyle = j < 10 ? "#ff6948" : "#fff1bf";
        c.beginPath();
        c.arc(
          65 + ((j * 39) % 330),
          80 + ((j * 105) % 434),
          14,
          0,
          Math.PI * 2,
        );
        c.fill();
      }
    }
    if (!art)
      for (let x = 0; x < W; x++) {
        c.fillStyle = "rgba(0,0,0," + (0.06 + Math.sin(x * 0.053) * 0.05) + ")";
        c.fillRect(x, 0, 1, H);
      }
  });
  if (art && i === 5) {
    const jersey = body(look, a, "shirt");
    jersey.position.y = -1.135;
    jersey.rotation.y = Math.PI;
    p.add(jersey);
    stroke(
      p,
      "#cd9c65",
      [
        [-0.355, 0.13, -0.04],
        [0, 0.36, -0.04],
        [0.355, 0.13, -0.04],
      ],
      0.024,
    );
    stroke(
      p,
      "#efc580",
      [
        [0, 0.36, -0.04],
        [0.029, 0.443, -0.04],
        [-0.008, 0.48, -0.04],
        [-0.052, 0.454, -0.04],
      ],
      0.012,
    );
    return p;
  }
  if (art) box(p, "#aa7140", 0, 0, 0, w + 0.09, h + 0.09, 0.087, 0.03);
  else {
    rod(p, "#d5a15b", 0, h / 2, 0.016, 0.032, w + 0.17).rotation.z =
      Math.PI / 2;
    for (const s of [-1, 1])
      orb(p, "#ffbd64", s * (w / 2 + 0.085), h / 2, 0.016, 0.048, 0.048, 0.048);
  }
  const geo = new T.PlaneGeometry(w, h, 32, 8);
  if (!art) {
    const pos = geo.getAttribute("position");
    for (let n = 0; n < pos.count; n++)
      pos.setZ(n, Math.sin(pos.getX(n) * 17) * 0.026 * (0.5 - pos.getY(n)));
    geo.computeVertexNormals();
  }
  mesh(p, geo, tex(paint), 0, 0, 0.046);
  return p;
}
export function miniature(d: Design, a: Assets, look: Look = {}) {
  if (d.kind === "floor" || d.kind === "trophy") return fanProp(d.kind, d.idx);
  if (["art", "rug", "badge", "flag", "ground"].includes(d.kind))
    return emblem(d, a, look);
  return body(
    { ...look, [d.kind]: "id" in d ? String(d.id) : edition(d, 0).id },
    a,
    d.kind,
  );
}
export function measure(root: Node) {
  const bounds = new T.Box3().setFromObject(root, true);
  return {
    bounds,
    size: bounds.getSize(new T.Vector3()),
    mid: bounds.getCenter(new T.Vector3()),
  };
}
export function fit(root: Node, w: number, h: number, floor = false) {
  const g = new T.Group();
  g.add(root);
  const { size, bounds, mid } = measure(root);
  const f = Math.min(w / size.x, h / size.y);
  root.position.sub(new T.Vector3(mid.x, floor ? bounds.min.y : mid.y, mid.z));
  g.scale.setScalar(f);
  return g;
}
export function chest(n: number) {
  const p = new T.Group(),
    lid = new T.Group(),
    c = boxColors[n],
    dim = shade(c, 0.56),
    brass = mat(
      n === 4 ? "#fff3a6" : n === 2 ? "#e8cff1" : "#ffbf5d",
      0.4,
      0.31,
    );
  const h = [1.46, 0.68, 1, 1.02, 1.1, 1, 1, 0.96][n];
  const l = [0.18, 0.19, 0.22, 0.22, 0.35, 0.37, 0.32, 0.28][n];
  const w = n === 0 ? 1.39 : 1.75,
    d = n === 0 ? 0.92 : 1.18;
  box(p, dim, 0, 0.088, 0, w, 0.176, d, 0.077);
  box(p, c, 0, h / 2 + 0.055, 0, w, h - 0.06, d, 0.066);
  box(p, navy, 0, h, 0, w + 0.02, 0.049, d + 0.02, 0.018);
  put(lid, p, 0, h, -d / 2);
  const glow = box(
    p,
    light("#ffdf91"),
    0,
    h + 0.032,
    0,
    w - 0.104,
    0.025,
    d - 0.1,
    0.012,
  );
  glow.name = "glow";
  glow.visible = false;
  lid.name = "lid";
  lid.userData = { style: n, home: h };
  box(
    lid,
    n === 1 ? "#fffaf0" : c,
    0,
    l / 2 + 0.025,
    d / 2,
    w + 0.06,
    l,
    d + 0.06,
    0.079,
  );
  box(lid, brass, 0, 0.053, d / 2, w + 0.069, 0.046, d + 0.067, 0.02);
  for (const s of [-1, 1]) {
    const x = s * (w * 0.5 - 0.162);
    if (n !== 1) {
      box(p, brass, x, h / 2, 0, 0.094, h - 0.044, d + 0.035, 0.018);
      box(
        lid,
        brass,
        x,
        l / 2 + 0.045,
        d / 2,
        0.098,
        l + 0.038,
        d + 0.086,
        0.025,
      );
    }
    for (let i = 0; i < 2; i++)
      orb(
        p,
        brass,
        x,
        (i ? 0.81 : 0.18) * h,
        d / 2 + 0.031,
        0.029,
        0.029,
        0.016,
      );
    box(p, dim, (s * w) / 2, h * 0.6, 0, 0.08, 0.17, 0.458, 0.038);
    box(p, brass, s * (w / 2 + 0.02), h * 0.56, 0, 0.085, 0.064, 0.423, 0.028);
  }
  if (n === 0) {
    box(p, dim, 0, h / 2, d / 2 + 0.01, 0.03, h - 0.11, 0.04);
    for (const s of [-1, 1])
      for (let j = 0; j < 3; j++)
        box(
          p,
          navy,
          s * 0.26,
          1.11 + j * 0.091,
          d / 2 + 0.013,
          0.286,
          0.041,
          0.028,
          0.012,
        );
  }
  if (n === 3)
    for (let j = 1; j < 4; j++)
      box(p, dim, 0, (h * j) / 4, d / 2 + 0.001, w - 0.19, 0.018, 0.01);
  if ([2, 4].includes(n)) {
    stroke(
      lid,
      brass,
      [
        [-0.26, l, d / 2],
        [-0.22, l + 0.195, d / 2],
        [0.22, l + 0.195, d / 2],
        [0.26, l, d / 2],
      ],
      0.042,
    );
  }
  if (n === 7 || n === 6) {
    box(lid, brass, 0, l / 2 + 0.045, d / 2, w + 0.08, l + 0.028, 0.166, 0.01);
    for (const s of [-1, 1]) {
      const bow = mesh(
        lid,
        new T.TorusGeometry(0.18, 0.046, 8, 24),
        brass,
        s * 0.173,
        l + 0.17,
        d / 2,
      );
      bow.scale.set(1.2, 0.65, 1);
      bow.rotation.z = s * 0.43;
    }
  }
  box(p, brass, 0, h * 0.94, d / 2 + 0.048, 0.249, 0.253, 0.075, 0.038);
  orb(p, navy, 0, h * 0.94, d / 2 + 0.091, 0.047, 0.047, 0.03);
  const icon = canvas(384, 180, (ctx, w, h) => {
    ctx.fillStyle = navy;
    ctx.beginPath();
    ctx.roundRect(4, 4, w - 8, h - 8, 32);
    ctx.fill();
    text(
      ctx,
      n === 4 ? "★ Cảm. ★" : "Cảm.",
      192,
      63,
      328,
      84,
      white,
      "bold italic",
    );
    text(ctx, boxNames[n].toUpperCase(), 192, 134, 340, 37, "#ffd390");
  });
  plane(p, tex(icon, true, true), 0, h * 0.436, d / 2 + 0.051, 0.913, 0.417);
  return p;
}
export function dispose(o: Node) {
  o.traverse((el) => {
    if (el instanceof T.Mesh) {
      el.geometry.dispose();
      for (const m of Array.isArray(el.material)
        ? el.material
        : [el.material]) {
        m.map?.dispose();
        m.dispose();
      }
    }
  });
}
