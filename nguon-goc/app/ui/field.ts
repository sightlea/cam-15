import { courtRoles, five } from "../../lib/nba-2026";
import { formations } from "../../lib/goods";
import { collections } from "../../lib/catalog";
import { artFor, cardOf, clubOf, premierNameWidth } from "./context";
import { localCrests } from "../../lib/crests";
import type { Card } from "../../lib/catalog";

type Draw = CanvasRenderingContext2D;
function plate(
  g: Draw,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  color: string,
) {
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(x, y, w, h, r);
  g.fill();
}

// Draw the same markings for the responsive team sheet and the downloadable PNG.
export function drawTurf(g: Draw, w: number, h: number) {
  g.save();
  const s = Math.min(w, h);
  const edge = s * 0.037;
  const grass = g.createLinearGradient(0, 0, 0, h);
  grass.addColorStop(0, "#096044");
  grass.addColorStop(0.42, "#17815a");
  grass.addColorStop(1, "#065039");
  g.fillStyle = grass;
  g.fillRect(0, 0, w, h);
  for (let i = 0; i < 14; i += 2) {
    g.fillStyle = "#a1ff8021";
    g.fillRect(0, (i * h) / 14, w, h / 14);
  }
  const glow = g.createRadialGradient(
    0.5 * w,
    h * 0.44,
    0,
    w * 0.5,
    h * 0.44,
    0.77 * s,
  );
  glow.addColorStop(0, "#80ff8920");
  glow.addColorStop(0.52, "#00352a0a");
  glow.addColorStop(1, "#00191691");
  g.fillStyle = glow;
  g.fillRect(0, 0, w, h);
  // Fine turf texture with a fixed pattern, independent of the player's cards.
  let seed = 301;
  function unit() {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  }
  for (const color of ["#dcffdf19", "#001d191e"]) {
    g.fillStyle = color;
    for (let i = 0; i < 9000; i++)
      g.fillRect(unit() * w, unit() * h, s * 0.0019, s * 0.003);
  }
  const center = w / 2;
  g.lineWidth = Math.max(1, s * 0.0028);
  g.strokeStyle = "#deffedd1";
  g.fillStyle = "#f0fffadc";
  function arc(x: number, y: number, r: number, start = 0, stop = 2 * Math.PI) {
    g.beginPath();
    g.arc(x, y, r, start, stop);
    g.stroke();
  }
  function dot(x: number, y: number, r: number) {
    g.beginPath();
    g.arc(x, y, r, 0, 2 * Math.PI);
    g.fill();
  }
  g.strokeRect(edge, edge, w - 2 * edge, h - edge * 2);
  g.beginPath();
  g.moveTo(edge, h / 2);
  g.lineTo(w - edge, h / 2);
  g.stroke();
  arc(center, h / 2, s * 0.12);
  dot(center, h / 2, s * 0.005);
  const boxHeight = Math.min(0.144 * h, 0.215 * w);
  for (const bottom of [false, true]) {
    g.save();
    if (bottom) {
      g.translate(0, h);
      g.scale(1, -1);
    }
    g.translate(0, edge);
    g.strokeRect(0.239 * w, 0, w * 0.522, boxHeight);
    g.strokeRect(0.378 * w, 0, w * 0.244, boxHeight * 0.347);
    g.strokeRect(0.426 * w, -edge * 0.65, w * 0.148, edge * 0.65);
    dot(center, boxHeight * 0.68, s * 0.0045);
    const radius = s * 0.105,
      a = Math.asin((boxHeight * 0.32) / radius);
    arc(center, boxHeight * 0.68, radius, a, Math.PI - a);
    arc(edge, 0, 0.028 * s, 0, Math.PI * 0.5);
    arc(w - edge, 0, 0.028 * s, Math.PI * 0.5, Math.PI);
    g.lineWidth = s * 0.001;
    g.strokeStyle = "#d5fffa70";
    for (let i = 1; i < 13; i++) {
      const x = 0.426 * w + (w * 0.148 * i) / 13;
      g.beginPath();
      g.moveTo(x, -edge * 0.65);
      g.lineTo(x, 0);
      g.stroke();
    }
    for (let i = 1; i <= 2; i++) {
      g.beginPath();
      g.moveTo(0.426 * w, -i * edge * 0.2);
      g.lineTo(0.574 * w, -i * edge * 0.2);
      g.stroke();
    }
    for (const x of [0, w]) {
      const light = g.createRadialGradient(x, -edge, 0, x, -edge, 0.35 * s);
      light.addColorStop(0, "#bcffd44a");
      light.addColorStop(1, "#cdffef00");
      g.fillStyle = light;
      g.fillRect(0, -edge, w, s * 0.4);
    }
    g.restore();
  }
  g.restore();
}
export function exampleTeam(formation: string) {
  const backs = [
    "ucl-2627-inter-federico-dimarco",
    "epl-2627-462424",
    "liverpool-van-dijk",
    "liverpool-alexander-arnold",
  ];
  const middle = [
    "arsenal-odegaard",
    "epl-2627-204480",
    "ucl-2627-real-madrid-jude-bellingham",
    "man-city-foden-heroes",
    "liverpool-mac-allister",
    "ucl-2627-man-utd-bruno-fernandes",
  ];
  const attack = [
    "ucl-2627-real-madrid-kylian-mbappe",
    "epl-2627-223094",
    "arsenal-saka-heroes",
  ];
  const rows = formations[formation];
  const squad = [
    "ucl-2627-liverpool-alisson-becker",
    ...backs.slice(0, rows[1]),
    ...middle.slice(
      0,
      rows.slice(2, -1).reduce((a, b) => a + b, 0),
    ),
    ...attack.slice(0, rows[rows.length - 1]),
  ];
  return squad;
}
async function picture(src: string) {
  const image = new Image();
  image.src = src;
  await image.decode();
  return image;
}

const isShield = (c: Card) =>
  c.collection === "epl-2627" || c.collection === "laliga-2627";

// Render a full shield in the exported lineup, including the transparent head
// above the frame. The canvas uses the same 300 x 400 grid as the album.
async function shieldTile(c: Card) {
  const isLaLiga = c.collection === "laliga-2627";
  const [shield, player, flag, logo, crest] = await Promise.all([
    picture(isLaLiga ? "/art/laliga-base.svg" : "/art/premier-base.svg"),
    picture(artFor(c)),
    picture("/art/flags/" + c.flag + ".png"),
    picture(isLaLiga ? "/art/laliga-mark.svg" : "/art/premier-mark.svg"),
    picture("/crests/" + localCrests[clubOf(c.club).name] + ".webp"),
  ]);
  const cv = document.createElement("canvas");
  cv.width = 300;
  cv.height = 400;
  const g = cv.getContext("2d")!;
  const size = Math.min(player.naturalWidth, player.naturalHeight);
  g.drawImage(player, 0, 0, size, size, 2, 0, 296, 296);
  g.globalCompositeOperation = "destination-in";
  const fade = g.createLinearGradient(0, 192, 0, 294);
  fade.addColorStop(0, "#000");
  fade.addColorStop(1, "transparent");
  g.fillStyle = fade;
  g.fillRect(0, 0, 300, 400);
  const side = g.createLinearGradient(0, 0, 300, 0);
  side.addColorStop(0, "transparent");
  side.addColorStop(0.12, "#000");
  side.addColorStop(0.88, "#000");
  side.addColorStop(1, "transparent");
  g.fillStyle = side;
  g.fillRect(0, 0, 300, 400);
  g.globalCompositeOperation = "destination-over";
  g.drawImage(shield, 0, 0, 300, 400);
  g.globalCompositeOperation = "source-over";
  g.textAlign = "center";
  g.fillStyle = "#fff";
  g.font = "700 29px Field, sans-serif";
  g.fillText(String(c.number), 58, 95);
  g.fillText(c.short.toUpperCase(), 150, 285, premierNameWidth(c.short));
  g.font = "700 16px Field, sans-serif";
  g.fillStyle = isLaLiga ? "#ffd59e" : "#93ffdb";
  g.fillText(c.position, 58, 115);
  g.fillText("26/27", 150, 360);
  const ratio = Math.min(48 / flag.naturalWidth, 34 / flag.naturalHeight);
  const fw = flag.naturalWidth * ratio,
    fh = flag.naturalHeight * ratio;
  g.drawImage(flag, 75 - fw / 2, 326 - fh / 2, fw, fh);
  g.drawImage(logo, 123, 293, 54, 54);
  g.drawImage(crest, 201, 302, 48, 48);
  return cv;
}
export async function renderTeamImage(
  ids: string[],
  formation: string,
  captain: string,
  title: string,
) {
  if (formation === five) return renderCourtImage(ids, captain, title);
  const width = 1440,
    rows = formations[formation],
    interval = 323,
    height = interval * rows.length + 60;
  const cv = document.createElement("canvas");
  cv.width = width;
  cv.height = height + 208;
  const g = cv.getContext("2d");
  if (!g) throw Error();
  const team = ids.slice(0, 11).map((id) => cardOf(id));
  const pictures = await Promise.all(
    team.map(async (c) => {
      if (!c) return null;
      if (isShield(c)) return shieldTile(c);
      return picture(artFor(c));
    }),
  );
  await document.fonts.ready;
  g.fillStyle = "#091e26";
  g.fillRect(0, 0, width, cv.height);
  g.font = '700 50px "Be Vietnam Pro",sans-serif';
  g.fillStyle = "#fff";
  g.fillText("Cảm", 44, 76);
  g.fillStyle = "#ff754c";
  g.fillText(".", 44 + g.measureText("Cảm").width, 76);
  g.fillStyle = "#fff";
  g.fillText(title.trim() || "Đội hình của tôi", 44, 150, 1090);
  g.textAlign = "right";
  g.fillStyle = "#a4f4cf";
  g.font = '700 38px "Be Vietnam Pro",sans-serif';
  g.fillText(formation, width - 44, 150);
  const labels = [
    ...new Set(
      team.flatMap((c) =>
        c ? [collections[c.collection].short + " " + c.season] : [],
      ),
    ),
  ];
  g.font = '700 27px "Be Vietnam Pro",sans-serif';
  g.fillText(labels.join("   /   "), width - 44, 72);
  g.translate(24, 184);
  const w = width - 48;
  drawTurf(g, w, height);
  let i = 0;
  g.textAlign = "center";
  for (const [r, n] of rows.entries()) {
    for (let j = 0; j < n; j++, i++) {
      const c = team[i],
        img = pictures[i];
      if (!c || !img) continue;
      const x = 60 + ((w - 120) * (j + 0.5)) / n,
        y = height - 30 - interval * (r + 0.5);
      g.save();
      g.translate(x, y);
      g.shadowOffsetY = 8;
      g.shadowBlur = 14;
      g.shadowColor = "#04211680";
      if (isShield(c)) {
        g.drawImage(img, -77, -135, 154, 205);
        g.shadowColor = "transparent";
      } else {
        plate(
          g,
          -77,
          -133,
          154,
          198,
          10,
          c.edition === "Base" ? "#d5e4f8" : "#ffd680",
        );
        g.shadowColor = "transparent";
        g.save();
        g.beginPath();
        g.roundRect(-72, -128, 144, 188, 7);
        g.clip();
        g.drawImage(img, -72, -128, 144, 188);
        g.restore();
      }
      if (c.id === captain) {
        plate(g, -96, -147, 49, 49, 25, "#ffcf5e");
        g.fillStyle = "#101e2c";
        g.font = "bold 31px sans-serif";
        g.fillText("C", -71, -111);
      }
      const limit = Math.min(330, (w - 120) / n - 10);
      g.font = '700 26px "Be Vietnam Pro",sans-serif';
      const words = c.name.split(" "),
        lines = [words[0]];
      for (const word of words.slice(1)) {
        const combined = lines[lines.length - 1] + " " + word;
        if (g.measureText(combined).width > limit - 12 && lines.length < 2)
          lines.push(word);
        else lines[lines.length - 1] = combined;
      }
      const plaque = Math.min(
        limit,
        Math.max(...lines.map((t) => g.measureText(t).width)) + 28,
      );
      plate(
        g,
        -plaque / 2,
        76,
        plaque,
        lines.length * 32 + 12,
        11,
        "#091e2cf2",
      );
      g.fillStyle = "#fff";
      lines.forEach((txt, k) => g.fillText(txt, 0, 107 + k * 32, plaque - 12));
      g.restore();
    }
  }
  return new Promise<Blob>((resolve, reject) =>
    cv.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Cannot render PNG"))),
      "image/png",
    ),
  );
}

// Card centers are shared with the live half court. Layout is PG, SG, SF, PF, C.
export const courtSpots = [
  [50, 76],
  [81, 58],
  [19, 58],
  [27, 22],
  [73, 22],
] as const;
async function renderCourtImage(ids: string[], captain: string, title: string) {
  const canvas = document.createElement("canvas");
  canvas.width = 1440;
  canvas.height = 1600;
  const g = canvas.getContext("2d");
  if (!g) throw Error();
  const squad = ids.map(cardOf);
  const [court, portraits] = await Promise.all([
    picture("/art/nba-court.svg"),
    Promise.all(squad.map((c) => (c ? picture(artFor(c)) : null))),
    document.fonts.ready,
  ]);
  g.fillStyle = "#101e34";
  g.fillRect(0, 0, 1440, 1600);
  g.font = '700 37px "Be Vietnam Pro",sans-serif';
  g.fillStyle = "#ffab62";
  g.fillText("Cảm.   /   NBA     2026/27", 53, 62);
  g.font = '700 58px "Be Vietnam Pro",sans-serif';
  g.fillStyle = "#fff";
  g.fillText(title.trim() || "Đội hình trong mơ", 50, 137, 1315);
  g.translate(20, 170);
  g.drawImage(court, 0, 0, 1400, 1400);
  for (const [i, [cx, cy]] of courtSpots.entries()) {
    const c = squad[i],
      img = portraits[i];
    g.save();
    g.translate(cx * 14, cy * 14);
    g.textAlign = "center";
    if (img && c) {
      g.shadowBlur = 24;
      g.shadowColor = "#03112c80";
      g.shadowOffsetY = 12;
      g.drawImage(img, -126, -168, 252, 336);
      g.shadowColor = "transparent";
      if (c.id === captain) {
        plate(g, 93, -181, 58, 58, 29, "#ffbf48");
        g.fillStyle = "#0a1631";
        g.font = "bold 32px sans-serif";
        g.fillText("C", 122, -141);
      }
    } else {
      plate(g, -101, -148, 202, 296, 16, "#0b132c80");
      g.strokeStyle = "#fff";
      g.lineWidth = 4;
      g.setLineDash([10, 11]);
      g.strokeRect(-100, -148, 200, 296);
    }
    const line = c ? courtRoles[i] + "  ·  " + c.name : courtRoles[i];
    g.font = '700 28px "Be Vietnam Pro", sans-serif';
    const w = Math.min(458, g.measureText(line).width + 44);
    plate(g, -w / 2, 177, w, 57, 12, "#101e34");
    g.fillStyle = "#fff";
    g.fillText(line, 0, 215, w - 32);
    g.restore();
  }
  return new Promise<Blob>((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(Error())), "image/png"),
  );
}
