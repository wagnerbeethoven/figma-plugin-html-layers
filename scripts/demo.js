// Regenerates assets/img/demo.gif: the real UI and the real backend, driven on a scripted fake Figma document,
// captured with headless Chrome and joined with Pillow. Needs Chrome (CHROME=path to override) and Python with Pillow.
//   npm run demo
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const esbuild = require("esbuild");

const root = path.join(__dirname, "..");
const work = fs.mkdtempSync(path.join(os.tmpdir(), "htmlayers-demo-"));
const OUT = path.join(root, "assets", "img", "demo.gif");

const chrome = [process.env.CHROME, "C:/Program Files/Google/Chrome/Application/chrome.exe", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", "/usr/bin/google-chrome", "/usr/bin/chromium"]
  .find((candidate) => candidate && fs.existsSync(candidate));
if (!chrome) { console.error("Chrome not found. Set CHROME to its path."); process.exit(1); }

const build = spawnSync(process.execPath, [path.join(root, "build.js")], { cwd: root, stdio: "inherit" });
if (build.status !== 0) process.exit(build.status ?? 1);

const backend = esbuild.buildSync({ entryPoints: [path.join(root, "src/code.ts")], bundle: true, write: false, format: "iife", target: "es2018" }).outputFiles[0].text.split("</script>").join("<\\/script>");
const ui = fs.readFileSync(path.join(root, "dist/ui.html"), "utf8");

const THEME = "<style>:root{--figma-color-bg:#fff;--figma-color-bg-secondary:#f5f5f5;--figma-color-text:#1a1a1a;--figma-color-text-secondary:#666;--figma-color-border:#e5e5e5}</style>";
const LANG = "<script>Object.defineProperty(navigator,'language',{get:()=>'en-US'});</script>";

// A small page: header, hero with text and a button, a list of cards.
const FAKE = `<script>
(function () {
  let n = 0;
  function mk(type, name, parent, extra) {
    const data = {};
    const node = Object.assign({ id: String(++n), type, name, parent, removed: false, visible: true, locked: false,
      getPluginData: k => data[k] || '', setPluginData: (k, v) => { data[k] = v; } }, extra || {});
    if (parent) (parent.children = parent.children || []).push(node);
    return node;
  }
  const text = (name, parent, size, chars) => mk('TEXT', name, parent, { characters: chars, fontSize: size });
  const page = { id: '0:0', type: 'PAGE', name: 'Page', parent: null, children: [] };
  const root = mk('FRAME', 'Frame 47', page);
  const bar = mk('FRAME', 'Top Bar', root);
  mk('RECTANGLE', 'Logo', bar, { fills: [{ type: 'IMAGE', visible: true }] });
  const items = mk('FRAME', 'Items', bar);
  for (let i = 1; i <= 3; i++) mk('FRAME', 'Item ' + i, items);
  const hero = mk('FRAME', 'Hero', root);
  text('Welcome', hero, 48, 'Design to code, faster');
  text('Tagline', hero, 40, 'Rename layers in one click');
  text('Description', hero, 16, 'Give every layer a semantic HTML name so developers get a structure they can read.');
  const cta = mk('FRAME', 'CTA button', hero);
  text('Get started', cta, 14, 'Get started');
  const cards = mk('FRAME', 'Cards', root);
  for (let i = 1; i <= 3; i++) mk('FRAME', 'Card ' + i, cards);
  const byId = {}; (function walk(x) { byId[x.id] = x; (x.children || []).forEach(walk); })(root);
  const store = { 'ui-prefs': { onboarded: true } };
  window.figma = {
    currentPage: { selection: [root] }, showUI() {}, on() {}, closePlugin() {},
    ui: { postMessage: m => window.postMessage({ pluginMessage: m }, '*'), resize() {} },
    clientStorage: { getAsync: async k => store[k], setAsync: async (k, v) => { store[k] = v; } },
    getNodeByIdAsync: async id => byId[id] || null,
  };
  window.__html__ = '';
})();
</script>`;
const TO_BACKEND = ["init", "set-options", "set-locale", "set-rules", "set-tags", "set-attrs", "set-onboarded", "set-options-open", "resize-window", "rename", "restore", "close"];
const BRIDGE = `<script>window.addEventListener('message', e => { const m = e.data && e.data.pluginMessage; if (m && ${JSON.stringify(TO_BACKEND)}.includes(m.type)) figma.ui.onmessage(m); });</script>`;

// Each step runs after the previous ones; frame k is the page after steps 0..k.
const STEPS = `
const sleep = ms => new Promise(r => setTimeout(r, ms));
const $ = id => document.getElementById(id);
const rowOf = name => [...document.querySelectorAll('.layer-row')].find(r => r.querySelector('.layer-name').textContent === name);
const fire = (el, t) => el.dispatchEvent(new Event(t, { bubbles: true }));
const pick = (name, value) => { const s = rowOf(name).querySelector('.tag-select'); s.value = value; fire(s, 'change'); };
const STEPS = [
  async () => {},
  async () => { pick('Tagline', 'h2'); },
  async () => { pick('Frame 47', 'main'); await sleep(40); pick('Hero', 'section'); },
  async () => { $('btnAttributes').click(); await sleep(40); for (const b of document.querySelectorAll('#attrChoices input')) if (b.value === 'alt') b.checked = true; fire($('attrChoices'), 'change'); },
  async () => { $('btnCloseAttributes').click(); await sleep(30); $('optNumberSiblings').checked = true; fire($('optNumberSiblings'), 'change'); $('optMaxDepth').value = '3'; fire($('optMaxDepth'), 'change'); },
  async () => { $('btnExport').click(); },
  async () => { $('btnCloseExport').click(); await sleep(30); $('btnRename').click(); },
  async () => { $('btnHistory').click(); },
  async () => { $('btnCloseHistory').click(); await sleep(30); $('btnRestore').click(); },
  async () => { $('searchInput').value = 'card'; fire($('searchInput'), 'input'); },
];
`;
const CAPTIONS = [
  "HTMLayers suggests a tag for every layer and warns about two h1",
  "Fix it: pick h2 for the tagline and the warning is gone",
  "Set any tag by hand: main for the page, section for the hero",
  "Choose attributes: alt now goes into the names of images",
  "Number siblings and keep only the last 3 levels of the path",
  "Copy the layers as an HTML skeleton",
  "Rename: every layer gets its semantic path in one click",
  "History lists every rename of the session",
  "Restore names brings the originals back",
  "Search to work on a subset: Rename covers only the results",
];

const driver = (upTo) => `<script>${STEPS}
(async () => { await sleep(200); for (let i = 0; i <= ${upTo}; i++) { await STEPS[i](); await sleep(i === ${upTo} ? 60 : 160); } })();
</script>`;

for (let k = 0; k < CAPTIONS.length; k++) {
  const html = ui.replace("<head>", "<head>" + LANG + THEME + FAKE + "<script>" + backend + "</script>" + BRIDGE).replace("</body>", driver(k) + "</body>");
  const page = path.join(work, `frame${k}.html`);
  fs.writeFileSync(page, html);
  const shot = spawnSync(chrome, ["--headless=new", "--disable-gpu", "--lang=en-US", "--window-size=560,740", "--virtual-time-budget=2500",
    `--screenshot=${path.join(work, `f${k}.png`)}`, "file:///" + page.replace(/\\/g, "/")], { stdio: "ignore" });
  if (shot.status !== 0 || !fs.existsSync(path.join(work, `f${k}.png`))) { console.error(`Chrome failed on frame ${k}`); process.exit(1); }
}

const python = ["python", "python3"].find((cmd) => spawnSync(cmd, ["-c", "import PIL"], { stdio: "ignore" }).status === 0);
if (!python) { console.error("Python with Pillow not found (pip install pillow)."); process.exit(1); }
const gif = spawnSync(python, [path.join(__dirname, "demo", "gif.py"), work, OUT, ...CAPTIONS], { stdio: "inherit" });
fs.rmSync(work, { recursive: true, force: true });
process.exit(gif.status ?? 1);
