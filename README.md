# Nuvio-Web

A self-hosted copy of [Nuvio](https://nuvio.tv) that runs in a web browser, built automatically
from each official release and hosted free on Cloudflare Pages.

It signs in to the **official Nuvio account**, so your library, addons (such as AIOStreams) and
watch progress are the same as on your phone.

## Credit and license

All app code comes from **[NuvioMedia/NuvioTVSmart](https://github.com/NuvioMedia/NuvioTVSmart)**,
the Nuvio app for Samsung and LG TVs, which also runs in a browser. Thanks to the Nuvio team.

This fork adds only a build and deploy pipeline, a few small patches (in `patches/`) and docs.
Like upstream, it is licensed under the **GNU GPL v3.0**: see [LICENSE](LICENSE), a copy of
[upstream's](https://github.com/NuvioMedia/NuvioTVSmart/blob/main/LICENSE).

## How this repo is laid out

- **`deploy`** (default branch): only our files. No upstream code.
- **`main`**: an untouched mirror of upstream `main`.
- The deploy workflow checks out the latest upstream **release tag**, applies `patches/`,
  builds it and uploads the result to Cloudflare Pages.

## What works in a browser

- 4K plays when your browser can decode the file. MP4/HLS with H.264, VP9 or AV1 and AAC audio
  works well. Many 4K remux MKVs (HEVC, Dolby Vision, DTS or TrueHD audio) don't play in any
  browser. For those, use the native Nuvio apps.
- Subtitles from addons work. Subtitles embedded in MKV files are being added through a patch.

## For contributors and agents

Read [AGENTS.md](AGENTS.md) first. It has the working rules and everything learned so far.
