#!/usr/bin/env node
/**
 * Capture Super Sudokoid: Beyond Ruin (t1zzam1m8g) and all recursively linked
 * SudokuPad puzzles as immutable offline SCL snapshots. Display-only Chinese
 * translations live separately in public/puzzles/i18n/ and locale-zh.json.
 * Run: node scripts/fetch-super-sudokoid-3.mjs [--refresh]
 */
import {readFile, writeFile, mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {readScl} from './read-scl.mjs';

const ROOT_SLUG = 't1zzam1m8g';
const ROOT_URL = 'https://sudokupad.app/t1zzam1m8g?setting-largepuzzle=1';
const DIRECTORY = 'public/puzzles';
const REFRESH = process.argv.includes('--refresh');
const MAX_RELATED = 60;
const MAX_DEPTH = 10;

async function download(slug) {
  const endpoints = [
    'https://sudokupad.app/api/puzzle/' + slug,
    'https://sudokupad.svencodes.com/ctclegacy/' + slug
  ];
  const failures = [];
  for (const url of endpoints) {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const response = await fetch(url, {
          signal: AbortSignal.timeout(45000),
          headers: {accept: 'text/plain, application/json'}
        });
        if (!response.ok) throw Error('HTTP ' + response.status);
        return readScl(await response.text());
      } catch (error) {
        failures.push(`${url} (attempt ${attempt}): ${error.message}`);
        if (attempt < 3) await new Promise(resolve => setTimeout(resolve, 600 * attempt));
      }
    }
  }
  throw Error(`Unable to capture ${slug}\n${failures.join('\n')}`);
}

function fileForSlug(slug) {
  return slug === ROOT_SLUG
    ? join(DIRECTORY, 'super-sudokoid-3.scl')
    : join(DIRECTORY, `super-linked-${slug}.scl`);
}

function idForSlug(slug) {
  return slug === ROOT_SLUG ? 'super-sudokoid-3' : `super-linked-${slug}`;
}

await mkdir(DIRECTORY, {recursive: true});

const queue = [{slug: ROOT_SLUG, url: ROOT_URL, depth: 0, parent: null}];
const seen = new Set([ROOT_SLUG]);
const captured = [];

while (queue.length > 0) {
  const item = queue.shift();
  const file = fileForSlug(item.slug);
  let parsed;
  let source = 'downloaded';
  if (!REFRESH) {
    try {
      const existing = await readFile(file, 'utf8');
      parsed = readScl(existing);
      source = 'cached';
    } catch (error) {
      if (error.code !== 'ENOENT') {
        console.warn(`${item.slug}: existing snapshot invalid (${error.message}), re-fetching`);
      }
    }
  }
  if (!parsed) {
    parsed = await download(item.slug);
    await writeFile(file, parsed.value + '\n');
  }

  const data = parsed.data;
  const meta = data.metadata || data.me || {};
  const cells = data.cells || data.ce;
  const rows = cells.length;
  const cols = Math.max(0, ...cells.map(row => (Array.isArray(row) ? row.length : 0)));
  const grids = Array.isArray(meta.grids) ? meta.grids : [];
  const rawJson = JSON.stringify(data);
  const allUrls = [...new Set(
    [...rawJson.matchAll(/https?:\/\/[^\s"'\\)\]>]+/gi)]
      .map(match => match[0].replace(/[.,;:!?]+$/, ''))
  )];
  const otherUrls = allUrls.filter(u => !/^https?:\/\/(?:www\.)?sudokupad\.app\//i.test(u));

  if (item.depth < MAX_DEPTH) {
    for (const url of allUrls) {
      const match = url.match(/^https?:\/\/(?:www\.)?sudokupad\.app\/([A-Za-z0-9_/-]+)(?:\?.*)?$/i);
      if (!match) continue;
      const slug = match[1].replace(/\/+$/, '').toLowerCase();
      if (!slug || seen.has(slug)) continue;
      if (seen.size >= MAX_RELATED) {
        throw Error(`Too many related puzzles (limit ${MAX_RELATED}); review link graph`);
      }
      seen.add(slug);
      queue.push({slug, url, depth: item.depth + 1, parent: item.slug});
    }
  }

  captured.push({
    slug: item.slug,
    id: idForSlug(item.slug),
    depth: item.depth,
    parent: item.parent,
    url: item.url,
    file,
    source,
    rows,
    cols,
    bytes: parsed.value.length,
    title: meta.title || data.title || '',
    author: meta.author || '',
    grids: grids.length,
    foglight: Array.isArray(data.foglight) ? data.foglight.length : 0,
    triggers: Array.isArray(data.triggereffect || data.te) ? (data.triggereffect || data.te).length : 0,
    hasSolution: Boolean(meta.solution || data.solution),
    otherUrls
  });
}

console.log(`Captured ${captured.length} puzzles from ${ROOT_SLUG}:`);
for (const entry of captured) {
  const extra = entry.otherUrls.length ? ` otherUrls=${entry.otherUrls.join(',')}` : '';
  console.log(
    `[d=${entry.depth}] ${entry.id} (${entry.rows}x${entry.cols}, ${entry.bytes}B, ` +
    `${entry.source}, grids=${entry.grids}, fog=${entry.foglight}, trig=${entry.triggers}, ` +
    `sol=${entry.hasSolution}) "${entry.title}" by "${entry.author}" parent=${entry.parent}${extra}`
  );
}

const unexpectedUrls = captured.filter(entry => entry.otherUrls.length > 0);
if (unexpectedUrls.length > 0) {
  console.warn('WARNING: Found non-sudokupad.app URLs:', unexpectedUrls.map(e => [e.id, e.otherUrls]));
}
if (captured.length !== 21) {
  throw Error(`Expected 21 puzzles in the t1zzam1m8g graph, found ${captured.length}`);
}
