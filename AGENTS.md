# AGENTS.md: Nuvio-Web

Instructions and project knowledge for every agent (Claude, Codex, others) and human working in
this repo. `CLAUDE.md` only points here, so **this is the one file to keep current.** When you
learn something a later agent will need, add it here through a normal small PR. Don't write
agent memory files.

## What this project is

The owner uses **Nuvio** (https://nuvio.tv), a free, open-source app built on Stremio addons,
on Android. This fork makes Nuvio watchable **in a web browser anywhere**, hosted free on
**Cloudflare Pages**, with:

1. **4K (2160p) playback**, as far as the browser's codecs allow.
2. **Automatic updates** that follow official Nuvio releases.
3. **Account sync** through the official backend `https://api.nuvio.tv` (same account,
   library, addons and watch progress as the phone). No self-hosted backend.
4. **AIOStreams** (a Stremio addon aggregator) working.
5. **Embedded MKV subtitles** shown in the player. A firm requirement, and the hard part.

The code is upstream **NuvioMedia/NuvioTVSmart** (https://github.com/NuvioMedia/NuvioTVSmart),
the Samsung Tizen / LG webOS TV app. It is plain JavaScript, HTML and CSS built with esbuild,
and it also runs as a normal browser app. License **GPL-3.0**: keep `LICENSE`, keep our changes
public, and credit upstream in the README.

Decided, don't reopen unless the owner asks:
- Hosting is Cloudflare Pages (free plan). **Not** a Hugging Face Space: torrent or remux
  streaming there breaks HF's content policy and would put the owner's important HF account at
  risk. Torrents need a streaming server; use debrid through AIOStreams instead.
- Sync uses the official Nuvio backend.
- Nuvio's own scraper "plugins" stay off in the browser (upstream disables them there; Stremio
  addons are unaffected).
- Pages project name: **`nuvio-player`** (https://nuvio-player.pages.dev). `nuvio-web` was
  already taken by someone else.
- **Password wall** (owner's choice, 2026-12-06, instead of Cloudflare Access): the site asks
  for one password, checked **server-side** by a Pages Function middleware (a check only in the
  page's JavaScript could be bypassed). On success it sets a long-lived HttpOnly cookie so each
  device asks only once. The password is a GitHub secret `SITE_PASSWORD`, which the deploy
  workflow copies into the Pages project as a secret. Changing it signs out every device.
- **Embedded subtitles: option B′** (owner's choice, 2026-12-06): port the extractor into the
  browser. The owner's debrid service is **TorBox** (through AIOStreams), so TorBox download
  links must allow CORS + Range requests; test that first.

## Branches and repo layout

- Repo: `Kaushik-Paul/Nuvio-Web` (public fork). Remotes: `origin` = the fork, `upstream` =
  `NuvioMedia/NuvioTVSmart`.
- **`deploy`**: the **default branch** and the one all our PRs merge into. It is an orphan
  branch that holds **only our files**: this file, `CLAUDE.md`, the README, the deploy
  workflow, `patches/`, scripts and config templates. No upstream code.
- **`main`**: a pure mirror of upstream `main`. Never commit to it. Sync it with
  `gh repo sync Kaushik-Paul/Nuvio-Web -b main`.
- We build from upstream **release tags** (no `v` prefix: `1.5.1` … `1.5.5`), not from upstream
  `main`, which runs ahead of releases. Upstream releases every 1–3 days.
- Our changes to upstream code live as small, isolated `git apply` patches in `patches/` so
  they survive upstream updates. To work on upstream code, check out a release tag in a
  worktree inside this repo, for example `git worktree add upstream <tag>`. The `upstream/`
  folder is gitignored. If a patch is useful to everyone, also offer it upstream as a PR
  (follow upstream's `CONTRIBUTING.md` and PR template); once merged, drop our patch.

## Working rules

### Many small PRs, merged automatically

- **Don't make one big PR.** Split every feature or bug fix into several small PRs, each one a
  single reviewable step (for example: config template, then workflow, then smoke check, then
  docs). Each PR should leave `deploy` working.
- Branch off `deploy`, named `feat/…`, `fix/…`, `docs/…`, `chore/…` or `perf/…`. Open the PR
  against `deploy`.
- **Merge your own PRs as soon as checks pass**, without waiting for the owner:
  `gh pr merge <n> --squash --delete-branch`. Then pull `deploy` before starting the next one.
- When you finish, tell the owner which PRs you merged: number and one line each.

### Deploying to Cloudflare Pages: only when a feature or fix is complete

- **Merging a PR never deploys.** A feature or fix usually spans several PRs, and the live site
  must not show half-done work.
- So the Pages project is a **Direct Upload** project (deployed with `wrangler pages deploy`),
  **never** connected to the GitHub repo through Cloudflare's Git integration, which would
  build on every push. A Git-connected project can't be switched to Direct Upload later; if
  one ever exists, turn off its automatic deployments in the Cloudflare dashboard. No workflow
  may deploy on `push` or `pull_request` either.
- **After the last PR of a feature or bug fix is merged, the agent deploys**, without being
  asked, by running the local script **`./deploy.local.sh`** from the repo root. Then it checks
  the live site and tells the owner it is deployed.
- `deploy.local.sh` is **gitignored** (local to this machine, so it never runs from CI or a
  merge). It holds no secrets: it only triggers the deploy workflow on GitHub, where the
  Cloudflare credentials live as repo secrets, and waits for the run to finish. If it is
  missing, recreate it. Planned content (finalize it together with the deploy workflow):

  ```bash
  #!/usr/bin/env bash
  # Local only (gitignored). Deploys the tip of `deploy` to Cloudflare Pages via GitHub Actions.
  set -euo pipefail
  repo=Kaushik-Paul/Nuvio-Web
  git -C "$(dirname "$0")" fetch -q origin deploy
  gh workflow run deploy.yml -R "$repo" --ref deploy -f reason=release
  sleep 10
  run_id=$(gh run list -R "$repo" --workflow deploy.yml --event workflow_dispatch \
    --limit 1 --json databaseId --jq '.[0].databaseId')
  gh run watch "$run_id" -R "$repo" --exit-status
  ```

- **Two deploy triggers, nothing else:**
  1. **Manual release** (`deploy.local.sh` → `workflow_dispatch`): builds the latest upstream
     release tag plus our `patches/` from the tip of `deploy`, deploys it, and moves the git
     tag **`live`** to that `deploy` commit.
  2. **New upstream release** (scheduled check, hourly): if upstream published a release we
     haven't deployed, build it with the patches **from the `live` commit**, not from the tip
     of `deploy`, and deploy. So upstream updates still arrive automatically, but unfinished
     work on `deploy` never ships.
- Pages free plan: 500 deploys a month, 20,000 files, 25 MiB per file. A build is about 124
  files and 22 MB, so this is plenty.

### Secrets and privacy

- Secrets live only in GitHub repo secrets, typed by the owner at a prompt:
  `gh secret set CLOUDFLARE_API_TOKEN -R Kaushik-Paul/Nuvio-Web` (and `CLOUDFLARE_ACCOUNT_ID`,
  `TMDB_API_KEY`, `SITE_PASSWORD`). Never put them in code, commits, logs, PR text, chat or command lines.
- The Cloudflare token needs only **Account · Cloudflare Pages · Edit** (plus **Access: Apps
  and Policies · Edit** if Cloudflare Access is ever added).
- `local.properties` and `nuvio.env.js` must never be committed.
- Don't put the owner's name or email into requests to outside services.

### General

- **Zero spend.** Free tiers only (Cloudflare Pages free, GitHub Actions free for public repos).
  Ask before anything that costs money.
- Plain, readable resource names (for example the Pages project `nuvio-web`), no random
  suffixes.
- The laptop has 15 GB RAM and no GPU. Builds and tests are fine; ask before anything heavy.
- Write docs for a reader new to the project: plain language, short sentences.
- The owner's other projects sit next to this one in `/home/kaushik/Kaushik/Projects/`. Don't
  touch them.

## How the pipeline works

- `scripts/write-properties.mjs <upstream-dir>` writes `<upstream-dir>/local.properties`:
  upstream's example values, plus the backend URL and public key from the discovery endpoint,
  plus `TMDB_API_KEY` from the env var (CI) or the gitignored `local.secrets.properties`
  (local builds; one line `TMDB_API_KEY=...`, created by the owner).
- Local build for testing: `git worktree add upstream <tag>`, run the script, then in
  `upstream/`: `npm ci --ignore-scripts && npm run build`, and serve `upstream/dist`.
- `.github/workflows/deploy.yml` runs wrangler **from our files' folder**, so it picks up
  `functions/` (the password wall), and uploads `upstream/dist`. It re-sets the
  `SITE_PASSWORD` Pages secret on every deploy. To apply a new password without a new
  release: run the workflow with `reason=upstream`.
- `static/` holds our site icons (favicon and friends, made by `scripts/make-icons.sh` from
  upstream's logo). The deploy workflow copies `static/` into `dist/` after the build. Upstream
  links no favicon, so browsers fetch `/favicon.ico` by default. The password wall lets only
  these icon paths through without the cookie (`PUBLIC_PATHS` in `functions/_middleware.js`).
- The deploy workflow commits `DEPLOYED_TAG` to `deploy` as `github-actions[bot]`, so pull
  `deploy` before branching.
- Tool pins: Node 24.23.0, wrangler 4.165.0, `actions/checkout` v7.0.1 and
  `actions/setup-node` v7.1.0 by SHA. Lint workflows with
  `docker run --rm -v "$PWD:/repo" -w /repo rhysd/actionlint:1.7.7`.
- `gh` in this clone sees two remotes; pass `-R Kaushik-Paul/Nuvio-Web` (or rely on
  `gh repo set-default`, already set here) so PRs don't target upstream.

## Testing locally

- `scripts/make-test-media.sh` makes `test-media/` (gitignored): an H.264/AAC MP4 and an MKV
  with SRT and ASS subtitle tracks.
- `node scripts/test-addon.mjs [port]` (default 8792) is a Stremio addon offering those files
  as streams for any movie or episode, with CORS and Range. Add `http://127.0.0.1:8792` to the
  addon list (UI, or the `localStorage` key above).
- Serve a build with any static server, for example `python3 -m http.server <port>` inside
  `upstream/dist`. A rebuild deletes and recreates `dist/`, so restart the server after one.
- For automated clicks, headless Chrome (`/usr/bin/google-chrome`) with `puppeteer-core` in the
  scratchpad works well. Orca's embedded browser can't screenshot a background tab.
- Patches: CI (`checks`) applies every file in `patches/` to the latest upstream release on
  each PR.

## Build facts (verified 2026-12-05 against release 1.5.5)

- Node: `package.json` wants `^22.22.3 || ^24.15.0 || >=26.0`. Use the latest Node 24 LTS in CI.
- Build: `npm ci --ignore-scripts` (skips husky), then `npm run build`. Output is `dist/`.
  `npm run serve` serves it locally (and also starts the bundled Stremio streaming server).
- **Config comes only from a properties file**, not env vars: `scripts/envProperties.mjs` reads
  `local.properties`, or the path in `NUVIO_LOCAL_PROPERTIES`, else falls back to
  `local.example.properties` with a warning. Values are written into `dist/nuvio.env.js`,
  which is **public** JavaScript. Keys use the `NUVIO_` names (`NUVIO_SUPABASE_URL`,
  `NUVIO_SUPABASE_ANON_KEY`, …); the self-host docs' `SUPABASE_URL` names are outdated.
- Anything in the properties file becomes public. Don't add secrets such as
  `TRAKT_CLIENT_SECRET` unless the owner accepts that.
- **Backend config:** on every build, fetch `https://api.nuvio.tv/.well-known/nuvio` and set
  `NUVIO_SUPABASE_URL=<backend_url>`, `NUVIO_SUPABASE_ANON_KEY=<publishable_key>` (a public key;
  row-level security separates accounts), leave `NUVIO_SUPABASE_FALLBACK_URL` empty, and
  optionally `AVATAR_PUBLIC_BASE_URL=<backend_url>/storage/v1/object/public/avatars`. Don't
  hardcode the key, since it can rotate. Fail the build if the fetch fails.
- `TMDB_API_KEY` is **optional** (the app checks for it before every TMDB call). Without it
  the app loses TMDB extras: detail logos, backdrops, cast and episode details, "More like
  this", cast pages, post-play recommendations, some Next Up info, TMDB collections and some
  trailers. Catalogs, library, addons and streams still work. The Android app ships its own
  key, so the owner gets these extras there. As of 2026-12-06 the owner hasn't set the secret;
  adding it later takes effect on the next deploy.
- Sign-in: QR "TV login" via `https://nuvio.tv/tv-login`, and possibly email and password.

## App facts

- Platform detection: `js/platform/index.js` (`Platform.isBrowser()`),
  `js/platform/adapters/browserAdapter.js`. Browser playback uses native `<video>`, hls.js and
  dash.js (`js/runtime/loadStreamingLibs.js`).
- The UI is TV-first, sized in fixed pixels for a 1920×1080 screen seen from across a room.
  `index.html` forces a 1920×1080 viewport only on Tizen. On a laptop everything looks huge;
  **browser zoom (Ctrl + minus, about 67%) fixes it** and Chrome remembers it per site. Tested
  2026-12-06: at 67% the layout uses the extra space (about 7 posters per row instead of 3–4)
  and nothing breaks. JavaScript can't set browser zoom; CSS `zoom` would be riskier with this
  layout (lots of `vw`/`vh`).
- **Mouse input:** upstream enables hover-to-focus and click-to-activate only on webOS (Magic
  Remote), in `js/ui/navigation/focusEngine.js`. In browsers, clicks on stream cards and detail
  buttons did nothing or hit the wrong action. Fixed by `patches/0001-browser-mouse-input.patch`
  (also offered upstream later). Keyboard works too: arrows, Enter, Backspace/Escape.
- Addon requests carry a custom `x-user-agent` header, so a Stremio addon must allow it in its
  CORS preflight. AIOStreams does.
- Guest mode ("Continue without account") goes through a profile picker, an Essential/Advanced
  choice and a layout choice before the home screen. Default addons: Cinemeta and
  OpenSubtitles v3. The installed addon list lives in `localStorage.installedAddonUrls` (a
  profile-scoped envelope: `{"__profileScoped":true,"version":1,"profiles":{"1":[urls]}}`).
- Routing never changes the URL (`history.pushState(state, "")`), so no SPA rewrite rules are
  needed on Pages.
- Video goes straight from the stream URL (debrid, AIOStreams) to the browser. It never passes
  through Cloudflare.

### 4K is limited by browser codecs, not the app

There is no resolution cap in the code. What plays depends on the browser:

| Case | Chrome / Edge | Safari | Firefox |
|---|---|---|---|
| MP4 / HLS, H.264 or AV1/VP9, AAC | Plays, 4K OK | H.264/HEVC OK | Plays |
| HEVC | Only with a hardware decoder | Yes | Mostly no |
| MKV container | Usually plays (not official) | No | Partial |
| AC3 / EAC3 audio | Edge yes, Chrome mostly no | Yes | No |
| DTS / TrueHD audio | No | No | No |
| Dolby Vision (profiles 5/7) | No | Limited | No |

So 4K WEB-DL MP4/HLS works; many 4K remux MKVs (HEVC, DV, DTS, TrueHD) won't. Be honest with
the owner about this. Possible later help: AIOStreams filters, or upstream's DTS transcoder
(`services/webos/src/audioTranscode*.js`).

### Subtitles

- **External subtitles** from addons work without a server: the app fetches the file and
  converts SRT to VTT (`playerScreenMethods-42-create-subtitle-object-url.js`). The subtitle host
  needs CORS.
- **Embedded MKV subtitles are not supported in the upstream browser build.** Three blockers:
  1. Track list: `js/data/repository/localMediaTracksRepository.js` asks `/tracks/<url>` on the
     same origin or `127.0.0.1:2710–2714`, served by the bundled Stremio server
     (`services/webos/runtime/media-http.cjs`). A static Pages site has neither.
  2. Track selection: `PlayerController.setWebOsEmbeddedSubtitleTrack`
     (`js/core/player/playerControllerMethods-16-set-web-os-embedded-subtitle-track.js`)
     returns `false` unless webOS.
  3. Cue text: `playerScreenMethods-44-load-web-os-embedded-text-subtitle-window.js` bails
     unless webOS/Tizen. The extractor is plain Node in `services/webos/src/bitmapSubtitles.js`
     (`getEmbeddedTextSubtitleWindow`, `getEmbeddedTextSubtitleTimeline`); it reads the MKV
     with HTTP Range requests.
- Options (**the owner chose B′**; B is the fallback if the stream host blocks CORS):
  - **B′:** port the extractor into the browser (Web Worker with `fetch` +
    `Range`). Needs CORS + Range on the stream host.
  - **B:** a small Node companion on the laptop at `127.0.0.1` (laptop only; check Chrome's
    Local Network Access prompt).
  - **C:** the companion on a server (all devices, but may proxy video bandwidth).
- **How much the extractor downloads** (checked 2026-12-06 in release 1.5.5): it is
  **cue-based**. Once per file it reads the first 2 MB (header and track list) and the Cues
  index (usually a few hundred KB, capped at 8 MB). Then, for each subtitle line in a window,
  it reads a 64 KB probe at that block's `CueRelativePosition` (`loadCuedBlockFrame`). Only cues
  without a relative position fall back to reading the whole cluster (up to 20 MB,
  `loadClusterFrames`). Files whose subtitle track has no cue points at all get no embedded
  subtitles, even on webOS. The 64 KB probe is generous; a browser port can start smaller.
- Browser port notes: the `Content-Range` response header is not readable cross-origin unless
  the host exposes it, so get the file size from `Content-Length` (always readable) or a HEAD
  request. The track list can come from the same header parse (`parseTracks`), replacing the
  `/tracks` server call.

## Status and next steps

Kept current by whoever finishes a step.

- [x] `deploy` branch created as the default branch, with `AGENTS.md` and `CLAUDE.md`.
- [x] README with upstream credit, and a copy of the GPL-3.0 `LICENSE`.
- [x] Upstream workflows: none are registered in the fork (`gh workflow list --all` is empty),
      because `deploy` has no upstream workflow files. Nothing to disable.
- [x] Ask the owner: subtitle option (B′), access control (own password wall, not Cloudflare
      Access), Pages project name (`nuvio-player`).
- [ ] Build the latest release locally with a generated `local.properties`, serve `dist/`,
      and test in a real browser: sign-in, sync (AIOStreams, library), 1080p and 4K streams
      (MP4 vs MKV), external subtitles, CORS errors. Record results here.
- [x] Deploy pipeline: `scripts/write-properties.mjs` (build config from the discovery
      endpoint), `scripts/smoke-check.mjs`, `.github/workflows/deploy.yml` (two triggers,
      `live` tag, `DEPLOYED_TAG` file, keepalive commit after 45 quiet days),
      `.github/workflows/checks.yml` (tests on PRs) and `deploy.local.sh`. A local build of
      1.5.5 with the generated config passes the smoke check.
- [x] Password wall: `functions/_middleware.js` with tests (`npm test`).
- [x] Owner set repo secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `SITE_PASSWORD`
      (no `TMDB_API_KEY` yet; it's optional). First deploy on 2026-12-06: upstream 1.5.5, run
      in about 1 minute. https://nuvio-player.pages.dev answers 401 with the password page on
      every path without the cookie.
- [x] Owner signed in on the live site (2026-12-06); library and AIOStreams load.
- [x] Mouse clicks fixed by patch 0001.
- [ ] Owner tests playback: a 1080p and a 4K stream, external subtitles. Record results here.
- Note 2026-12-06: AIOStreams' AnimeTosho source fails everywhere ("Could not get
  capabilities: fetch failed") because `feed.animetosho.org` no longer resolves (NXDOMAIN on
  Cloudflare and Google DNS); AIOStreams marks AnimeTosho "ARCHIVED". Not our bug.
- [ ] Embedded subtitle work (see Subtitles), as a patch in `patches/`, then offer it upstream.
- [ ] Later, optional: phone-friendly viewport patch, DTS/TrueHD help.

## References

- Upstream app: https://github.com/NuvioMedia/NuvioTVSmart (releases ship TV packages only,
  no web build, so we build it ourselves).
- Backend and client config docs: https://github.com/NuvioMedia/self-host
- Discovery endpoint: https://api.nuvio.tv/.well-known/nuvio
- Community web clients: https://nuviohub.pages.dev/core-apps#web-clients (Lucaboox's
  "Nuvio Web" may show how others handled CORS and subtitles; check its license before
  reusing code).
