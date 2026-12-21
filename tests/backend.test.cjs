const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const esbuild = require('esbuild');
const bundle = esbuild.buildSync({ entryPoints: ['src/code.ts'], bundle: true, write: false, format: 'iife', target: 'es2018' }).outputFiles[0].text;

function makeNode(id, type, name, parent) {
  const data = {};
  const node = { id, type, name, parent, removed: false,
    getPluginData: k => data[k] ?? '', setPluginData: (k, v) => { data[k] = v; }, data };
  if (parent) { parent.children ??= []; parent.children.push(node); }
  return node;
}

function backend() {
  const page = { id: '0:0', type: 'PAGE', name: 'Page', parent: null, children: [] };
  const header = makeNode('1', 'FRAME', 'Frame 1', page);
  const nav = makeNode('2', 'FRAME', 'Frame 2', header);
  const item1 = makeNode('3', 'FRAME', 'Card', nav);
  const item2 = makeNode('4', 'FRAME', 'Card', nav);
  const nodes = { 1: header, 2: nav, 3: item1, 4: item2 };
  const messages = [];
  const store = {};
  const figma = {
    currentPage: { selection: [header] },
    showUI() {}, on() {}, closePlugin() {},
    ui: { postMessage: m => messages.push(m) },
    clientStorage: { getAsync: async k => store[k], setAsync: async (k, v) => { store[k] = v; } },
    getNodeByIdAsync: async id => nodes[id] ?? null,
  };
  vm.runInNewContext(bundle, { figma, __html__: '', setTimeout, clearTimeout, console });
  const last = type => messages.filter(m => m.type === type).at(-1);
  async function send(message, wait = 'layers') {
    const before = messages.filter(m => m.type === wait).length;
    figma.ui.onmessage(message);
    for (let i = 0; i < 200 && messages.filter(m => m.type === wait).length === before; i++) await new Promise(r => setTimeout(r, 2));
  }
  /** For messages that get no reply: let the async handler finish. */
  async function fire(message) { figma.ui.onmessage(message); await new Promise(r => setTimeout(r, 20)); }
  return { nodes, header, nav, item1, item2, messages, store, send, fire, last };
}

test('init sends prefs and the selection tree', async () => {
  const b = backend();
  await b.send({ type: 'init' });
  const { layers } = b.last('layers');
  assert.deepEqual(JSON.parse(JSON.stringify(layers.map(l => [l.id, l.depth, l.defaultTag]))), [['1', 0, 'div'], ['2', 1, 'div'], ['3', 2, 'div'], ['4', 2, 'div']]);
  assert.ok(b.last('prefs'));
});

test('set-tags persists only non-default tags and ignores unknown ones', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'header' }, { id: '2', tag: 'div' }, { id: '3', tag: 'not-a-tag' }] });
  assert.equal(b.header.getPluginData('html_tag'), 'header');
  assert.equal(b.nav.getPluginData('html_tag'), '');
  assert.equal(b.item1.getPluginData('html_tag'), '');
  assert.equal(b.last('layers').layers[0].storedTag, 'header');
});

test('rename uses every tag, numbers siblings and never nests original names when run twice', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'header' }, { id: '2', tag: 'nav' }, { id: '3', tag: 'a' }, { id: '4', tag: 'a' }] });
  await b.send({ type: 'set-options', opts: { includeOriginalName: true, numberSiblings: true, separator: ' > ', pathMode: 'full' } });
  await b.send({ type: 'rename', ids: ['1', '2', '3', '4'] });
  assert.equal(b.header.name, 'header [Frame 1]');
  assert.equal(b.nav.name, 'header [Frame 1] > nav [Frame 2]');
  assert.equal(b.item1.name, 'header [Frame 1] > nav [Frame 2] > a · 1 [Card]');
  assert.equal(b.item2.name, 'header [Frame 1] > nav [Frame 2] > a · 2 [Card]');
  const first = [b.header.name, b.nav.name, b.item1.name, b.item2.name];
  await b.send({ type: 'rename', ids: ['1', '2', '3', '4'] });
  assert.deepEqual([b.header.name, b.nav.name, b.item1.name, b.item2.name], first, 'second rename is idempotent');
  assert.equal(b.last('renamed').count, 4);
  assert.ok(b.last('layers').layers.every(l => l.restorable));
});

test('restore brings back the original names and clears the bookkeeping', async () => {
  const b = backend();
  await b.send({ type: 'rename', ids: ['1', '2', '3', '4'] });
  assert.equal(b.item1.name, 'div > div > div');
  await b.send({ type: 'restore', ids: ['1', '2', '3', '4'] });
  assert.deepEqual([b.header.name, b.nav.name, b.item1.name, b.item2.name], ['Frame 1', 'Frame 2', 'Card', 'Card']);
  assert.equal(b.last('restored').count, 4);
  assert.ok(b.last('layers').layers.every(l => !l.restorable));
});

test('a layer renamed by hand after HTMLayers is not restored over the user', async () => {
  const b = backend();
  await b.send({ type: 'rename', ids: ['1'] });
  b.header.name = 'My own name';
  await b.send({ type: 'restore', ids: ['1'] });
  assert.equal(b.header.name, 'My own name');
  assert.equal(b.last('restored').count, 0);
});

test('malformed messages are ignored', async () => {
  const b = backend();
  await b.fire({ type: 'set-options', opts: { separator: 1 } });
  await b.fire({ type: 'rename', ids: 'nope' });
  await b.fire({ type: 'set-tags', tags: 'nope' });
  await b.fire(null);
  assert.equal(b.messages.length, 0);
  assert.equal(b.store['ui-prefs'], undefined);
});

test('preferences are saved and applied on the next init', async () => {
  const b = backend();
  await b.fire({ type: 'set-locale', locale: 'es' });
  await b.fire({ type: 'set-locale', locale: 'xx' });
  assert.equal(b.store['ui-prefs'].locale, 'es');
  await b.send({ type: 'set-options', opts: { includeOriginalName: false, numberSiblings: true, separator: ' / ', pathMode: 'full' } });
  assert.equal(b.store['ui-prefs'].opts.separator, ' / ');
});
