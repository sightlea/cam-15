// Loopback preview only. No Vercel credentials or production profile data.
import { createServer } from "node:http";
import { readFileSync, statSync } from "node:fs";
import { resolve, sep, extname } from "node:path";
import { fixture } from "./fixture.mjs";
import "./build.mjs";
const { dispatch } = await import("../.cam-build/handler.mjs");
const test = fixture();
const guest = process.argv.includes("--guest");
const base = "http://127.0.0.1:4196";
const demo = { ...test, user: guest ? null : { id: "sample-only" } };
const types = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".svg": "image/svg+xml",
  ".webp": "image/webp",
  ".png": "image/png",
  ".woff": "font/woff",
  ".woff2": "font/woff2",
};
const root = resolve("dist");
const policy = JSON.parse(
  readFileSync("vercel.json", "utf8"),
).headers[0].headers.find((h) => h.key === "Content-Security-Policy").value;
createServer(async (req, res) => {
  try {
    if (req.headers.host !== "127.0.0.1:4196") {
      res.writeHead(403);
      res.end();
      return;
    }
    const url = new URL(req.url, base);
    const path = decodeURIComponent(url.pathname);
    if (path.startsWith("/api/")) {
      let reply;
      if (path === "/api/football/refresh")
        reply = Response.json({ leagues: [] });
      else {
        const data = [];
        for await (const part of req) data.push(part);
        const headers = new Headers();
        for (const k of ["origin", "sec-fetch-site", "content-type", "cookie"])
          if (req.headers[k]) headers.set(k, req.headers[k]);
        reply = await dispatch(
          new Request(url, {
            method: req.method,
            headers,
            body: data.length ? Buffer.concat(data) : undefined,
          }),
          demo,
        );
      }
      res.writeHead(reply.status, Object.fromEntries(reply.headers));
      res.end(Buffer.from(await reply.arrayBuffer()));
      return;
    }
    let name = resolve(root, "." + path);
    if (name !== root && !name.startsWith(root + sep)) {
      res.writeHead(404);
      res.end();
      return;
    }
    if (!extname(name)) name = resolve(root, "index.html");
    if (!statSync(name, { throwIfNoEntry: false })?.isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    res.writeHead(200, {
      "content-type": types[extname(name)] || "application/octet-stream",
      "cache-control": "no-store",
      "content-security-policy": policy,
    });
    res.end(readFileSync(name));
  } catch (e) {
    console.error(e.name);
    res.writeHead(500);
    res.end();
  }
}).listen(4196, "127.0.0.1", () =>
  console.log(
    "Cảm. · Bản thử cục bộ · " +
      base +
      (guest ? "/dang-nhap" : "/") +
      " · Không nhập thông tin thật.",
  ),
);
