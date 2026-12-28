# ICOMO website mirror

Byte-exact, self-updating mirror of **https://icomo-ten.vercel.app/** (SVG / PNG icon library ICOMO), stored in this repository under [`mirror/`](mirror/). A scheduled crawler compares every upstream byte against a SHA-256 manifest and commits additions, changes and removals automatically.

## Snapshot

Last verified crawl: 2026-12-28 · **21 files · 1,158,890 bytes** · icon dataset **1,032 icons in 20 groups** · 0 errors · 0 missing references.

| Part of the site | Mirrored as |
| --- | --- |
| Home page (`/`) | [`mirror/index.html`](mirror/index.html) |
| Terms page (`/terms.html`) | [`mirror/terms.html`](mirror/terms.html) |
| Stylesheet | [`mirror/assets/css/style.css`](mirror/assets/css/style.css) |
| Application scripts (9) | [`mirror/assets/js/`](mirror/assets/js/) — includes the full 1,032-icon dataset in `icons.js` and the dynamically loaded `vendor/paper-core.min.js` (v0.12.18) |
| Web fonts (3) | [`mirror/assets/fonts/`](mirror/assets/fonts/) — Montserrat, Zen Maru Gothic 400, Zen Maru Gothic 500 |
| Images / favicon | [`mirror/assets/img/ogp.png`](mirror/assets/img/ogp.png), the `?v=2` variant, [`mirror/favicon.svg`](mirror/favicon.svg) |
| Crawler directives | [`mirror/robots.txt`](mirror/robots.txt), [`mirror/sitemap.xml`](mirror/sitemap.xml) |

Every file is stored unmodified. `mirror/` can be opened with any static file server and behaves like the upstream site. The client-side SVG / PNG / ZIP exports are generated in the browser from the mirrored `icons.js` dataset, `engine.js` and `paper-core.min.js`; the complete dataset that feeds them is part of the mirror.

## The bot

[`.github/workflows/crawl.yml`](.github/workflows/crawl.yml) runs on:

- **schedule:** hourly at `:17` UTC (`17 * * * *`)
- **push:** when crawler code, config or the workflow changes
- **manual:** Actions → *crawl* → *Run workflow*, or `gh workflow run crawl.yml -R itom123/icmt`

Each run does exactly this:

1. **Fetch seeds** — `/`, `/robots.txt`, `/sitemap.xml`, plus any URL listed in the sitemap and any `<loc>` added to it later.
2. **Discover references recursively** — every same-origin reference in HTML (`href`, `src`, `srcset`, `poster`, `data-*`, `meta og:image`, inline styles, inline scripts), CSS (`url()`, `@import`), JavaScript string literals (this is how `assets/js/vendor/paper-core.min.js` is found), SVG, and sitemap XML. External links are recorded in the manifest but not downloaded.
3. **Download** every discovered URL at 5 requests/second, 4 concurrent, with 3 retries and a 30 s timeout, honouring `robots.txt`.
4. **Hash and compare** each response (SHA-256) against [`crawler/state/manifest.json`](crawler/state/manifest.json). Only content differences count as changes — a run with no upstream changes produces no commit.
5. **Write** new/changed bytes to `mirror/`; repair any mirror file that was locally modified or missing even when upstream is unchanged.
6. **Record** the result in [`crawler/state/last-change.json`](crawler/state/last-change.json), append to [`crawler/state/history.jsonl`](crawler/state/history.jsonl), and write a dated Markdown report to [`crawler/reports/`](crawler/reports/).
7. **Verify** with `node crawler/verify.mjs` — re-hashes every mirrored file, rejects unlisted files, validates all 1,032 icon records (unique IDs, names, non-empty shape lists) and the 20 groups.
8. **Commit and push** — only if `mirror/` or crawl state reports changed. Commit author is `icmt-crawler[bot]`.

### Safety rules

| Situation | Behaviour |
| --- | --- |
| Network error or HTTP 5xx after retries | Run exits non-zero, no manifest update, no commit. Previous mirror stays intact; next run retries. |
| URL returns 404/410 | File is kept on the first miss and removed only after **2 consecutive** misses (`confirmRemovals: 2`), so a transient deploy glitch cannot delete content. |
| Page disappears from sitemap and all links | Same two-strike removal rule. Removals are skipped entirely when any fetch error occurred, preventing a broken hub from looking like mass deletion. |
| Crawl would exceed 5,000 files or 200 MB | Run aborts before committing; raise `maxFiles` / `maxTotalBytes` in [`crawler/config.json`](crawler/config.json). |
| Upstream unchanged | Manifest is byte-identical, working tree stays clean, nothing is committed. |

## Local use

Requires Node.js 22 or newer. There are no dependencies to install.

```bash
npm run crawl     # crawl upstream, update mirror/, compare, write reports
npm run verify    # prove mirror/ and the manifest agree byte-for-byte
npm run serve     # browse the mirror at http://127.0.0.1:4173
```

Manual refresh + publish:

```bash
npm run crawl && npm run verify
git add -A mirror crawler/state crawler/reports
git diff --cached --quiet || git commit -m "mirror: manual sync"
git push
```

The scheduled workflow is the primary worker; a local run uses the same script and the same manifest.

## Repository layout

```text
mirror/                       byte-exact copy of the website
crawler/
  config.json                 origin, seeds, limits, rate, user-agent
  crawl.mjs                   crawler + comparator + reporter
  verify.mjs                  manifest/mirror integrity and dataset checks
  serve.mjs                   zero-dependency static server for mirror/
  state/manifest.json         URL → path, SHA-256, bytes, content type, ETag, Last-Modified, firstSeen/lastChanged
  state/last-change.json      most recent change set (added / changed / removed)
  state/history.jsonl         append-only log of every change set
  state/last-run.json         per-run telemetry (gitignored; uploaded as a workflow artifact)
  reports/YYYY-...Z.md        human-readable report for every change set
.github/workflows/crawl.yml   hourly worker + verify + auto-commit
```

## Configuration

Edit [`crawler/config.json`](crawler/config.json):

| Key | Meaning |
| --- | --- |
| `origin` | Site origin; only this origin is mirrored. |
| `seeds` | Initial paths crawled every run. Sitemap URLs are added automatically. |
| `requestsPerSecond`, `concurrency`, `retries`, `timeoutMs` | Request pacing and resilience. |
| `confirmRemovals` | Consecutive misses required before deleting a previously mirrored file (default 2). |
| `maxFiles`, `maxTotalBytes` | Hard ceiling that aborts the run instead of committing a runaway crawl. |
| `userAgent` | Sent on every request and matched against `robots.txt` groups. |

## How path mapping works

Each URL maps to a path under `mirror/` derived from its pathname (`/` → `index.html`, `/terms.html` → `terms.html`, directories get `index.html`). The mapping is persisted in the manifest so filenames never shuffle between runs. If two distinct URLs share a pathname but differ by query string, both are kept: the first keeps the plain path, the second gets a `__q_<8 hex>` suffix. For example, `ogp.png?v=2` and the canonical `ogp.png` are both mirrored as separate 40,546-byte files.
