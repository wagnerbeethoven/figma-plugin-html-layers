const test = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const esbuild = require('esbuild');
const bundle = esbuild.buildSync({ entryPoints: ['src/code.ts'], bundle: true, write: false, format: 'iife', target: 'es2018' }).outputFiles[0].text;

function makeNode(id, type, name, parent) {
  const data = {};
  const node = { id, type, name, parent, removed: false, visible: true, locked: false,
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
  const sizes = [];
  const store = {};
  const figma = {
    currentPage: { selection: [header] },
    showUI() {}, on() {}, closePlugin() {},
    ui: { postMessage: m => messages.push(m), resize: (width, height) => sizes.push({ width, height }) },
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
  return { sizes, nodes, header, nav, item1, item2, messages, store, send, fire, last };
}

test('init sends prefs and the selection tree', async () => {
  const b = backend();
  await b.send({ type: 'init' });
  const { layers } = b.last('layers');
  assert.deepEqual(JSON.parse(JSON.stringify(layers.map(l => [l.id, l.depth, l.defaultTag]))), [['1', 0, 'div'], ['2', 1, 'div'], ['3', 2, 'article'], ['4', 2, 'article']]);
  assert.ok(b.last('prefs'));
});

test('set-tags stores every pick, "auto" clears it, unknown tags are ignored', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'header' }, { id: '2', tag: 'div' }, { id: '3', tag: 'not-a-tag' }] });
  assert.equal(b.header.getPluginData('html_tag'), 'header');
  assert.equal(b.nav.getPluginData('html_tag'), 'div', 'an explicit pick survives even when it equals the suggestion');
  assert.equal(b.item1.getPluginData('html_tag'), '');
  assert.equal(b.last('layers').layers[0].storedTag, 'header');
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'auto' }] });
  assert.equal(b.header.getPluginData('html_tag'), '');
  assert.equal(b.last('layers').layers[0].storedTag, null);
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
  assert.equal(b.item1.name, 'div > div > article');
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

const opts = (extra = {}) => ({ includeOriginalName: false, numberSiblings: false, separator: ' > ', pathMode: 'full', maxDepth: 0, attributes: [], skipInstances: false, skipHidden: false, skipLocked: false, ...extra });

test('name rules change the suggestion, a hand-picked tag still wins, rules are saved', async () => {
  const b = backend();
  await b.send({ type: 'set-rules', rules: [{ pattern: 'frame 2', tag: 'section' }, { pattern: 'bad', tag: 'nope' }] }, 'layers');
  const nav = b.last('layers').layers.find(l => l.id === '2');
  assert.equal(nav.defaultTag, 'section');
  assert.equal(b.store['ui-prefs'].rules.length, 1);
  await b.send({ type: 'set-tags', tags: [{ id: '2', tag: 'nav' }] });
  const picked = b.last('layers').layers.find(l => l.id === '2');
  assert.equal(picked.storedTag, 'nav');
  assert.equal(picked.preview, 'div > nav');
});

test('layers carry semantic warnings and child flags', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '3', tag: 'li' }, { id: '4', tag: 'a' }] });
  const layers = b.last('layers').layers;
  assert.deepEqual(JSON.parse(JSON.stringify(layers.find(l => l.id === '3').issues)), ['li-outside-list']);
  assert.deepEqual(JSON.parse(JSON.stringify(layers.find(l => l.id === '4').issues)), ['empty-interactive']);
  assert.equal(layers.find(l => l.id === '1').hasChildren, true);
  assert.equal(layers.find(l => l.id === '4').hasChildren, false);
});

test('skip options leave hidden, locked and instance contents out of the list', async () => {
  const b = backend();
  b.item1.visible = false;
  b.item2.locked = true;
  await b.send({ type: 'set-options', opts: opts({ skipHidden: true }) });
  assert.deepEqual([...b.last('layers').layers.map(l => l.id)], ['1', '2', '4']);
  await b.send({ type: 'set-options', opts: opts({ skipHidden: true, skipLocked: true }) });
  assert.deepEqual([...b.last('layers').layers.map(l => l.id)], ['1', '2']);
  b.nav.type = 'INSTANCE';
  await b.send({ type: 'set-options', opts: opts({ skipInstances: true }) });
  const layers = b.last('layers').layers;
  assert.deepEqual([...layers.map(l => l.id)], ['1', '2']);
  assert.equal(layers[1].hasChildren, false);
});

test('maxDepth shortens the name written by rename', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'header' }, { id: '2', tag: 'nav' }, { id: '3', tag: 'a' }] });
  await b.send({ type: 'set-options', opts: opts({ maxDepth: 2 }) });
  await b.send({ type: 'rename', ids: ['3'] });
  assert.equal(b.item1.name, 'nav > a');
});

test('history lists renames newest first and restoring one layer removes it', async () => {
  const b = backend();
  await b.send({ type: 'rename', ids: ['1'], }, 'history');
  await b.send({ type: 'rename', ids: ['2'] }, 'history');
  const entries = () => JSON.parse(JSON.stringify(b.last('history').entries));
  assert.deepEqual(entries().map(e => [e.id, e.before]), [['2', 'Frame 2'], ['1', 'Frame 1']]);
  await b.send({ type: 'restore', ids: ['2'] }, 'history');
  assert.deepEqual(entries().map(e => e.id), ['1']);
  assert.equal(b.nav.name, 'Frame 2');
});

test('options saved by version 1.1 load with defaults for the new settings', async () => {
  const b = backend();
  b.store['ui-prefs'] = { locale: 'pt-BR', opts: { includeOriginalName: true, numberSiblings: false, separator: ' / ', pathMode: 'full' } };
  await b.send({ type: 'init' });
  const loaded = b.last('layers').opts;
  assert.equal(loaded.separator, ' / ');
  assert.equal(loaded.maxDepth, 0);
  assert.equal(loaded.skipHidden, false);
});

test('suggestions ignore names this plugin wrote, so renaming twice does not change the tags', async () => {
  const b = backend();
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'header' }] });
  const before = JSON.parse(JSON.stringify(b.last('layers').layers.map(l => [l.id, l.defaultTag])));
  await b.send({ type: 'rename', ids: ['1', '2', '3', '4'] });
  assert.equal(b.nav.name, 'header > div');
  const after = JSON.parse(JSON.stringify(b.last('layers').layers.map(l => [l.id, l.defaultTag])));
  assert.deepEqual(after, before);
});

test('each listed layer carries the reason for its suggested tag', async () => {
  const b = backend();
  await b.send({ type: 'init' });
  const reasons = JSON.parse(JSON.stringify(b.last('layers').layers.map(l => l.reason)));
  assert.ok(reasons.length > 0 && reasons.every(r => typeof r.code === 'string'));
});

test('attributes: set-attrs writes an annotation, shows in the name, and annotation text wins over the plugin copy', async () => {
  const b = backend();
  b.header.annotations = [{ label: 'Hero link\nplain note' }];
  await b.send({ type: 'set-options', opts: opts({ attributes: ['role', 'href'], pathMode: 'leaf' }) });
  await b.send({ type: 'set-tags', tags: [{ id: '1', tag: 'nav' }] });
  await b.send({ type: 'set-attrs', id: '1', attrs: { role: 'tablist', onclick: 'x' } });
  assert.equal(b.last('attrs-saved').annotated, true);
  assert.equal(b.header.annotations.length, 2, 'the designer\'s own note is left alone');
  assert.equal(b.header.annotations[0].label, 'Hero link\nplain note');
  assert.equal(b.header.annotations[1].label, 'role=tablist');
  assert.equal(b.header.getPluginData('html_attrs'), '');
  const layer = b.last('layers').layers[0];
  assert.deepEqual(JSON.parse(JSON.stringify(layer.attrs)), { role: 'tablist' });
  assert.equal(layer.preview, 'nav(role=tablist)');
  b.header.annotations = [{ label: 'role=banner' }];
  await b.send({ type: 'set-options', opts: opts({ attributes: ['role'], pathMode: 'leaf' }) });
  assert.equal(b.last('layers').layers[0].preview, 'nav(role=banner)');
  await b.send({ type: 'set-attrs', id: '1', attrs: {} });
  assert.equal(b.header.annotations.length, 0, 'an annotation that only held attributes is removed');
});

test('attributes: a layer that cannot hold annotations keeps them in plugin data', async () => {
  const b = backend();
  await b.send({ type: 'set-attrs', id: '2', attrs: { id: 'main-nav' } });
  assert.equal(b.last('attrs-saved').annotated, false);
  assert.deepEqual(JSON.parse(b.nav.getPluginData('html_attrs')), { id: 'main-nav' });
  assert.deepEqual(JSON.parse(JSON.stringify(b.last('layers').layers[1].attrs)), { id: 'main-nav' });
});

test('attributes: the plugin works out type and alt, and warns when an image has no usable alt', async () => {
  const b = backend();
  b.item1.name = 'Email field';
  b.item2.name = 'Rectangle 7';
  await b.send({ type: 'set-tags', tags: [{ id: '3', tag: 'input' }, { id: '4', tag: 'img' }] });
  await b.send({ type: 'set-options', opts: opts({ attributes: ['alt', 'type'], pathMode: 'leaf' }) });
  const layers = JSON.parse(JSON.stringify(b.last('layers').layers));
  assert.deepEqual(layers[2].autoAttrs, { type: 'email' });
  assert.equal(layers[2].preview, 'input(type=email)');
  assert.deepEqual(layers[3].autoAttrs, {});
  assert.deepEqual(layers[3].issues, ['img-without-alt']);
  await b.send({ type: 'set-attrs', id: '4', attrs: { alt: 'Product photo' } });
  assert.deepEqual(JSON.parse(JSON.stringify(b.last('layers').layers[3].issues)), []);
});

test('the welcome strip is remembered: set-onboarded is saved and sent back with the prefs', async () => {
  const b = backend();
  await b.send({ type: 'init' });
  assert.equal(b.last('prefs').prefs.onboarded, undefined);
  await b.fire({ type: 'set-onboarded' });
  assert.equal(b.store['ui-prefs'].onboarded, true);
  const next = backend();
  next.store['ui-prefs'] = { onboarded: true };
  await next.send({ type: 'init' });
  assert.equal(next.last('prefs').prefs.onboarded, true);
});

test('resize-window switches between the default and the maximized size', async () => {
  const b = backend();
  await b.fire({ type: 'resize-window', mode: 'maximized' });
  await b.fire({ type: 'resize-window', mode: 'default' });
  assert.deepEqual(b.sizes, [{ width: 920, height: 900 }, { width: 560, height: 620 }]);
});

test('the options panel state is remembered; a non-boolean is ignored', async () => {
  const b = backend();
  await b.fire({ type: 'set-options-open', open: false });
  await b.fire({ type: 'set-options-open', open: 'no' });
  assert.equal(b.store['ui-prefs'].optionsOpen, false);
  const next = backend();
  next.store['ui-prefs'] = { optionsOpen: false };
  await next.send({ type: 'init' });
  assert.equal(next.last('prefs').prefs.optionsOpen, false);
});

test('attributes: clearing keeps an annotation that has design properties', async () => {
  const b = backend();
  b.header.annotations = [{ label: 'role=banner', properties: [{ type: 'width' }] }];
  await b.send({ type: 'set-attrs', id: '1', attrs: {} });
  assert.equal(b.header.annotations.length, 1);
  assert.deepEqual(JSON.parse(JSON.stringify(b.header.annotations[0])), { properties: [{ type: 'width' }] });
});

test('attributes: lines in a markdown annotation are rewritten in place, so clearing really clears', async () => {
  const b = backend();
  b.header.annotations = [{ labelMarkdown: '**Note**\n- role=banner' }];
  await b.send({ type: 'set-attrs', id: '1', attrs: { role: 'navigation' } });
  assert.equal(b.header.annotations.length, 1);
  assert.equal(b.header.annotations[0].labelMarkdown, '**Note**\nrole=navigation');
  await b.send({ type: 'set-attrs', id: '1', attrs: {} });
  assert.equal(b.header.annotations[0].labelMarkdown, '**Note**');
  assert.deepEqual(JSON.parse(JSON.stringify(b.last('layers').layers[0].attrs)), {});
});

test('attributes: when the annotation cannot be written, the plugin copy wins over the old annotation value', async () => {
  const b = backend();
  b.header.annotations = [{ label: 'role=old' }];
  Object.defineProperty(b.header, 'annotations', { get() { return [{ label: 'role=old' }]; }, set() { throw new Error('read only'); } });
  await b.send({ type: 'set-attrs', id: '1', attrs: { role: 'new' } });
  assert.equal(b.last('attrs-saved').annotated, false);
  assert.equal(b.last('layers').layers[0].attrs.role, 'new');
});

test('a text layer with only part of its text linked is not suggested as a link', async () => {
  const b = backend();
  const mixed = Symbol('mixed');
  const text = (id, linkResult) => ({ id, type: 'TEXT', name: 'Heading copy', parent: b.header, removed: false, visible: true, locked: false,
    characters: 'Some words here', fontSize: 14, fontName: { family: 'Inter', style: 'Regular' },
    getRangeHyperlink: () => linkResult, getPluginData: () => '', setPluginData() {} });
  const partial = text('10', mixed), full = text('11', { type: 'URL', value: 'https://x.com' });
  b.header.children.push(partial, full);
  b.nodes[10] = partial; b.nodes[11] = full;
  await b.send({ type: 'init' });
  const tags = Object.fromEntries(b.last('layers').layers.map(l => [l.id, l.defaultTag]));
  assert.equal(tags['10'], 'span');
  assert.equal(tags['11'], 'a');
});
