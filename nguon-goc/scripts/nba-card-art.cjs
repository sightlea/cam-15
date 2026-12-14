// Reprint the static NBA album artwork from NBA.com transparent portrait files.
// From the project root: node scripts/nba-card-art.cjs path/to/pngs [playerId ...]
// Portraits: https://cdn.nba.com/headshots/nba/latest/1040x760/{id}.png
// Fonts: Barlow Condensed Bold + Bold Italic. All lettering is part of the print
// so the album, reveal, saved team sheet and mobile tiles use the same image.
const fs = require("node:fs");
const path = require("node:path");
const sharp = require("sharp");
const teams = require("../lib/nba-2026-data.json");
const [source, ...selected] = process.argv.slice(2);
const teamKey = {
  GSW: "gs",
  SAS: "sa",
  WAS: "wsh",
  UTA: "utah",
  NYK: "ny",
  NOP: "no",
};
const crestFiles = new Map();
const layers = (n, draw) =>
  Array.from({ length: n }, (_, i) => draw(i)).join("");
const png = async (file, width) =>
  "data:image/png;base64," +
  (await sharp(file).resize({ width }).png().toBuffer()).toString("base64");
async function type(text, size, y, fill, max, italic = true) {
  const f = "Barlow Condensed Bold " + (italic ? "Italic " : "") + size;
  const { width } = await sharp({ text: { text, font: f } }).metadata();
  const fit = Math.min(1, max / (width + 7));
  return `<text transform="translate(240 ${y}) scale(${fit} 1)" fill="${fill}" text-anchor="middle" font-style="${italic ? "italic" : "normal"}" font-size="${size}">${text}</text>`;
}
async function card(t, p, no) {
  const id = teamKey[t.abbr] || t.abbr.toLowerCase();
  if (!crestFiles.has(id))
    crestFiles.set(id, png("public/crests/nba-" + id + ".webp", 140));
  const [crest, head, first, last] = await Promise.all([
    crestFiles.get(id),
    png(path.join(source, p.id + ".png"), 795),
    type(p.first.toUpperCase(), 36, 464, t.trim, 346),
    type(p.last.toUpperCase(), 81, 539, "#fff", 416),
  ]);
  const main = t.color,
    trim = t.trim;
  // The Wizards p.39 team media portrait is 426x640, in contrast to the
  // horizontal league feed. Fit the original media print inside the frame.
  const portrait =
    p.id === 1642578
      ? `<g transform="translate(6 -21) scale(1.1)">
 <clipPath id="media"><path d="M0 431L88 383Q92 374 108 372L130 358Q145 350 139 310L127 257Q116 275 99 228Q86 196 119 207L113 152L137 97L177 65L223 64L261 85Q302 125 293 156L294 204Q330 192 305 253Q300 263 289 258L279 312Q276 358 296 364L332 385L426 433V600H0Z"/></clipPath>
 <image clip-path="url(#media)" width="426" height="640" xlink:href="${head}"/></g>`
      : `<image x="-94" y="34" width="668" height="488" xlink:href="${head}"/>`;
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="480" height="640" viewBox="0 0 480 640" font-family="Barlow Condensed,DejaVu Sans" font-weight="700" fill="white">
 <defs>
 <linearGradient id="edge" x2=".85" y2="1"><stop stop-color="#d7ecff"/><stop offset=".09" stop-color="#53616d"/><stop offset=".24" stop-color="white"/><stop offset=".46" stop-color="#262f45"/><stop offset=".59" stop-color="${trim}"/><stop offset=".72" stop-color="#fff"/><stop offset=".85" stop-color="#49536b"/><stop offset="1" stop-color="#ddebff"/></linearGradient>
 <linearGradient id="fade" x2="0" y2="1"><stop stop-color="#040918" stop-opacity="0"/><stop offset=".37" stop-color="#040a19" stop-opacity=".3"/><stop offset=".62" stop-color="#050c1e" stop-opacity=".95"/><stop offset=".82" stop-color="#040916"/><stop offset="1" stop-color="${main}"/></linearGradient>
 <linearGradient id="ink" x1=".15" x2=".88" y2=".9"><stop stop-color="${main}"/><stop offset=".45" stop-color="#101728"/><stop offset=".72" stop-color="${main}"/><stop offset="1" stop-color="#050919"/></linearGradient>
 <radialGradient id="glow"><stop stop-color="#fff"/><stop offset=".55" stop-color="${trim}"/><stop offset="1" stop-color="${main}" stop-opacity=".1"/></radialGradient>
 <pattern id="dot" width="9" height="9" patternUnits="userSpaceOnUse"><circle r="1.7" cx="3" cy="3" fill="#fff" opacity=".29"/></pattern>
 <pattern id="net" width="27" height="36" patternUnits="userSpaceOnUse"><path d="M0 0L27 36M27 0L0 36" fill="none" stroke="white" stroke-width="1.7" opacity=".3"/></pattern>
 <path id="frame" d="M40 12H440L468 40V600L440 628H40L12 600V40Z"/>
 <clipPath id="clip"><use xlink:href="#frame"/></clipPath>
 </defs>
 <rect width="480" height="640" rx="18" fill="url(#edge)"/>
 <rect x="5" y="5" width="470" height="630" rx="14" fill="#060c19"/>
 <g clip-path="url(#clip)">
 <rect width="480" height="640" fill="url(#ink)"/>
 <path d="M-20 240L510 -35V130L0 383Z" fill="${main}"/>
 <path d="M0 160L470 -36V150L0 375Z" fill="url(#dot)"/>
 <path d="M0 214L515 15L487 74L0 263Z" fill="${trim}" opacity=".4"/>
 <g transform="translate(240 258) rotate(-21)">
 <circle r="220" fill="url(#glow)"/>
 <g fill="none" stroke="${trim}"><circle r="213" stroke-width="4"/><circle r="226" stroke-width="1.3"/><circle r="232" stroke-dasharray="2 6" stroke-width="9"/></g>
 <g stroke="#0a1124" fill="none" stroke-width="8" opacity=".85"><circle r="204"/><path d="M-205 0H205M0 -205V205M-133 -156Q10 0 -133 156M133 -156Q-10 0 133 156"/></g>
 </g>
 <path fill="url(#net)" d="M0 316L480 182V487H0Z"/>
 ${layers(5, (i) => `<path d="M-10 ${345 + 14 * i}L475 ${165 + 14 * i}" stroke="${trim}" opacity="${i === 1 ? 1 : 0.38}" stroke-width="${i === 1 ? 6 : 1.8}"/>`)}
 ${portrait}
 <rect y="297" width="480" height="265" fill="url(#fade)"/>
 <path d="M0 457L140 435L50 464L0 470ZM480 434L356 461L480 447Z" fill="${trim}"/>
 <path d="M0 467L148 446M480 452L325 471" stroke="white" stroke-width="1.5"/>
 <path fill="#080e20" d="M0 0H116V104L64 131L0 104Z"/>
 <path d="M12 103L64 129L116 103V0" fill="none" stroke="${trim}" stroke-width="3"/>
 <text x="65" y="79" text-anchor="middle" font-size="67" font-style="italic">${p.shirt}</text>
 <text x="65" y="108" font-size="26" text-anchor="middle" fill="${trim}">${p.pos}</text>
 <circle cx="413" cy="69" r="46" fill="#fff" stroke="url(#edge)" stroke-width="5"/>
 <image x="372" y="28" width="82" height="82" xlink:href="${crest}"/>
 ${first}${last}
 <path d="M0 553H480V650H0Z" fill="#060d1e"/>
 <path d="M0 553H480" stroke="url(#edge)" stroke-width="5"/>
 <path d="M-10 555H150L123 627H0ZM490 555H330L357 627H480Z" fill="${main}"/>
 <path d="M149 556L122 630M331 556L358 630" stroke="${trim}" stroke-width="4"/>
 <g text-anchor="middle" font-size="33" font-style="italic">
 <text x="73" y="602">${t.abbr}</text>
 <text x="406" y="601" font-size="29">#${String(no).padStart(3, "0")}</text>
 <text x="262" y="600" font-size="28">NBA 26/27</text></g>
 <g transform="translate(188 590) rotate(23)"><circle r="18" fill="#ff852d"/><path d="M-18 0H18M0 -18V18M-12 -14Q-1 0 -12 14M12 -14Q1 0 12 14" stroke="#201024" stroke-width="2.2" fill="none"/></g>
 </g>
 <use xlink:href="#frame" fill="none" stroke="url(#edge)" stroke-width="3.5"/>
 ${layers(8, (i) => `<path d="M${14 + 452 * (i % 2)} ${294 + 12 * Math.floor(i / 2)}v-7" stroke="white" stroke-width="4"/>`)}
 </svg>`;
  await sharp(Buffer.from(svg))
    .webp({ quality: 82, effort: 4, smartSubsample: true })
    .toFile("public/art/players/nba-2627-" + p.id + ".webp");
}
(async () => {
  let serial = 0,
    queue = [];
  for (const t of teams)
    for (const p of t.roster) {
      const n = ++serial;
      if (!selected.length || selected.includes(String(p.id)))
        queue.push(() => card(t, p, n));
    }
  console.log("Rendering", queue.length, "cards");
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      while (queue.length) await queue.shift()();
    }),
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
