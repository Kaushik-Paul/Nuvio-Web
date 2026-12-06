#!/usr/bin/env node
// Writes the upstream build config (local.properties) for a browser build that signs in to the
// official Nuvio backend.
//
// Usage: node scripts/write-properties.mjs <upstream-checkout-dir>
//
// - Starts from upstream's local.example.properties, so new keys get upstream's defaults.
// - Fetches https://api.nuvio.tv/.well-known/nuvio on every run (the public key can rotate)
//   and fails if the fetch fails or fields are missing.
// - TMDB_API_KEY (optional) comes from the TMDB_API_KEY environment variable (CI), or else from the
//   gitignored file local.secrets.properties in this repo's root (local builds).
//
// Everything written here ends up in public JavaScript (dist/nuvio.env.js). Never add real
// secrets such as TRAKT_CLIENT_SECRET.
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DISCOVERY_URL = "https://api.nuvio.tv/.well-known/nuvio";
const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");

function fail(message) {
  console.error(`write-properties: ${message}`);
  process.exit(1);
}

function parseProperties(text) {
  const values = {};
  for (const line of text.split(/\r?\n/)) {
    const match = line.match(/^\s*([A-Za-z0-9_.-]+)\s*=(.*)$/);
    if (match) values[match[1]] = match[2].trim();
  }
  return values;
}

const upstreamDir = process.argv[2];
if (!upstreamDir) fail("usage: node scripts/write-properties.mjs <upstream-checkout-dir>");
const examplePath = join(upstreamDir, "local.example.properties");
if (!existsSync(examplePath)) fail(`missing ${examplePath}`);
const template = readFileSync(examplePath, "utf8");

const response = await fetch(DISCOVERY_URL, { headers: { Accept: "application/json" } });
if (!response.ok) fail(`discovery request failed: HTTP ${response.status}`);
const discovery = await response.json();
const backendUrl = String(discovery.backend_url || "").replace(/\/+$/, "");
const publishableKey = String(discovery.publishable_key || "");
if (!/^https:\/\//.test(backendUrl)) fail("discovery has no https backend_url");
if (!publishableKey) fail("discovery has no publishable_key");

let tmdbKey = process.env.TMDB_API_KEY || "";
const secretsPath = join(repoRoot, "local.secrets.properties");
if (!tmdbKey && existsSync(secretsPath)) {
  tmdbKey = parseProperties(readFileSync(secretsPath, "utf8")).TMDB_API_KEY || "";
}
if (!tmdbKey) {
  // Optional: without it the app skips TMDB extras (logos, cast, episode details, "More like
  // this"). Catalogs, library, addons and streams still work.
  console.warn("write-properties: TMDB_API_KEY is not set; building without TMDB extras");
}

const overrides = {
  NUVIO_SUPABASE_URL: backendUrl,
  NUVIO_SUPABASE_ANON_KEY: publishableKey,
  NUVIO_SUPABASE_FALLBACK_URL: "",
  AVATAR_PUBLIC_BASE_URL: `${backendUrl}/storage/v1/object/public/avatars`,
  TMDB_API_KEY: tmdbKey
};

const seen = new Set();
const lines = template.split(/\r?\n/).map((line) => {
  const match = line.match(/^(\s*)([A-Za-z0-9_.-]+)(\s*)=/);
  if (!match || !(match[2] in overrides)) return line;
  seen.add(match[2]);
  return `${match[2]}=${overrides[match[2]]}`;
});
for (const [key, value] of Object.entries(overrides)) {
  if (!seen.has(key)) lines.push(`${key}=${value}`);
}

const outPath = join(upstreamDir, "local.properties");
writeFileSync(outPath, lines.join("\n"), { mode: 0o600 });
console.log(`write-properties: wrote ${outPath} (backend ${backendUrl})`);
