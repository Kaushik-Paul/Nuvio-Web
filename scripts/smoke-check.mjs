#!/usr/bin/env node
// Checks a built dist/ folder before it is deployed to Cloudflare Pages.
//
// Usage: node scripts/smoke-check.mjs <dist-dir>
//
// Fails if index.html or nuvio.env.js is missing, if the env file doesn't point at the
// official backend, or if any file is over the Pages limit (25 MiB) or the
// build has more files than Pages allows (20,000).
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";

const MAX_FILE_BYTES = 25 * 1024 * 1024;
const MAX_FILES = 20000;
const BACKEND_URL = "https://api.nuvio.tv";

const distDir = process.argv[2];
if (!distDir) {
  console.error("usage: node scripts/smoke-check.mjs <dist-dir>");
  process.exit(1);
}

const problems = [];
for (const name of ["index.html", "nuvio.env.js", "app.bundle.js", "favicon.ico"]) {
  if (!existsSync(join(distDir, name))) problems.push(`missing ${name}`);
}

const envPath = join(distDir, "nuvio.env.js");
if (existsSync(envPath)) {
  const env = readFileSync(envPath, "utf8");
  if (!env.includes(BACKEND_URL)) problems.push(`nuvio.env.js does not contain ${BACKEND_URL}`);
  if (!/TMDB_API_KEY["']?\s*:\s*["'][^"']+["']/.test(env)) {
    console.warn("smoke-check: no TMDB_API_KEY (optional; TMDB extras will be missing)");
  }
}

let fileCount = 0;
let totalBytes = 0;
function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) {
      walk(path);
      continue;
    }
    const size = statSync(path).size;
    fileCount += 1;
    totalBytes += size;
    if (size > MAX_FILE_BYTES) problems.push(`${relative(distDir, path)} is over 25 MiB`);
  }
}
if (existsSync(distDir)) walk(distDir);
if (fileCount > MAX_FILES) problems.push(`${fileCount} files is over the Pages limit`);

if (problems.length) {
  console.error("smoke-check failed:\n- " + problems.join("\n- "));
  process.exit(1);
}
console.log(`smoke-check passed: ${fileCount} files, ${(totalBytes / 1048576).toFixed(1)} MB`);
