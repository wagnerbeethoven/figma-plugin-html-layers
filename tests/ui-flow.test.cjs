const test = require('node:test'), assert = require('node:assert/strict'), fs = require('node:fs'), esbuild = require('esbuild');
const { Window } = require('happy-dom');

// The real UI bundle in a real (happy-dom) document, with the plugin side replaced by a message log.
const bundleSource = esbuild.buildSync({ entryPoints: ['src/ui.ts'], bundle: true, write: false, format: 'iife', define: { PLUGIN_VERSION: '"test"', PLUGIN_BUILD_DATE: '"2026-01-01"' } }).outputFiles[0].text;
const template = fs.readFileSync('src/ui.html', 'utf8');
const bodyHtml = template.slice(template.indexOf('<body'), template.indexOf('</body>')).replace(/<body[^>]*>/, '');

function fixture({ language = 'en' } = {}) {
  const window = new Window({ url: 'https://localhost/' });
  const document = window.document;
  document.body.innerHTML = bodyHtml;
  Object.defineProperty(window.navigator, 'language', { value: language });
  const sent = [], timers = new Map();
  let timerId = 0;
  Object.defineProperty(window, 'parent', { value: { postMessage: ({ pluginMessage }) => sent.push(pluginMessage) } });
  window.setTimeout = (fn, ms) => { timers.set(++timerId, { fn, ms }); return timerId; };
  window.clearTimeout = id => { timers.delete(id); };
  window.requestAnimationFrame = fn => { fn(); return 1; };
  window.eval(bundleSource);
  const get = id => document.getElementById(id);
  const rows = () => Array.from(document.querySelectorAll('.layer-row'));
  return {
    window, document, sent, get, rows,
    receive: pluginMessage => window.dispatchEvent(new window.MessageEvent('message', { data: { pluginMessage } })),
    fire(el, type, init) { el.dispatchEvent(new window.Event(type, { bubbles: true, ...init })); },
    key(key, init = {}, target = document.body) { target.dispatchEvent(new window.KeyboardEvent('keydown', { key, bubbles: true, cancelable: true, ...init })); },
    flush(ms) { for (const [id, t] of [...timers]) if (t.ms === ms) { timers.delete(id); t.fn(); } },
    last: type => sent.filter(m => m.type === type).at(-1),
  };
}

const OPTS = { includeOriginalName: false, numberSiblings: false, separator: ' > ', pathMode: 'full', maxDepth: 0, attributes: [], skipInstances: false, skipHidden: false, skipLocked: false };
const layer = (id, name, o = {}) => ({ id, name, type: 'FRAME', depth: 0, storedTag: null, defaultTag: 'div', preview: name.toLowerCase(), restorable: false, hasChildren: false, issues: [], attrs: {}, autoAttrs: {}, ...o });
const sample = () => [
  layer('1', 'Header', { storedTag: 'header', preview: 'header', hasChildren: true }),
  layer('2', 'Nav', { depth: 1, defaultTag: 'nav', preview: 'header > nav', hasChildren: true }),
  layer('3', 'Link', { depth: 2, storedTag: 'a', preview: 'header > nav > a', issues: ['empty-interactive'] }),
  layer('4', 'Footer', { defaultTag: 'footer', preview: 'footer' }),
];
function open(layers = sample(), language) {
  const ui = fixture({ language });
  ui.receive({ type: 'layers', layers, opts: OPTS, truncated: false });
  return ui;
}

test('startup asks the plugin for its state and shows the empty message', () => {
  const ui = fixture();
  assert.equal(ui.sent[0].type, 'init');
  assert.match(ui.get('emptyState').textContent, /Select layers in Figma/);
  assert.equal(ui.get('btnRename').disabled, true);
});

test('layers render as rows with the tag, preview and warning marker', () => {
  const ui = open();
  assert.equal(ui.rows().length, 4);
  assert.equal(ui.rows()[2].querySelector('.tag-select').value, 'a');
  assert.equal(ui.rows()[1].querySelector('.tag-select').value, 'auto');
  assert.ok(ui.rows()[1].querySelector('.tag-select').classList.contains('tag-auto'));
  assert.equal(ui.rows()[2].querySelector('.preview-path').textContent, 'header > nav > a');
  assert.equal(ui.rows()[2].querySelectorAll('.issue').length, 1);
  assert.match(ui.rows()[2].querySelector('.issue').getAttribute('title'), /without any text/);
  assert.match(ui.get('countBadge').textContent, /4 layers · 1 warning · 4 to rename/);
  assert.equal(ui.get('btnRename').textContent, 'Rename all (4)');
});

test('picking a tag sends it, "Auto" clears it, and the row updates at once', () => {
  const ui = open();
  const select = ui.rows()[3].querySelector('.tag-select');
  select.value = 'aside';
  ui.fire(select, 'change');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-tags'))), { type: 'set-tags', tags: [{ id: '4', tag: 'aside' }] });
  assert.equal(ui.rows()[3].querySelector('.tag-select').value, 'aside');
  assert.ok(!ui.rows()[3].querySelector('.tag-select').classList.contains('tag-auto'));
  const again = ui.rows()[3].querySelector('.tag-select');
  again.value = 'auto';
  ui.fire(again, 'change');
  assert.equal(ui.last('set-tags').tags[0].tag, 'auto');
  assert.ok(ui.rows()[3].querySelector('.tag-select').classList.contains('tag-auto'));
});

test('checking rows shows the bulk bar; bulk apply and rename use only the checked rows', () => {
  const ui = open();
  for (const i of [0, 3]) { const box = ui.rows()[i].querySelector('.row-check'); box.checked = true; ui.fire(box, 'change'); }
  assert.ok(ui.get('bulkBar').classList.contains('visible'));
  assert.equal(ui.get('bulkCount').textContent, '2 selected');
  assert.equal(ui.get('btnRename').textContent, 'Rename selected (2)');
  assert.equal(ui.get('checkAll').indeterminate, true);
  ui.get('bulkTagSelect').value = 'section';
  ui.fire(ui.get('btnBulkApply'), 'click');
  assert.deepEqual([...ui.last('set-tags').tags.map(t => t.id)], ['1', '4']);
  ui.get('btnRename').dispatchEvent(new ui.window.Event('click'));
  assert.deepEqual([...ui.last('rename').ids], ['1', '4']);
  assert.equal(ui.get('btnRename').disabled, true);
  ui.receive({ type: 'layers', layers: sample(), opts: OPTS, truncated: false });
  assert.equal(ui.get('btnRename').disabled, false);
});

test('the select-all box and Deselect act on the rows shown', () => {
  const ui = open();
  ui.get('checkAll').checked = true;
  ui.fire(ui.get('checkAll'), 'change');
  assert.equal(ui.rows().every(r => r.querySelector('.row-check').checked), true);
  ui.fire(ui.get('btnDeselectAll'), 'click');
  assert.equal(ui.rows().some(r => r.querySelector('.row-check').checked), false);
  assert.ok(!ui.get('bulkBar').classList.contains('visible'));
});

test('search filters by name, tag and path, and Rename then covers only the results', () => {
  const ui = open();
  ui.get('searchInput').value = 'nav';
  ui.fire(ui.get('searchInput'), 'input');
  ui.flush(120);
  assert.deepEqual(ui.rows().map(r => r.dataset.id), ['2', '3']);
  assert.match(ui.get('countBadge').textContent, /2 of 4 layers/);
  assert.equal(ui.get('btnRename').textContent, 'Rename all (2)');
  ui.get('btnRename').dispatchEvent(new ui.window.Event('click'));
  assert.deepEqual([...ui.last('rename').ids], ['2', '3']);
  ui.get('searchInput').value = 'zzz';
  ui.fire(ui.get('searchInput'), 'input');
  ui.flush(120);
  assert.equal(ui.rows().length, 0);
  assert.match(ui.get('emptyState').textContent, /No layers match/);
  assert.equal(ui.get('btnRename').disabled, true);
});

test('collapsing a layer hides everything below it without changing what Rename covers', () => {
  const ui = open();
  ui.rows()[0].querySelector('.chevron').dispatchEvent(new ui.window.Event('click', { bubbles: true }));
  assert.deepEqual(ui.rows().map(r => r.dataset.id), ['1', '4']);
  assert.equal(ui.rows()[0].querySelector('.chevron').getAttribute('aria-expanded'), 'false');
  assert.equal(ui.get('btnRename').textContent, 'Rename all (4)');
  ui.rows()[0].querySelector('.chevron').dispatchEvent(new ui.window.Event('click', { bubbles: true }));
  assert.equal(ui.rows().length, 4);
});

test('2000 layers render only the rows near the viewport', () => {
  const layers = Array.from({ length: 2000 }, (_, i) => layer(String(i), `Layer ${i}`));
  const ui = open(layers);
  assert.ok(ui.rows().length > 0 && ui.rows().length < 60, `rendered ${ui.rows().length}`);
  assert.equal(ui.get('listSpacer').style.height, '56000px');
  assert.equal(ui.get('btnRename').textContent, 'Rename all (2000)');
});

test('keyboard: Ctrl+A selects the rows shown, Esc clears, Enter renames', () => {
  const ui = open();
  ui.key('a', { ctrlKey: true });
  assert.equal(ui.get('bulkCount').textContent, '4 selected');
  ui.key('Escape');
  assert.ok(!ui.get('bulkBar').classList.contains('visible'));
  ui.key('Enter');
  assert.deepEqual([...ui.last('rename').ids], ['1', '2', '3', '4']);
  ui.key('Enter', {}, ui.get('searchInput'));
  assert.equal(ui.sent.filter(m => m.type === 'rename').length, 1, 'typing in a field never renames');
});

test('options send the full set and dim the separator and levels in item-only mode', () => {
  const ui = open();
  ui.get('optMaxDepth').value = '2';
  ui.get('optSkipHidden').checked = true;
  ui.fire(ui.get('optMaxDepth'), 'change');
  const sent = JSON.parse(JSON.stringify(ui.last('set-options').opts));
  assert.deepEqual(sent, { ...OPTS, maxDepth: 2, skipHidden: true });
  ui.get('optPathMode').value = 'leaf';
  ui.fire(ui.get('optPathMode'), 'change');
  assert.ok(ui.get('separatorItem').classList.contains('disabled'));
  assert.ok(ui.get('depthItem').classList.contains('disabled'));
});

test('rules: add, replace by pattern and remove, each sent to the plugin', () => {
  const ui = open();
  const add = (pattern, tag) => { ui.get('rulePattern').value = pattern; ui.get('ruleTag').value = tag; ui.get('ruleForm').dispatchEvent(new ui.window.Event('submit', { bubbles: true, cancelable: true })); };
  add('  Card ', 'article');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-rules').rules)), [{ pattern: 'card', tag: 'article' }]);
  add('card', 'section');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-rules').rules)), [{ pattern: 'card', tag: 'section' }]);
  assert.match(ui.get('ruleList').textContent, /card/);
  ui.get('ruleList').querySelector('button').dispatchEvent(new ui.window.Event('click', { bubbles: true }));
  assert.deepEqual([...ui.last('set-rules').rules], []);
  assert.match(ui.get('ruleList').textContent, /No rules yet/);
});

test('history lists the session renames and restores one layer', () => {
  const ui = open();
  ui.receive({ type: 'history', entries: [{ id: '2', before: 'Frame 2', after: 'header > nav' }] });
  assert.match(ui.get('historyList').textContent, /Frame 2 → header > nav/);
  ui.get('historyList').querySelector('button').dispatchEvent(new ui.window.Event('click', { bubbles: true }));
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('restore'))), { type: 'restore', ids: ['2'] });
  ui.receive({ type: 'history', entries: [] });
  assert.match(ui.get('historyList').textContent, /Nothing renamed yet/);
});

test('saved language and rules arrive with the prefs; the language switch is sent and translates', () => {
  const ui = open();
  ui.receive({ type: 'prefs', prefs: { locale: 'pt-BR', rules: [{ pattern: 'hero', tag: 'section' }] } });
  assert.equal(ui.get('btnRename').textContent, 'Renomear tudo (4)');
  assert.match(ui.get('ruleList').textContent, /hero/);
  ui.get('langSelect').value = 'es';
  ui.fire(ui.get('langSelect'), 'change');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-locale'))), { type: 'set-locale', locale: 'es' });
  assert.equal(ui.get('btnRename').textContent, 'Renombrar todo (4)');
  assert.equal(ui.window.document.documentElement.lang, 'es');
});

test('a bad message from outside is ignored', () => {
  const ui = open();
  ui.receive({ type: 'layers', layers: 'nope', opts: OPTS });
  ui.receive(null);
  assert.equal(ui.rows().length, 4);
});

test('the footer counts how many layers the rename would change', () => {
  const ui = open([layer('1', 'Header', { preview: 'header' }), layer('2', 'header', { preview: 'header' }), layer('3', 'Nav', { preview: 'header > nav' })]);
  assert.match(ui.get('countBadge').textContent, /3 layers · 2 to rename/);
});

test('HTML export shows the nested skeleton of the rows in scope and copies it', () => {
  const ui = open([
    layer('1', 'Header', { storedTag: 'header', hasChildren: true }),
    layer('2', 'Title', { depth: 1, type: 'TEXT', defaultTag: 'h1', text: 'Hello' }),
    layer('3', 'Footer', { defaultTag: 'footer' }),
  ]);
  ui.get('btnExport').dispatchEvent(new ui.window.Event('click'));
  assert.equal(ui.get('exportCode').value, '<header>\n  <h1>Hello</h1>\n</header>\n<footer></footer>');
  assert.ok(ui.get('exportOverlay').classList.contains('open'));
  let copied = 0;
  ui.document.execCommand = () => { copied++; return true; };
  ui.get('btnCopyExport').dispatchEvent(new ui.window.Event('click'));
  assert.equal(copied, 1);
  assert.match(ui.get('toast').textContent, /HTML copied/);
  ui.get('btnCloseExport').dispatchEvent(new ui.window.Event('click'));
  ui.get('searchInput').value = 'footer';
  ui.fire(ui.get('searchInput'), 'input');
  ui.flush(120);
  ui.get('btnExport').dispatchEvent(new ui.window.Event('click'));
  assert.equal(ui.get('exportCode').value, '<footer></footer>');
});

test('scrolling the list renders the rows at the new position', () => {
  const ui = open(Array.from({ length: 500 }, (_, i) => layer(String(i), `Layer ${i}`)));
  const list = ui.get('layerList');
  Object.defineProperty(list, 'clientHeight', { value: 280, configurable: true });
  list.scrollTop = 28 * 300;
  list.dispatchEvent(new ui.window.Event('scroll'));
  const ids = ui.rows().map(r => Number(r.dataset.id));
  assert.ok(Math.min(...ids) > 250 && Math.min(...ids) <= 300, `first row ${Math.min(...ids)}`);
  assert.ok(Math.max(...ids) >= 310 && Math.max(...ids) < 340, `last row ${Math.max(...ids)}`);
  assert.equal(ui.rows().length, ids.length);
  assert.ok(!ids.includes(0));
});

test('the tag dropdown explains the suggestion', () => {
  const ui = open([layer('1', 'Botão', { defaultTag: 'button', reason: { code: 'name', detail: 'botao' } })]);
  assert.equal(ui.rows()[0].querySelector('.tag-select').getAttribute('title'), 'Auto · button: name contains “botao”');
  ui.receive({ type: 'prefs', prefs: { locale: 'pt-BR' } });
  assert.equal(ui.rows()[0].querySelector('.tag-select').getAttribute('title'), 'Auto · button: o nome contém “botao”');
});

test('correcting two layers of the same kind offers a rule; Create saves it, Not now hides it', () => {
  const ui = open([
    layer('1', 'Chip 1', { defaultTag: 'span' }), layer('2', 'Chip 2', { defaultTag: 'span' }), layer('3', 'Pill 1', { defaultTag: 'span' }), layer('4', 'Pill 2', { defaultTag: 'span' }),
  ]);
  const choose = (i, tag) => { const s = ui.rows()[i].querySelector('.tag-select'); s.value = tag; ui.fire(s, 'change'); };
  choose(0, 'div');
  assert.equal(ui.get('ruleHint').hidden, true);
  choose(1, 'div');
  assert.equal(ui.get('ruleHint').hidden, false);
  assert.match(ui.get('ruleHintText').textContent, /“chip” to div on 2 layers/);
  ui.fire(ui.get('btnHintCreate'), 'click');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-rules').rules)), [{ pattern: 'chip', tag: 'div' }]);
  assert.equal(ui.get('ruleHint').hidden, true);
  assert.match(ui.get('ruleList').textContent, /chip/);
  choose(2, 'div'); choose(3, 'div');
  assert.equal(ui.get('ruleHint').hidden, false);
  ui.fire(ui.get('btnHintDismiss'), 'click');
  assert.equal(ui.get('ruleHint').hidden, true);
  assert.equal(ui.sent.filter(m => m.type === 'set-rules').length, 1);
});

test('the Attributes dialog chooses which attributes go into names', () => {
  const ui = open();
  assert.equal(ui.get('attrSummary').textContent, 'none');
  ui.get('btnAttributes').dispatchEvent(new ui.window.Event('click'));
  assert.ok(ui.get('attributesOverlay').classList.contains('open'));
  const boxes = ui.document.querySelectorAll('#attrChoices input');
  assert.equal(boxes.length, 8);
  for (const box of boxes) if (box.value === 'href' || box.value === 'role') { box.checked = true; }
  ui.fire(ui.get('attrChoices'), 'change');
  assert.deepEqual([...ui.last('set-options').opts.attributes], ['href', 'role']);
  assert.equal(ui.get('attrSummary').textContent, 'href, role');
});

test('the @ button edits one layer: fields show the values, grey hints show what the plugin knows, Save sends them', () => {
  const ui = open([layer('1', 'Link', { defaultTag: 'a', attrs: { role: 'button' }, autoAttrs: { href: '/home' } }), layer('2', 'Other')]);
  assert.ok(ui.rows()[0].querySelector('.attr-btn').classList.contains('has'));
  assert.ok(!ui.rows()[1].querySelector('.attr-btn').classList.contains('has'));
  ui.rows()[0].querySelector('.attr-btn').dispatchEvent(new ui.window.Event('click', { bubbles: true }));
  assert.ok(ui.get('layerAttrsOverlay').classList.contains('open'));
  assert.match(ui.get('layerAttrsTitle').textContent, /Attributes of “Link”/);
  assert.equal(ui.get('attr-role').value, 'button');
  assert.equal(ui.get('attr-href').value, '');
  assert.equal(ui.get('attr-href').placeholder, '/home');
  ui.get('attr-alt').value = '  A   photo ';
  ui.get('attr-role').value = '';
  ui.fire(ui.get('btnLayerAttrsSave'), 'click');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-attrs'))), { type: 'set-attrs', id: '1', attrs: { alt: 'A photo' } });
  assert.ok(!ui.get('layerAttrsOverlay').classList.contains('open'));
  ui.receive({ type: 'attrs-saved', annotated: true });
  assert.match(ui.get('toast').textContent, /saved in the layer’s annotation/);
  ui.receive({ type: 'attrs-saved', annotated: false });
  assert.match(ui.get('toast').textContent, /cannot hold an annotation/);
});

test('HTML export carries the layer attributes', () => {
  const ui = open([layer('1', 'Link', { defaultTag: 'a', text: 'Home', attrs: { role: 'button' }, autoAttrs: { href: '/home' } })]);
  ui.get('btnExport').dispatchEvent(new ui.window.Event('click'));
  assert.equal(ui.get('exportCode').value, '<a href="/home" role="button">Home</a>');
});

test('the welcome strip shows on a first run, is dismissed once and stays away', () => {
  const ui = fixture();
  assert.equal(ui.get('onboarding').hidden, true, 'hidden until the plugin says whether this is a first run');
  ui.receive({ type: 'prefs', prefs: {} });
  assert.equal(ui.get('onboarding').hidden, false);
  assert.match(ui.get('onboarding').textContent, /Welcome to HTMLayers/);
  ui.fire(ui.get('btnOnboardingDone'), 'click');
  assert.equal(ui.get('onboarding').hidden, true);
  assert.equal(ui.sent.filter(m => m.type === 'set-onboarded').length, 1);
  const again = fixture();
  again.receive({ type: 'prefs', prefs: { onboarded: true } });
  assert.equal(again.get('onboarding').hidden, true);
});

test('"More help" dismisses the strip and opens About', () => {
  const ui = fixture();
  ui.receive({ type: 'prefs', prefs: {} });
  ui.fire(ui.get('btnOnboardingMore'), 'click');
  assert.equal(ui.get('onboarding').hidden, true);
  assert.ok(ui.get('aboutOverlay').classList.contains('open'));
  assert.equal(ui.last('set-onboarded').type, 'set-onboarded');
});

test('About can bring the welcome strip back after it was dismissed', () => {
  const ui = fixture();
  ui.receive({ type: 'prefs', prefs: { onboarded: true } });
  assert.equal(ui.get('onboarding').hidden, true);
  ui.get('btnAbout').dispatchEvent(new ui.window.Event('click'));
  ui.fire(ui.get('btnShowWelcome'), 'click');
  assert.equal(ui.get('onboarding').hidden, false);
  assert.ok(!ui.get('aboutOverlay').classList.contains('open'));
});

test('the header menu holds Rules, HTML, History and About, opens the dialog and closes itself', () => {
  const ui = open();
  const menu = ui.get('menuPopover');
  assert.equal(menu.hidden, true);
  assert.equal(ui.get('btnMenu').getAttribute('aria-expanded'), 'false');
  ui.fire(ui.get('btnMenu'), 'click');
  assert.equal(menu.hidden, false);
  assert.equal(ui.get('btnMenu').getAttribute('aria-expanded'), 'true');
  assert.deepEqual([...menu.querySelectorAll('[role=menuitem]')].map(b => b.id), ['btnRules', 'btnExport', 'btnHistory', 'btnWelcome', 'btnAbout']);
  ui.fire(ui.get('btnRules'), 'click');
  assert.equal(menu.hidden, true);
  assert.ok(ui.get('rulesOverlay').classList.contains('open'));
});

test('the menu closes on Esc and on a click outside, and Esc does not clear the selection behind it', () => {
  const ui = open();
  const box = ui.rows()[0].querySelector('.row-check'); box.checked = true; ui.fire(box, 'change');
  ui.fire(ui.get('btnMenu'), 'click');
  ui.key('Escape');
  assert.equal(ui.get('menuPopover').hidden, true);
  assert.ok(ui.get('bulkBar').classList.contains('visible'), 'the first Esc only closes the menu');
  ui.fire(ui.get('btnMenu'), 'click');
  ui.fire(ui.document.body, 'click');
  assert.equal(ui.get('menuPopover').hidden, true);
});

test('Maximize asks the plugin for the big window and the button turns into Restore size', () => {
  const ui = open();
  assert.equal(ui.get('btnWindow').textContent, 'Maximize');
  ui.fire(ui.get('btnWindow'), 'click');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('resize-window'))), { type: 'resize-window', mode: 'maximized' });
  assert.equal(ui.get('btnWindow').textContent, 'Restore size');
  ui.fire(ui.get('btnWindow'), 'click');
  assert.equal(ui.last('resize-window').mode, 'default');
  assert.equal(ui.get('btnWindow').textContent, 'Maximize');
  ui.receive({ type: 'prefs', prefs: { locale: 'pt-BR' } });
  assert.equal(ui.get('btnWindow').textContent, 'Maximizar');
});

test('the Options panel collapses, tells the plugin, and restores from the saved state', () => {
  const ui = open();
  assert.equal(ui.get('toolbarBody').hidden, false);
  ui.fire(ui.get('btnOptions'), 'click');
  assert.equal(ui.get('toolbarBody').hidden, true);
  assert.equal(ui.get('btnOptions').getAttribute('aria-expanded'), 'false');
  assert.deepEqual(JSON.parse(JSON.stringify(ui.last('set-options-open'))), { type: 'set-options-open', open: false });
  const again = fixture();
  again.receive({ type: 'prefs', prefs: { optionsOpen: false } });
  assert.equal(again.get('toolbarBody').hidden, true);
  again.receive({ type: 'prefs', prefs: { optionsOpen: true } });
  assert.equal(again.get('toolbarBody').hidden, false);
});

test('Menu → Welcome tips shows the welcome strip again', () => {
  const ui = fixture();
  ui.receive({ type: 'prefs', prefs: { onboarded: true } });
  ui.fire(ui.get('btnMenu'), 'click');
  ui.fire(ui.get('btnWelcome'), 'click');
  assert.equal(ui.get('onboarding').hidden, false);
  assert.equal(ui.get('menuPopover').hidden, true);
});

test('changing another option keeps the chosen attributes', () => {
  const ui = open();
  ui.get('btnAttributes').dispatchEvent(new ui.window.Event('click'));
  for (const box of ui.document.querySelectorAll('#attrChoices input')) if (box.value === 'alt') box.checked = true;
  ui.fire(ui.get('attrChoices'), 'change');
  ui.get('optNumberSiblings').checked = true;
  ui.fire(ui.get('optNumberSiblings'), 'change');
  assert.deepEqual([...ui.last('set-options').opts.attributes], ['alt']);
  assert.equal(ui.last('set-options').opts.numberSiblings, true);
  assert.equal(ui.get('attrSummary').textContent, 'alt');
});

test('tabbing out of the open menu closes it', () => {
  const ui = open();
  ui.fire(ui.get('btnMenu'), 'click');
  assert.equal(ui.get('menuPopover').hidden, false);
  const ev = new ui.window.FocusEvent('focusout', { bubbles: true, relatedTarget: ui.get('searchInput') });
  ui.get('btnRules').dispatchEvent(ev);
  assert.equal(ui.get('menuPopover').hidden, true);
});
