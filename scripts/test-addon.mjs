#!/usr/bin/env node
// A tiny local Stremio addon for testing playback in the browser build without a real account
// or debrid service. Every movie or episode gets one stream per file in test-media/
// (create them with scripts/make-test-media.sh). Files are served with CORS and HTTP Range,
// like a debrid host that allows browser reads.
//
// Usage: node scripts/test-addon.mjs [port]   (default 8792)
// Then in the app: Settings -> Addons -> install http://127.0.0.1:<port>/manifest.json
import { createReadStream, existsSync, readdirSync, statSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const port = Number(process.argv[2] || 8792);
const mediaDir = resolve(dirname(fileURLToPath(import.meta.url)), "..", "test-media");
const base = `http://127.0.0.1:${port}`;
const types = { ".mp4": "video/mp4", ".mkv": "video/x-matroska", ".webm": "video/webm" };

const manifest = {
  id: "local.nuvio-web.test",
  version: "1.0.0",
  name: "Local Test Media",
  description: "Serves files from test-media/ for local testing.",
  resources: ["stream"],
  types: ["movie", "series"],
  idPrefixes: ["tt", "kitsu"],
  catalogs: []
};

function mediaFiles() {
  if (!existsSync(mediaDir)) return [];
  return readdirSync(mediaDir).filter((name) => types[extname(name)]);
}

function send(res, status, body, headers = {}) {
  res.writeHead(status, { "Access-Control-Allow-Origin": "*", ...headers });
  res.end(body);
}

function json(res, value) {
  send(res, 200, JSON.stringify(value), { "Content-Type": "application/json" });
}

function serveMedia(req, res, name) {
  const path = join(mediaDir, name);
  if (!mediaFiles().includes(name)) return send(res, 404, "not found");
  const size = statSync(path).size;
  const headers = {
    "Content-Type": types[extname(name)],
    "Accept-Ranges": "bytes",
    "Access-Control-Expose-Headers": "Content-Length, Content-Range, Accept-Ranges"
  };
  const match = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || "");
  if (!match) {
    res.writeHead(200, { "Access-Control-Allow-Origin": "*", ...headers, "Content-Length": size });
    if (req.method === "HEAD") return res.end();
    return createReadStream(path).pipe(res);
  }
  let start = match[1] === "" ? size - Number(match[2]) : Number(match[1]);
  let end = match[1] === "" || match[2] === "" ? size - 1 : Math.min(Number(match[2]), size - 1);
  if (start > end || start >= size) {
    return send(res, 416, "", { ...headers, "Content-Range": `bytes */${size}` });
  }
  start = Math.max(0, start);
  res.writeHead(206, {
    "Access-Control-Allow-Origin": "*",
    ...headers,
    "Content-Length": end - start + 1,
    "Content-Range": `bytes ${start}-${end}/${size}`
  });
  if (req.method === "HEAD") return res.end();
  createReadStream(path, { start, end }).pipe(res);
}

createServer((req, res) => {
  const url = new URL(req.url, base);
  if (req.method === "OPTIONS") {
    return send(res, 204, "", {
      "Access-Control-Allow-Methods": "GET, HEAD, OPTIONS",
      // The app sends custom headers (for example x-user-agent); allow whatever it asks for.
      "Access-Control-Allow-Headers": req.headers["access-control-request-headers"] || "*",
      "Access-Control-Max-Age": "600"
    });
  }
  if (url.pathname === "/manifest.json") return json(res, manifest);
  if (url.pathname.startsWith("/stream/")) {
    return json(res, {
      streams: mediaFiles().map((name) => ({
        name: "Local Test",
        title: name,
        url: `${base}/media/${encodeURIComponent(name)}`,
        behaviorHints: { filename: name }
      }))
    });
  }
  if (url.pathname.startsWith("/media/")) {
    return serveMedia(req, res, decodeURIComponent(url.pathname.slice("/media/".length)));
  }
  send(res, 404, "not found");
}).listen(port, "127.0.0.1", () => {
  console.log(`Test addon: ${base}/manifest.json (${mediaFiles().length} files in ${mediaDir})`);
});
