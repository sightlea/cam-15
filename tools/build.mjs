import { build } from "esbuild";
import {
  readdirSync,
  mkdirSync,
  rmSync,
  readFileSync,
  cpSync,
  writeFileSync,
} from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
process.chdir(fileURLToPath(new URL("..", import.meta.url)));
for (const p of ["dist", ".cam-build"]) {
  rmSync(p, { recursive: true, force: true });
  mkdirSync(p);
}
// Bootstrap only the current collection app. No historical user data is bundled.
const schema = [
  "CREATE TABLE daily_claims(player TEXT NOT NULL,day TEXT NOT NULL,ordinal INTEGER NOT NULL,base INTEGER NOT NULL,bonus INTEGER NOT NULL,PRIMARY KEY(player,day));",
  ...readdirSync("nguon-goc/drizzle")
    .filter((f) => f.endsWith(".sql") && parseInt(f, 10) >= 6)
    .sort()
    .map((f) => readFileSync("nguon-goc/drizzle/" + f, "utf8")),
  "CREATE TABLE web_accounts(id TEXT PRIMARY KEY,login TEXT NOT NULL UNIQUE,salt TEXT NOT NULL,secret BLOB NOT NULL,recovery TEXT NOT NULL);",
  "CREATE TABLE web_sessions(digest TEXT PRIMARY KEY,member TEXT NOT NULL REFERENCES web_accounts(id) ON DELETE CASCADE,expires INTEGER NOT NULL);",
  "CREATE INDEX web_sessions_expires ON web_sessions(expires);",
  "PRAGMA user_version=15;",
].join("\n");
writeFileSync(
  ".cam-build/schema.mjs",
  "export const schema=" + JSON.stringify(schema) + ";",
);
cpSync("nguon-goc/public", "dist", { recursive: true });
const adapt = {
  name: "vercel-login",
  setup(b) {
    b.onLoad(
      { filter: /[\\/]app[\\/](sports-app|ui[\\/](member|context))\.tsx$/ },
      (args) => {
        const source = readFileSync(args.path, "utf8");
        const contents = source
          .replaceAll("/signin-with-chatgpt?", "/dang-nhap?")
          .replaceAll("/signout-with-chatgpt?return_to=/", "/dang-xuat")
          .replaceAll("Đăng nhập với ChatGPT", "Đăng nhập Cảm.")
          .replaceAll("Sử dụng tài khoản ChatGPT", "Sử dụng tài khoản Cảm.");
        return { contents, loader: "tsx" };
      },
    );
  },
};
const out = await build({
  entryPoints: ["client/main.tsx"],
  outdir: "dist/assets",
  target: "es2022",
  bundle: true,
  format: "esm",
  minify: true,
  splitting: true,
  metafile: true,
  plugins: [adapt],
  jsx: "automatic",
  platform: "browser",
  entryNames: "[name]-[hash]",
  chunkNames: "[name]-[hash]",
  assetNames: "[name]-[hash]",
  external: ["/fonts/*", "/fan/*", "/art/*", "/crests/*", "/bao.png"],
  define: { "process.env.NODE_ENV": '"production"' },
  legalComments: "eof",
});
const files = Object.entries(out.metafile.outputs);
for (const [name, meta] of files) {
  const bad = Object.keys(meta.inputs).filter(
    (s) =>
      s.includes("server/seed.json") ||
      s.startsWith("server/") ||
      s.includes("quiz-keys") ||
      s.includes("app/api/") ||
      s.includes("lib/account.ts"),
  );
  if (bad.length)
    throw Error("Server code must not be in public files: " + bad.join(", "));
}
const [js, entry] = files.find(
  ([, meta]) => meta.entryPoint === "client/main.tsx",
);
const web = (p) => "/" + p.replace(/^dist\//, "");
writeFileSync(
  "dist/index.html",
  `<!doctype html>
<html lang="vi"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="theme-color" content="#101827"><link rel="icon" href="/favicon.svg">
<title>Cảm. | Album thẻ thể thao</title>
<meta name="description" content="Sưu tầm thẻ cầu thủ, khám phá câu chuyện của từng CLB và xây dựng đội hình yêu thích.">
<meta property="og:title" content="Cảm. | Album thẻ thể thao"><meta property="og:image" content="/fan/room.webp">
<link rel="stylesheet" href="${web(entry.cssBundle)}"><script type="module" src="${web(js)}"></script>
</head><body><div id="root"><main style="min-height:100svh;display:grid;place-items:center;background:#101827;color:white">
<div role="status">Đang mở Cảm<span style="color:#ff643f">.</span></div><noscript>Bật JavaScript để mở album.</noscript>
</main></div></body></html>`,
);
const pages = JSON.parse(readFileSync("vercel.json", "utf8")).rewrites;
await build({
  entryPoints: ["server/handler.mjs"],
  outfile: ".cam-build/handler.mjs",
  target: "node24",
  bundle: true,
  format: "esm",
  platform: "node",
  external: ["@vercel/blob"],
  alias: { "cloudflare:workers": resolve("server/bindings.mjs") },
});
mkdirSync("runtime", { recursive: true });
cpSync(".cam-build/handler.mjs", "runtime/handler.mjs");
console.log(
  "Cảm. 1.5 · " +
    (pages.length + 1) +
    " pages · " +
    files.length +
    " client outputs · API + daily refresh",
);
