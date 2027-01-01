import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {filterBundledEntries} from '../src/bundled-library.js';
import {readScl} from '../scripts/read-scl.mjs';

const puzzlesDir = new URL('../public/puzzles/', import.meta.url);
const catalog = JSON.parse(readFileSync(new URL('catalog.json', puzzlesDir), 'utf8')).items;
const locale = JSON.parse(readFileSync(new URL('locale-zh.json', puzzlesDir), 'utf8'));

const hasTwoAscii = s => typeof s === 'string' && /[A-Za-z]{2,}/.test(s);
const extractUrls = s => [...String(s || '').matchAll(/https:\/\/sudokupad\.app\/[A-Za-z0-9_/-]+(?:\?[^\s)\]]*)?/gi)].map(m => m[0]);

test('Super Sudokoid 3 is discoverable in the adventure library and hides linked/boss entries by default', () => {
  const main = catalog.find(entry => entry.id === 'super-sudokoid-3');
  assert.ok(main);
  assert.equal(main.kind, 'main');
  assert.equal(main.url, 'https://sudokupad.app/t1zzam1m8g?setting-largepuzzle=1');
  assert.equal(main.file, 'puzzles/super-sudokoid-3.scl');
  assert.equal(main.i18n, 'puzzles/i18n/super-sudokoid-3.json');

  for (const query of ['超级数独机器人 3', '废墟之外', 'Beyond Ruin', 't1zzam1m8g']) {
    assert.deepEqual(
      filterBundledEntries(catalog, {category: 'adventure', query}),
      [main],
      `query failed: ${query}`
    );
  }
  assert.equal(
    filterBundledEntries(catalog, {category: 'generated', query: 't1zzam1m8g'}).length,
    0
  );
  assert.equal(
    catalog.filter(entry => entry.group === 'super-sudokoid-3').length,
    21
  );
  assert.equal(
    filterBundledEntries(catalog, {category: 'all', query: 'super-sudokoid-3', showLinked: false}).length,
    1
  );
  assert.equal(
    filterBundledEntries(catalog, {category: 'all', query: 'super-sudokoid-3', showLinked: true}).length,
    21
  );
});

test('all 21 Super Sudokoid 3 puzzles have verbatim originals and complete Chinese locale entries', () => {
  const entries = catalog.filter(entry => entry.group === 'super-sudokoid-3');
  assert.equal(entries.length, 21);

  for (const entry of entries) {
    const raw = readFileSync(new URL(entry.file.replace(/^puzzles\//, ''), puzzlesDir), 'utf8');
    const {data} = readScl(raw);
    const meta = data.metadata || {};
    const t = locale[entry.id];
    assert.ok(t, `${entry.id} missing in locale-zh.json`);
    assert.ok(t.title?.trim() && /[\u4e00-\u9fff]/.test(t.title), `${entry.id} missing Chinese title`);
    assert.equal(t.titleOriginal, meta.title, `${entry.id} titleOriginal mismatch`);
    assert.ok(t.rules?.trim() && /[\u4e00-\u9fff]/.test(t.rules), `${entry.id} missing Chinese rules`);
    assert.equal(t.rulesOriginal, meta.rules, `${entry.id} rulesOriginal mismatch`);
    assert.ok(t.msgcorrect?.trim() && /[\u4e00-\u9fff]/.test(t.msgcorrect), `${entry.id} missing Chinese msgcorrect`);
    assert.equal(t.msgcorrectOriginal, meta.msgcorrect, `${entry.id} msgcorrectOriginal mismatch`);
    assert.deepEqual(extractUrls(t.rules), extractUrls(meta.rules), `${entry.id} rules URLs changed`);
  }
});

test('Super Sudokoid 3 main and sub-world i18n dictionaries cover all text without clue-symbol collisions', () => {
  const clueKeyPattern = /^(?:\d+|\?+|.{1}|[α-ωΑ-Ω]|[A-F])$/u;
  for (const id of ['super-sudokoid-3', 'super-linked-gki2tzedpo']) {
    const entry = catalog.find(item => item.id === id);
    assert.equal(entry?.i18n, `puzzles/i18n/${id}.json`);
    const dict = JSON.parse(readFileSync(new URL(`i18n/${id}.json`, puzzlesDir), 'utf8'));
    const {data} = readScl(readFileSync(new URL(`${id}.scl`, puzzlesDir), 'utf8'));
    const meta = data.metadata || {};

    for (const key of Object.keys(dict)) {
      assert.equal(clueKeyPattern.test(key), false, `${id} dictionary must not translate clue symbol: ${key}`);
      assert.ok(hasTwoAscii(key), `${id} dictionary key must contain readable English text: ${key}`);
      assert.equal(typeof dict[key], 'string', `${id} value must be string for: ${key}`);
      assert.ok(dict[key].trim().length > 0, `${id} empty translation for: ${key}`);
      assert.deepEqual(extractUrls(dict[key]), extractUrls(key), `${id} URL changed for: ${key}`);
    }

    for (const field of [meta.title, meta.rules, meta.msgcorrect]) {
      if (hasTwoAscii(field)) assert.ok(Object.hasOwn(dict, field), `${id} missing meta translation: ${field.slice(0, 40)}`);
    }
    for (const sector of meta.grids || []) {
      if (hasTwoAscii(sector.title)) assert.ok(Object.hasOwn(dict, sector.title), `${id} missing sector title: ${sector.title}`);
      if (hasTwoAscii(sector.author)) assert.ok(Object.hasOwn(dict, sector.author), `${id} missing sector author: ${sector.author}`);
      if (hasTwoAscii(sector.rules)) assert.ok(Object.hasOwn(dict, sector.rules), `${id} missing sector rules: ${sector.rules.slice(0, 40)}`);
    }
    for (const kind of ['overlays', 'underlays']) {
      for (const mark of data[kind] || []) {
        if (hasTwoAscii(mark?.text)) {
          assert.ok(Object.hasOwn(dict, mark.text), `${id} missing ${kind} text: ${mark.text}`);
        }
      }
    }
  }
});
