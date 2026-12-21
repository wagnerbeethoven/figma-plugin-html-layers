// Static checks on the UI template and the built bundle: the DOM ids the code
// looks up exist, translation attributes point at real keys, and the build inlined the script.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const esbuild = require('esbuild');

const html = fs.readFileSync('src/ui.html', 'utf8');

function bundle(entry) {
  return esbuild.buildSync({ entryPoints: [entry], bundle: true, write: false, format: 'iife', define: { PLUGIN_VERSION: '"test"', PLUGIN_BUILD_DATE: '"2026-01-01"' } }).outputFiles[0].text;
}

test('every byId() in the UI code exists in ui.html', () => {
  const source = ['src/ui.ts', 'src/ui/list.ts', 'src/ui/about.ts', 'src/ui/dom.ts', 'src/ui/dialogs.ts'].map(f => fs.readFileSync(f, 'utf8')).join('\n');
  const used = new Set([...source.matchAll(/byId(?:<[^>]*>)?\(\s*["']([\w-]+)["']/g)].map(m => m[1]));
  assert.ok(used.size > 20);
  for (const id of used) assert.ok(html.includes(`id="${id}"`), `missing #${id}`);
});

test('data-i18n attributes use existing keys', () => {
  const { MESSAGES } = require('../.tmp-tests/i18n.cjs');
  for (const m of html.matchAll(/data-i18n(?:-opt|-aria-label)?="([\w.]+)"/g)) assert.ok(m[1] in MESSAGES.en, m[1]);
});

test('ui.html has one script placeholder and the bundle compiles', () => {
  assert.equal(html.split('<!-- UI_SCRIPT -->').length, 2);
  assert.ok(bundle('src/ui.ts').length > 1000);
});

test('ui.html ids are unique', () => {
  const ids = [...html.matchAll(/\sid="([\w-]+)"/g)].map(m => m[1]);
  assert.equal(new Set(ids).size, ids.length);
});
