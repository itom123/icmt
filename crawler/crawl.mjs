#!/usr/bin/env node
// Complete static-site mirror with change detection.
// - Starts from config seeds, /robots.txt and /sitemap.xml
// - Recursively follows same-origin links in HTML, CSS, JS strings, meta tags and source sets
// - Stores every response byte-for-byte under mirror/
// - Compares SHA-256 against crawler/state/manifest.json and records added/changed/removed files
// - Exits non-zero on transport/5xx errors without touching the manifest, so CI never commits a partial crawl

import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
const configArg = args.find((a) => a.startsWith('--config='));
const configPath = configArg
  ? path.resolve(ROOT, configArg.slice('--config='.length))
  : path.join(ROOT, 'crawler', 'config.json');
const config = JSON.parse(await fs.readFile(configPath, 'utf8'));

const ORIGIN = new URL(config.origin).origin;
const MIRROR_DIR = path.resolve(ROOT, config.mirrorDir);
const STATE_DIR = path.resolve(ROOT, config.stateDir);
const REPORTS_DIR = path.resolve(ROOT, config.reportsDir);
const MANIFEST_FILE = path.join(STATE_DIR, 'manifest.json');
const LAST_RUN_FILE = path.join(STATE_DIR, 'last-run.json');
const LAST_CHANGE_FILE = path.join(STATE_DIR, 'last-change.json');
const HISTORY_FILE = path.join(STATE_DIR, 'history.jsonl');
const CONFIRM_REMOVALS = Math.max(1, config.confirmRemovals ?? 2);
const CONCURRENCY = Math.max(1, config.concurrency ?? 4);
const INTERVAL_MS = 1000 / Math.max(0.1, config.requestsPerSecond ?? 5);
const RETRIES = Math.max(0, config.retries ?? 3);
const TIMEOUT_MS = config.timeoutMs ?? 30000;
const MAX_FILES = config.maxFiles ?? 5000;
const MAX_TOTAL_BYTES = config.maxTotalBytes ?? 200 * 1024 * 1024;

const startedAt = new Date().toISOString();
const startedMs = Date.now();

// ---------------------------------------------------------------- utilities

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
const sha1 = (s) => createHash('sha1').update(s).digest('hex');

function log(...parts) {
  console.log(...parts);
}

async function atomicWrite(file, data) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp-${process.pid}-${Date.now()}`;
  await fs.writeFile(tmp, data);
  await fs.rename(tmp, file);
}

async function readJsonIfExists(file, fallback) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (err.code === 'ENOENT') return fallback;
    throw err;
  }
}

function sortedObject(obj) {
  const out = {};
  for (const k of Object.keys(obj).sort()) out[k] = obj[k];
  return out;
}

function safeJoin(base, rel) {
  const resolved = path.resolve(base, ...rel.split('/'));
  if (resolved !== base && !resolved.startsWith(base + path.sep)) {
    throw new Error(`refusing path escape: ${rel}`);
  }
  return resolved;
}

function parseRetryAfter(value) {
  if (!value) return null;
  const secs = Number(value);
  if (Number.isFinite(secs) && secs >= 0) return Math.min(secs * 1000, 30000);
  const at = Date.parse(value);
  if (Number.isFinite(at)) return Math.min(Math.max(0, at - Date.now()), 30000);
  return null;
}

// ---------------------------------------------------------------- URL handling

function resolveRef(raw, baseUrl) {
  if (raw == null) return null;
  let s = String(raw).trim();
  if (!s || s.startsWith('#')) return null;
  if (/^(?:data|blob|javascript|mailto|tel|sms|about|file):/i.test(s)) return null;
  if (s.startsWith('//')) s = 'https:' + s;
  let u;
  try {
    u = new URL(s, baseUrl);
  } catch {
    return null;
  }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
  u.hash = '';
  return { url: u.href, sameOrigin: u.origin === ORIGIN };
}

function sanitizeRelPath(pathname) {
  let p;
  try {
    p = decodeURIComponent(pathname);
  } catch {
    p = pathname;
  }
  if (!p.startsWith('/')) p = '/' + p;
  if (p.endsWith('/')) p += 'index.html';
  const segments = p
    .split('/')
    .filter(Boolean)
    .map((seg) => {
      let x = seg.replace(/[\x00-\x1f<>:"|?*\\]/g, '_').replace(/[. ]+$/g, (m) => '_'.repeat(m.length));
      if (x === '.' || x === '..') x = '_' + x.replace(/\./g, '_');
      if (/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(x)) x = '_' + x;
      return x || '_';
    });
  return segments.join('/') || 'index.html';
}

// ---------------------------------------------------------------- robots.txt

function robotsPatternToRegExp(pattern) {
  let out = '^';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '*') out += '.*';
    else if (c === '$' && i === pattern.length - 1) out += '$';
    else out += c.replace(/[.+?^${}()|[\]\\]/g, '\\$&');
  }
  return new RegExp(out);
}

function parseRobots(text, userAgent) {
  const groups = [];
  let current = null;
  let lastWasAgent = false;
  const sitemaps = [];
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, '').trim();
    if (!line) continue;
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === 'sitemap') {
      if (value) sitemaps.push(value);
      lastWasAgent = false;
    } else if (key === 'user-agent') {
      if (!current || !lastWasAgent) {
        current = { agents: [], rules: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
    } else if (key === 'allow' || key === 'disallow') {
      if (current) current.rules.push({ allow: key === 'allow', path: value });
      lastWasAgent = false;
    } else {
      lastWasAgent = false;
    }
  }
  const token = userAgent.split('/')[0].toLowerCase();
  let chosen = groups.filter((g) => g.agents.some((a) => a !== '*' && token.includes(a)));
  if (!chosen.length) chosen = groups.filter((g) => g.agents.includes('*'));
  const rules = chosen
    .flatMap((g) => g.rules)
    .filter((r) => r.path)
    .map((r) => ({ ...r, re: robotsPatternToRegExp(r.path) }));

  function allowed(pathname) {
    if (!rules.length) return true;
    let best = null;
    for (const r of rules) {
      if (!r.re.test(pathname)) continue;
      if (!best || r.path.length > best.path.length || (r.path.length === best.path.length && r.allow)) best = r;
    }
    return best ? best.allow : true;
  }
  return { allowed, rules, sitemaps };
}

// ---------------------------------------------------------------- extraction

const ASSET_EXT_RE =
  /\.(?:svg|png|jpe?g|gif|webp|avif|ico|bmp|woff2?|ttf|otf|eot|css|m?js|json|xml|html?|txt|md|zip|pdf|mp4|webm|mp3|wav|ogg)(?:[?#].*)?$/i;

function extractCssUrls(css) {
  const out = [];
  for (const m of css.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^)"'\s]+))\s*\)/g)) {
    const v = m[1] ?? m[2] ?? m[3];
    if (v) out.push(v);
  }
  for (const m of css.matchAll(/@import\s+(?:url\(\s*)?["']([^"']+)["']/g)) {
    if (m[1]) out.push(m[1]);
  }
  return out;
}

function extractJsRefs(text) {
  const out = [];
  const re = /(['"`])([^'"`\r\n]{1,400}?)\1/g;
  let m;
  while ((m = re.exec(text))) {
    const s = m[2];
    if (!s || s.includes('${') || /\s/.test(s)) continue;
    if (!ASSET_EXT_RE.test(s)) continue;
    if (/^(?:data|blob|javascript|mailto|tel):/i.test(s)) continue;
    out.push(s);
  }
  return out;
}

function extractHtmlRefs(text) {
  const refs = [];
  const tagRe = /<([a-zA-Z][\w:-]*)((?:[^>"']|"[^"]*"|'[^']*')*)>/g;
  let m;
  while ((m = tagRe.exec(text))) {
    const tag = m[1].toLowerCase();
    const attrsText = m[2];
    const attrs = {};
    const attrRe = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/g;
    let a;
    while ((a = attrRe.exec(attrsText))) {
      attrs[a[1].toLowerCase()] = a[2] ?? a[3] ?? a[4] ?? '';
    }
    for (const key of ['href', 'src', 'poster', 'data-src', 'data-href', 'data-bg', 'data-original', 'background']) {
      const v = attrs[key];
      if (!v) continue;
      refs.push({ raw: v, kind: key === 'href' ? 'href' : 'src' });
    }
    for (const key of ['srcset', 'imagesrcset']) {
      if (!attrs[key]) continue;
      for (const part of attrs[key].split(',')) {
        const u = part.trim().split(/\s+/)[0];
        if (u) refs.push({ raw: u, kind: 'src' });
      }
    }
    if (tag === 'meta') {
      const k = (attrs.property || attrs.name || attrs.itemprop || '').toLowerCase();
      if (
        ['og:image', 'og:image:url', 'og:image:secure_url', 'twitter:image', 'twitter:image:src', 'image'].includes(k) &&
        attrs.content
      ) {
        refs.push({ raw: attrs.content, kind: 'meta' });
      }
    }
    if (attrs.style) {
      for (const u of extractCssUrls(attrs.style)) refs.push({ raw: u, kind: 'css-url' });
    }
  }
  for (const sm of text.matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)) {
    for (const u of extractCssUrls(sm[1])) refs.push({ raw: u, kind: 'css-url' });
  }
  for (const sm of text.matchAll(/<script\b(?![^>]*\bsrc\s*=)[^>]*>([\s\S]*?)<\/script>/gi)) {
    for (const u of extractJsRefs(sm[1])) refs.push({ raw: u, kind: 'js-string' });
  }
  return refs;
}

function decodeXmlEntities(s) {
  return s
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'");
}

function extractRefs(rel, contentType, buf, finalUrl) {
  const ct = (contentType || '').toLowerCase();
  const ext = path.extname(rel).toLowerCase();
  const isHtml = ct.includes('text/html') || ext === '.html' || ext === '.htm';
  const isCss = ct.includes('text/css') || ext === '.css';
  const isJs = /(?:java|ecma)script/.test(ct) || ext === '.js' || ext === '.mjs';
  const isXml = ct.includes('xml') || ext === '.xml';
  const refs = [];
  if (isHtml) {
    refs.push(...extractHtmlRefs(buf.toString('utf8')));
  } else if (isCss) {
    for (const u of extractCssUrls(buf.toString('utf8'))) refs.push({ raw: u, kind: 'css-url' });
  } else if (isJs) {
    // Skip minified vendor bundles: their string literals are library internals, not site references.
    if (!/\.min\.m?js$/i.test(rel) && buf.length < 200 * 1024) {
      for (const u of extractJsRefs(buf.toString('utf8'))) refs.push({ raw: u, kind: 'js-string' });
    }
  } else if (isXml) {
    const xml = buf.toString('utf8');
    if (/<urlset\b|<sitemapindex\b/i.test(xml)) {
      for (const m of xml.matchAll(/<loc>\s*([^<]+?)\s*<\/loc>/gi)) {
        refs.push({ raw: decodeXmlEntities(m[1]), kind: 'sitemap' });
      }
    }
  } else if (ct.includes('image/svg') || ext === '.svg') {
    const svg = buf.toString('utf8');
    for (const m of svg.matchAll(/\b(?:href|xlink:href)\s*=\s*["']([^"']+)["']/gi)) {
      refs.push({ raw: m[1], kind: 'src' });
    }
    for (const u of extractCssUrls(svg)) refs.push({ raw: u, kind: 'css-url' });
  }
  return refs;
}

// ---------------------------------------------------------------- HTTP

let nextSlot = 0;
async function rateGate() {
  const now = Date.now();
  const slot = Math.max(now, nextSlot);
  nextSlot = slot + INTERVAL_MS;
  if (slot > now) await sleep(slot - now);
}

async function rawFetch(url) {
  await rateGate();
  const res = await fetch(url, {
    redirect: 'follow',
    signal: AbortSignal.timeout(TIMEOUT_MS),
    headers: {
      'user-agent': config.userAgent,
      accept: '*/*',
      'cache-control': 'no-cache',
    },
  });
  const buffer = Buffer.from(await res.arrayBuffer());
  return { status: res.status, headers: res.headers, buffer, finalUrl: res.url || url };
}

async function fetchWithRetry(url) {
  let lastError = null;
  for (let attempt = 0; attempt <= RETRIES; attempt++) {
    try {
      const r = await rawFetch(url);
      if ((r.status === 429 || r.status >= 500) && attempt < RETRIES) {
        const wait = parseRetryAfter(r.headers.get('retry-after')) ?? 800 * 2 ** attempt + Math.random() * 200;
        await sleep(wait);
        continue;
      }
      return r;
    } catch (err) {
      lastError = err;
      if (attempt < RETRIES) await sleep(800 * 2 ** attempt + Math.random() * 200);
    }
  }
  const cause = lastError?.cause?.code ? `${lastError.cause.code}: ${lastError.message}` : String(lastError?.message || lastError);
  return { error: cause, status: 0 };
}

// ---------------------------------------------------------------- crawl

log(`[icmt] crawl start ${startedAt} -> ${ORIGIN}`);
await fs.mkdir(MIRROR_DIR, { recursive: true });
await fs.mkdir(STATE_DIR, { recursive: true });
await fs.mkdir(REPORTS_DIR, { recursive: true });

const prev = await readJsonIfExists(MANIFEST_FILE, { version: 1, origin: ORIGIN, files: {}, missing: {}, externalLinks: [] });
const prevFiles = prev.files || {};
const prevMissing = prev.missing || {};

// Fetch robots.txt first so every later request is checked against it.
let robotsText = '';
try {
  const rr = await rawFetch(new URL('/robots.txt', ORIGIN).href);
  if (rr.status >= 200 && rr.status < 300) robotsText = rr.buffer.toString('utf8');
} catch {
  // A missing robots.txt means no restrictions.
}
const robots = parseRobots(robotsText, config.userAgent);

// Stable path assignment. Seed from the previous manifest so paths never shuffle between runs.
const pathOwner = new Map(); // rel path -> url
for (const [url, entry] of Object.entries(prevFiles)) {
  if (entry?.path) pathOwner.set(entry.path, url);
}
function assignPath(url) {
  if (prevFiles[url]?.path) return prevFiles[url].path;
  const u = new URL(url);
  const rel = sanitizeRelPath(u.pathname);
  const owner = pathOwner.get(rel);
  if (!owner || owner === url) {
    pathOwner.set(rel, url);
    return rel;
  }
  // Same pathname with a different query string (or different URL spelling): keep both, keyed by hash.
  const ext = path.extname(rel);
  const base = ext ? rel.slice(0, -ext.length) : rel;
  const alt = `${base}__q_${sha1(url).slice(0, 8)}${ext}`;
  pathOwner.set(alt, url);
  return alt;
}

const queue = [];
const queued = new Set();
const seenUrls = new Set();
const externalLinks = new Set();
const skippedByRobots = new Set();
const errors = [];
const removed = [];
const added = [];
const changed = [];
const missing = {};
const speculativeMissing = new Set();
const newFiles = {};
let iconCoverage = null;
let bytesFetched = 0;
const pendingRemovals = [];

function enqueue(candidate, kind, from, docBase = null) {
  if (!candidate) return;
  if (!candidate.sameOrigin) {
    externalLinks.add(candidate.url);
    return;
  }
  const u = new URL(candidate.url);
  if (u.origin !== ORIGIN) return;
  if (!robots.allowed(u.pathname)) {
    skippedByRobots.add(u.href);
    return;
  }
  if (queued.has(u.href)) return;
  if (queued.size >= MAX_FILES) {
    errors.push({ url: u.href, error: `maxFiles limit (${MAX_FILES}) reached` });
    return;
  }
  queued.add(u.href);
  queue.push({ url: u.href, kind, from, docBase });
}

for (const seed of config.seeds || ['/']) {
  const cand = resolveRef(seed, ORIGIN + '/');
  if (cand && cand.sameOrigin) enqueue(cand, 'seed', 'config');
}
for (const sm of robots.sitemaps) {
  const cand = resolveRef(sm, ORIGIN + '/');
  if (cand && cand.sameOrigin) enqueue(cand, 'sitemap', 'robots.txt');
}

async function removeMirrorFile(rel) {
  try {
    await fs.unlink(safeJoin(MIRROR_DIR, rel));
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
  }
}

function addPendingRemoval(url, entry, reason) {
  const misses = (entry.misses || 0) + 1;
  if (misses >= CONFIRM_REMOVALS) {
    removed.push({ url, path: entry.path, reason });
    return null;
  }
  pendingRemovals.push({ url, path: entry.path, misses, reason });
  return { ...entry, misses };
}

async function handleResult(item, r) {
  const url = item.url;
  const prevEntry = prevFiles[url];
  seenUrls.add(url);

  if (r.error) {
    errors.push({ url, error: r.error });
    if (prevEntry) newFiles[url] = prevEntry;
    return;
  }
  const final = resolveRef(r.finalUrl, ORIGIN + '/');
  if (!final || !final.sameOrigin) {
    errors.push({ url, error: `redirected off-origin to ${r.finalUrl}` });
    if (prevEntry) newFiles[url] = prevEntry;
    return;
  }
  if (r.status === 404 || r.status === 410) {
    if (prevEntry) {
      const next = addPendingRemoval(url, prevEntry, `HTTP ${r.status}`);
      if (next) newFiles[url] = next;
      else await removeMirrorFile(prevEntry.path);
    } else if (item.kind === 'js-string') {
      speculativeMissing.add(url);
    } else {
      missing[url] = {
        status: r.status,
        kind: item.kind,
        discoveredFrom: item.from,
        firstSeen: prevMissing[url]?.firstSeen || startedAt,
      };
    }
    return;
  }
  if (r.status < 200 || r.status >= 300) {
    errors.push({ url, error: `HTTP ${r.status}` });
    if (prevEntry) newFiles[url] = prevEntry;
    return;
  }

  const buf = r.buffer;
  const hash = sha256(buf);
  bytesFetched += buf.length;
  const rel = assignPath(url);
  const target = safeJoin(MIRROR_DIR, rel);
  const contentChanged = !prevEntry || prevEntry.sha256 !== hash || prevEntry.path !== rel;
  // Even when upstream is unchanged, repair a missing or locally corrupted mirror file.
  let needsWrite = contentChanged;
  if (!needsWrite) {
    try {
      needsWrite = sha256(await fs.readFile(target)) !== hash;
    } catch {
      needsWrite = true;
    }
  }
  if (needsWrite) await atomicWrite(target, buf);

  const freshContentType = r.headers.get('content-type') || 'application/octet-stream';
  // HTTP validators are only recorded when the bytes actually change. Vercel recomputes
  // Last-Modified on each request, so refreshing these on a no-op run would dirty the
  // manifest and create endless empty "sync" commits.
  const entry = {
    path: rel,
    sha256: hash,
    bytes: buf.length,
    contentType: contentChanged ? freshContentType : prevEntry.contentType || freshContentType,
    etag: contentChanged ? r.headers.get('etag') || null : prevEntry.etag ?? null,
    lastModified: contentChanged ? r.headers.get('last-modified') || null : prevEntry.lastModified ?? null,
    finalUrl: r.finalUrl,
    firstSeen: prevEntry?.firstSeen || startedAt,
    lastChanged: contentChanged ? startedAt : prevEntry.lastChanged,
    misses: 0,
  };
  newFiles[url] = entry;

  if (!prevEntry) added.push({ url, path: rel, bytes: buf.length });
  else if (contentChanged) {
    changed.push({ url, path: rel, bytes: buf.length, before: prevEntry.sha256, after: hash });
  }

  if (rel === 'assets/js/icons.js') {
    try {
      const src = buf.toString('utf8');
      const start = src.indexOf('{');
      const end = src.lastIndexOf('}');
      const data = JSON.parse(src.slice(start, end + 1));
      iconCoverage = {
        icons: Array.isArray(data.icons) ? data.icons.length : 0,
        groups: Array.isArray(data.groups) ? data.groups.length : 0,
        firstIconId: data.icons?.[0]?.id ?? null,
        lastIconId: data.icons?.[data.icons.length - 1]?.id ?? null,
      };
    } catch {
      iconCoverage = null;
    }
  }

  const contentType = entry.contentType;
  const refs = extractRefs(rel, contentType, buf, r.finalUrl);
  const isJsAsset = /\.m?js$/i.test(rel) || contentType.toLowerCase().includes('javascript');
  for (const ref of refs) {
    // Script strings such as tag.src = 'assets/js/vendor/x.js' are resolved against the
    // page that loaded the script, not against the script's own URL.
    const base = ref.kind === 'js-string' && isJsAsset ? item.docBase || ORIGIN + '/' : r.finalUrl;
    const cand = resolveRef(ref.raw, base);
    if (!cand) continue;
    const nextDocBase = (rel.endsWith('.html') || contentType.toLowerCase().includes('text/html')) ? url : item.docBase || null;
    enqueue(cand, ref.kind, url, nextDocBase);
  }
}

// Breadth-first waves: every response is parsed before the next wave is scheduled.
while (queue.length) {
  const batch = queue.splice(0, CONCURRENCY);
  const responses = await Promise.all(batch.map((it) => fetchWithRetry(it.url)));
  for (let i = 0; i < batch.length; i++) {
    await handleResult(batch[i], responses[i]);
    if (Object.keys(newFiles).length > MAX_FILES) throw new Error(`maxFiles limit (${MAX_FILES}) exceeded`);
  }
  if (bytesFetched > MAX_TOTAL_BYTES) throw new Error(`maxTotalBytes limit (${MAX_TOTAL_BYTES}) exceeded`);
}

// Previously mirrored URLs that were not even discovered this run.
// Only act when the whole crawl is clean; otherwise a broken hub page would look like a deletion wave.
if (errors.length === 0) {
  for (const [url, entry] of Object.entries(prevFiles)) {
    if (newFiles[url] || seenUrls.has(url)) continue;
    const next = addPendingRemoval(url, entry, 'no longer referenced');
    if (next) newFiles[url] = next;
    else await removeMirrorFile(entry.path);
  }
}

const clean = errors.length === 0;
const filesSorted = sortedObject(newFiles);
const missingSorted = sortedObject(missing);
const usedPaths = new Set(Object.values(filesSorted).map((e) => e.path));
let orphanCount = 0;

async function walk(dir) {
  const out = [];
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch (err) {
    if (err.code === 'ENOENT') return out;
    throw err;
  }
  for (const ent of entries) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(full)));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

async function pruneEmptyDirs(dir) {
  let entries;
  try {
    entries = await fs.readdir(dir, { withFileTypes: true });
  } catch {
    return false;
  }
  let empty = true;
  for (const ent of entries) {
    if (ent.isDirectory()) {
      const sub = path.join(dir, ent.name);
      const subEmpty = await pruneEmptyDirs(sub);
      if (subEmpty) await fs.rmdir(sub).catch(() => {});
      else empty = false;
    } else {
      empty = false;
    }
  }
  return empty;
}

if (clean) {
  // Remove files that no longer belong to any mirrored URL.
  for (const full of await walk(MIRROR_DIR)) {
    const rel = path.relative(MIRROR_DIR, full).split(path.sep).join('/');
    if (!usedPaths.has(rel)) {
      await fs.unlink(full);
      orphanCount++;
    }
  }
  await pruneEmptyDirs(MIRROR_DIR);
}

const finishedAt = new Date().toISOString();
const totalBytes = Object.values(filesSorted).reduce((n, e) => n + e.bytes, 0);

const manifest = {
  version: 1,
  origin: ORIGIN,
  files: filesSorted,
  missing: missingSorted,
  externalLinks: [...externalLinks].sort(),
  coverage: iconCoverage || prev.coverage || null,
};

const lastRun = {
  startedAt,
  finishedAt,
  durationMs: Date.now() - startedMs,
  origin: ORIGIN,
  ok: clean,
  checked: seenUrls.size,
  files: Object.keys(filesSorted).length,
  totalBytes,
  fetchedBytes: bytesFetched,
  added: added.length,
  changed: changed.length,
  removed: removed.length,
  pendingRemovals: pendingRemovals.length,
  unchanged: Math.max(0, Object.keys(filesSorted).length - added.length - changed.length),
  orphanFilesPruned: orphanCount,
  missing: Object.keys(missingSorted),
  speculativeMisses: [...speculativeMissing].sort(),
  skippedByRobots: [...skippedByRobots].sort(),
  errors,
  coverage: manifest.coverage,
};
await atomicWrite(LAST_RUN_FILE, JSON.stringify(lastRun, null, 2) + '\n');

if (clean) {
  const manifestText = JSON.stringify(manifest, null, 2) + '\n';
  let prevManifestText = null;
  try {
    prevManifestText = await fs.readFile(MANIFEST_FILE, 'utf8');
  } catch {
    // first run
  }
  if (prevManifestText !== manifestText) await atomicWrite(MANIFEST_FILE, manifestText);

  // Record anything that changes the committed state: content changes, or manifest-only
  // transitions such as the first miss of a two-strike removal or its recovery.
  const manifestChanged = prevManifestText !== manifestText;
  if (added.length + changed.length + removed.length > 0 || manifestChanged) {
    const changeRecord = {
      at: startedAt,
      origin: ORIGIN,
      added,
      changed,
      removed,
      pendingRemovals,
      unchanged: lastRun.unchanged,
      files: lastRun.files,
      totalBytes,
      coverage: manifest.coverage,
    };
    await atomicWrite(LAST_CHANGE_FILE, JSON.stringify(changeRecord, null, 2) + '\n');
    await fs.appendFile(
      HISTORY_FILE,
      JSON.stringify({
        at: startedAt,
        added: added.map((e) => e.url),
        changed: changed.map((e) => e.url),
        removed: removed.map((e) => e.url),
        pendingRemovals: pendingRemovals.map((e) => e.url),
        files: lastRun.files,
        totalBytes,
      }) + '\n',
    );

    const stamp = startedAt.replace(/[:.]/g, '-');
    const lines = [
      `# Mirror change report — ${startedAt}`,
      '',
      `Source: ${ORIGIN}`,
      '',
      `- Added: **${added.length}**`,
      `- Changed: **${changed.length}**`,
      `- Removed: **${removed.length}**`,
      `- Pending removals (kept this run): ${pendingRemovals.length}`,
      `- Unchanged: ${lastRun.unchanged}`,
      `- Files in mirror: ${lastRun.files} (${totalBytes} bytes)`,
      `- Icon dataset: ${manifest.coverage ? `${manifest.coverage.icons} icons / ${manifest.coverage.groups} groups` : 'n/a'}`,
      '',
    ];
    if (added.length) {
      lines.push('## Added', '', '| URL | Path | Bytes |', '| --- | --- | ---: |');
      for (const e of added) lines.push(`| ${e.url} | \`${e.path}\` | ${e.bytes} |`);
      lines.push('');
    }
    if (changed.length) {
      lines.push('## Changed', '', '| URL | Path | Bytes | SHA-256 before | SHA-256 after |', '| --- | --- | ---: | --- | --- |');
      for (const e of changed) lines.push(`| ${e.url} | \`${e.path}\` | ${e.bytes} | \`${e.before.slice(0, 12)}\` | \`${e.after.slice(0, 12)}\` |`);
      lines.push('');
    }
    if (removed.length) {
      lines.push('## Removed', '', '| URL | Path | Reason |', '| --- | --- | --- |');
      for (const e of removed) lines.push(`| ${e.url} | \`${e.path}\` | ${e.reason} |`);
      lines.push('');
    }
    if (pendingRemovals.length) {
      lines.push('## Pending removals (kept until the next miss)', '', '| URL | Path | Consecutive misses | Reason |', '| --- | --- | ---: | --- |');
      for (const e of pendingRemovals) lines.push(`| ${e.url} | \`${e.path}\` | ${e.misses} | ${e.reason} |`);
      lines.push('');
    }
    if (lastRun.missing.length) {
      lines.push('## Referenced but missing upstream (not mirrored)', '');
      for (const u of lastRun.missing) lines.push(`- ${u} — HTTP ${missingSorted[u]?.status}`);
      lines.push('');
    }
    await atomicWrite(path.join(REPORTS_DIR, `${stamp}.md`), lines.join('\n') + '\n');
  }
}

log(
  `[icmt] ${clean ? 'OK' : 'FAILED'} — checked ${lastRun.checked}, files ${lastRun.files} (${totalBytes} bytes), ` +
    `added ${added.length}, changed ${changed.length}, removed ${removed.length}, unchanged ${lastRun.unchanged}` +
    (pendingRemovals.length ? `, pending-removal ${pendingRemovals.length}` : ''),
);
if (manifest.coverage) log(`[icmt] icon dataset: ${manifest.coverage.icons} icons in ${manifest.coverage.groups} groups`);
if (lastRun.missing.length) log(`[icmt] referenced-but-missing: ${lastRun.missing.join(', ')}`);
if (errors.length) {
  for (const e of errors) console.error(`[icmt] ERROR ${e.url}: ${e.error}`);
  process.exitCode = 1;
}
