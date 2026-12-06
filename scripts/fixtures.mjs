/** Stored-data fixtures: proves the app reads and writes plans, sync files, exports and backups unchanged. */
// usage: node scripts/fixtures.mjs [--generate[=name]] [app dir]
//   default     load each fixture into storage, boot, open every view, save, compare (npm run test:fixtures)
//   --generate  write the fixtures from the current code (only before anything moves; never to make a test pass)
//   --generate=name  write only that new fixture, leaving the others as they are
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { ROOT, dumpDom, readPre, serveTestBuild } from './lib/chrome.mjs';

const FIX = join(ROOT, 'tests', 'fixtures');
const PRIVATE = join(FIX, 'private');
const CLOCK = '2026-11-16T11:00:00.000Z'; // the frozen "now" of every fixture page
const STORAGE = ['sample-en', 'sample-sl', 'legacy-single', 'two-users', 'rich', 'goal-form', 'demo', 'journal', 'own-words', 'notes', 'areas', 'keep', 'reviews', 'lists'];
const OUTPUTS = { sync: 'rich.sync.json', exportFull: 'rich.export-full.json', exportTemplate: 'rich.export-template.json', backup: 'rich.backup.json' };

const args = process.argv.slice(2);
const generate = args.some(a => a.startsWith('--generate'));
const only = args.find(a => a.startsWith('--generate='))?.slice('--generate='.length);
const src = resolve(args.find(a => !a.startsWith('--')) || ROOT); // the app to test; fixtures stay this repo's

const { dir, url, profiles, close } = await serveTestBuild(src);

// One page load: storage set to `storage`, then `mode` runs (see tests/fixtures/fixture-page.js).
let runs = 0;
async function run(mode, storage = {}, extra = {}) {
  writeFileSync(join(dir, 'fixture-config.js'), `window.__FX = ${JSON.stringify({ mode, storage, clock: CLOCK, ...extra })};\n`);
  const text = readPre(await dumpDom(url + 'fx.html', profiles, { virtualTime: 10000, profile: `profile-${++runs}`, offline: true }), 'FX');
  if (text === null) throw new Error(`${mode}: no result (page did not finish)`);
  const out = JSON.parse(text);
  if (out.crash) throw new Error(`${mode}: ${out.crash}`);
  if (out.errors.length) throw new Error(`${mode}: page errors: ${out.errors.join(' || ')}`);
  return out;
}

const readJson = name => JSON.parse(readFileSync(join(FIX, name), 'utf8'));
const writeJson = (name, value) => writeFileSync(join(FIX, name), JSON.stringify(value, null, 2) + '\n');
const fresh = lang => ({ 'actionplan.lang': lang });

async function generateAll() {
  if (only) {
    if (!STORAGE.includes(only) || only === 'legacy-single') throw new Error(`--generate=${only}: not a storage fixture`);
    writeJson(`${only}.storage.json`, (await run('build:' + only, fresh('en'))).storage);
    console.log(`wrote ${only}`);
    return 0;
  }
  for (const name of ['sample-en', 'sample-sl', 'two-users', 'rich', 'goal-form', 'demo', 'journal', 'own-words', 'notes', 'areas', 'keep', 'reviews', 'lists']) {
    const out = await run('build:' + name, fresh(name === 'sample-sl' ? 'sl' : 'en'));
    writeJson(`${name}.storage.json`, out.storage);
    if (name === 'rich') for (const [k, file] of Object.entries(OUTPUTS)) writeJson(file, out[k]);
    console.log(`wrote ${name}`);
  }
  // The single-plan version's key, as that version stored it; the migrated dump is the expectation.
  const legacy = (await run('build:legacy-single', fresh('en'))).legacy;
  const storage = { ...fresh('en'), 'actionplan.v1': JSON.stringify(legacy) };
  writeJson('legacy-single.storage.json', storage);
  writeJson('legacy-single.expected.json', (await run('roundtrip', storage)).storage);
  console.log('wrote legacy-single');
  return 0;
}

async function checkAll() {
  const fails = [];
  const compare = (label, want, got) => {
    const diff = firstDiff(want, seenToday(want, withoutNew(want, got)));
    if (diff) fails.push(`FAIL ${label}: ${diff}`);
  };
  let checks = 0;
  for (const name of STORAGE) {
    checks++;
    const storage = readJson(`${name}.storage.json`);
    const out = await run('roundtrip', storage, { outputs: name === 'rich' });
    compare(`${name} storage`, readJson(name === 'legacy-single' ? 'legacy-single.expected.json' : `${name}.storage.json`), out.storage);
    if (name === 'rich') for (const [k, file] of Object.entries(OUTPUTS)) { checks++; const want = readJson(file); compare(file, want, k === 'sync' ? oldVersion(want, out[k]) : out[k]); }
  }
  checks++;
  const restored = await run('restore', fresh('en'), { backup: readJson(OUTPUTS.backup) });
  if (restored.problems.length) fails.push(`FAIL restore ${OUTPUTS.backup}: ${restored.problems.join('; ')}`);
  for (const file of existsSync(PRIVATE) ? readdirSync(PRIVATE).filter(f => f.endsWith('.json')) : []) {
    checks++;
    const text = readFileSync(join(PRIVATE, file), 'utf8');
    const out = await run('import', fresh('en'), { file: { name: file, text } });
    compare(`private/${file} import → export`, out.want, out.got);
  }
  fails.forEach(f => console.log(f));
  console.log(`fixtures: ${checks} checks, ${fails.length} failed`);
  return fails.length ? 1 : 0;
}

// Data a newer version adds beside the old data, which fixtures written before it cannot hold: the
// tip history (preference `tips` and the sync file's `tips`, docs/specs/2026-11-19-tips.md), and the
// days and views the tips note (preference `seen`, session B). Left out of the comparison only when
// the fixture has none; everything else must still match exactly.
const NEW_KEYS = [/^actionplan\.(u\.[^.]+\.)?v1\.(tips|seen)$/, /^tips$/];
function withoutNew(want, got) {
  if (!got || typeof got !== 'object' || Array.isArray(got)) return got;
  const extra = Object.keys(got).filter(k => !(k in want) && NEW_KEYS.some(re => re.test(k)));
  return extra.length ? Object.fromEntries(Object.entries(got).filter(([k]) => !extra.includes(k))) : got;
}

// Today (feature 09) is a view the tips note as seen; a fixture written before it never opened it.
const SEEN = /^actionplan\.(u\.[^.]+\.)?v1\.seen$/;
function seenToday(want, got) {
  if (!got || typeof got !== 'object') return got;
  const out = { ...got };
  for (const k of Object.keys(out).filter(k => SEEN.test(k) && typeof want?.[k] === 'string')) {
    try {
      const w = JSON.parse(want[k]), g = JSON.parse(out[k]);
      if (w.views && !w.views.today && g.views?.today) {
        delete g.views.today;
        out[k] = JSON.stringify(g);
      }
    } catch { /* compared as text */ }
  }
  return out;
}

// The sync file says version 2 since the sync-file guard (docs/specs/2026-11-20-undo-trash.md), 3 since
// the journal (docs/specs/2026-11-21-journal.md); an older fixture still matches when that is the only difference.
const oldVersion = (want, got) => (want?.version < got?.version && got?.version <= 3 ? { ...got, version: want.version } : got);

// Where two JSON values first differ, as "path: want … got …"; '' when equal. Stored strings that
// hold JSON are compared as JSON, so the path points inside them.
function firstDiff(want, got, path = '$') {
  const parse = v => { if (typeof v !== 'string' || !/^[[{]/.test(v)) return v; try { return JSON.parse(v); } catch { return v; } };
  if (typeof want === 'string' && typeof got === 'string' && want !== got) {
    const w = parse(want), g = parse(got);
    if (typeof w === 'object' && typeof g === 'object') return firstDiff(w, g, path) || `${path}: same JSON, different text`;
  }
  if (want === got) return '';
  const show = v => { const s = JSON.stringify(v); return s === undefined ? 'nothing' : s.length > 120 ? s.slice(0, 117) + '...' : s; };
  if (typeof want !== 'object' || typeof got !== 'object' || !want || !got || Array.isArray(want) !== Array.isArray(got)) return `${path}: want ${show(want)}, got ${show(got)}`;
  const keys = [...new Set([...Object.keys(want), ...Object.keys(got)])];
  for (const k of keys) {
    const d = firstDiff(want[k], got[k], Array.isArray(want) ? `${path}[${k}]` : `${path}.${k}`);
    if (d) return d;
  }
  if (!Array.isArray(want) && JSON.stringify(Object.keys(want)) !== JSON.stringify(Object.keys(got))) return `${path}: same keys, different order`;
  return '';
}

try {
  process.exitCode = generate ? await generateAll() : await checkAll();
} finally {
  close();
}
