#!/usr/bin/env node
// Verifies that crawler/state/manifest.json and mirror/ agree byte-for-byte,
// that no unlisted files exist under mirror/, and that the icon dataset is structurally complete.

import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');
const config = JSON.parse(await fs.readFile(path.join(ROOT, 'crawler', 'config.json'), 'utf8'));
const MIRROR = path.resolve(ROOT, config.mirrorDir);
const manifest = JSON.parse(await fs.readFile(path.resolve(ROOT, config.stateDir, 'manifest.json'), 'utf8'));

const problems = [];
const listed = new Map();
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

for (const [url, entry] of Object.entries(manifest.files)) {
  listed.set(entry.path, url);
  const full = path.join(MIRROR, ...entry.path.split('/'));
  let stat;
  try {
    stat = await fs.stat(full);
  } catch {
    problems.push(`missing file: ${entry.path} (${url})`);
    continue;
  }
  if (stat.size !== entry.bytes) problems.push(`size mismatch: ${entry.path} (${stat.size} != ${entry.bytes})`);
  const digest = sha256(await fs.readFile(full));
  if (digest !== entry.sha256) problems.push(`sha256 mismatch: ${entry.path}`);
}

async function walk(dir) {
  const out = [];
  for (const ent of await fs.readdir(dir, { withFileTypes: true })) {
    const full = path.join(dir, ent.name);
    if (ent.isDirectory()) out.push(...(await walk(full)));
    else if (ent.isFile()) out.push(full);
  }
  return out;
}

for (const full of await walk(MIRROR)) {
  const rel = path.relative(MIRROR, full).split(path.sep).join('/');
  if (!listed.has(rel)) problems.push(`unlisted file in mirror: ${rel}`);
}

let iconSummary = 'n/a';
const iconsFile = path.join(MIRROR, 'assets', 'js', 'icons.js');
try {
  const src = await fs.readFile(iconsFile, 'utf8');
  const data = JSON.parse(src.slice(src.indexOf('{'), src.lastIndexOf('}') + 1));
  const icons = data.icons || [];
  const ids = new Set();
  let badIcons = 0;
  for (const icon of icons) {
    if (!icon || typeof icon.id !== 'string' || typeof icon.name !== 'string' || !Array.isArray(icon.shapes) || icon.shapes.length === 0) {
      badIcons++;
    }
    if (icon?.id) ids.add(icon.id);
  }
  if (badIcons) problems.push(`icon dataset: ${badIcons} malformed icon records`);
  if (ids.size !== icons.length) problems.push(`icon dataset: duplicate ids (${icons.length} records, ${ids.size} unique)`);
  if (icons.length < 1000) problems.push(`icon dataset: only ${icons.length} icons (site advertises 1000+)`);
  if (!Array.isArray(data.groups) || data.groups.length === 0) problems.push('icon dataset: groups missing');
  iconSummary = `${icons.length} icons, ${ids.size} unique ids, ${data.groups?.length ?? 0} groups`;
} catch (err) {
  problems.push(`icon dataset unreadable: ${err.message}`);
}

let total = 0;
for (const entry of Object.values(manifest.files)) total += entry.bytes;

if (problems.length) {
  for (const p of problems) console.error(`[verify] ${p}`);
  console.error(`[verify] FAILED with ${problems.length} problem(s)`);
  process.exit(1);
}
console.log(`[verify] OK — ${listed.size} files, ${total} bytes, all hashes match; icons: ${iconSummary}`);
