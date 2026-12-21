import { writeAttrs } from "./backend/attrs";
import { collectLayers } from "./backend/layers";
import { ORIGINAL_NAME_KEY, WRITTEN_NAME_KEY, isRestorable, isSceneNode, ownName, persistTag, toTree } from "./backend/nodes";
import { createResolution } from "./backend/resolution";
import { normalizeAttrs } from "./shared/attributes";
import { isLocale } from "./shared/i18n";
import { DEFAULT_OPTIONS, createPathBuilder, normalizeOptions, type RenameOptions } from "./shared/path";
import { MAX_HISTORY, type HistoryEntry, type PluginMessage, type Prefs, type UiMessage } from "./shared/protocol";
import { normalizeRules, type NameRule } from "./shared/suggest";

const DEFAULT_SIZE = { width: 560, height: 620 };
const MAXIMIZED_SIZE = { width: 920, height: 900 };

figma.showUI(__html__, { ...DEFAULT_SIZE, title: "HTMLayers", themeColors: true });

const PREFS_KEY = "ui-prefs";

let opts: RenameOptions = { ...DEFAULT_OPTIONS };
let rules: NameRule[] = [];
/** Renames made since the plugin opened, newest first. */
let history: HistoryEntry[] = [];
const prefs: Prefs = {};
let prefsLoaded: Promise<void> | undefined;

function post(message: PluginMessage) {
  figma.ui.postMessage(message);
}

function loadPrefs(): Promise<void> {
  prefsLoaded ??= (async () => {
    try {
      const stored = (await figma.clientStorage.getAsync(PREFS_KEY)) as Prefs | undefined;
      if (stored && typeof stored === "object") {
        if (isLocale(stored.locale)) prefs.locale = stored.locale;
        const storedOpts = normalizeOptions(stored.opts);
        if (storedOpts) { prefs.opts = storedOpts; opts = storedOpts; }
        if (stored.onboarded === true) prefs.onboarded = true;
        if (typeof stored.optionsOpen === "boolean") prefs.optionsOpen = stored.optionsOpen;
        if (stored.rules) { rules = normalizeRules(stored.rules); prefs.rules = rules; }
      }
    } catch {
      // Storage is best-effort; defaults apply.
    }
  })();
  return prefsLoaded;
}

async function savePrefs() {
  try { await figma.clientStorage.setAsync(PREFS_KEY, prefs); } catch { /* best-effort */ }
}

function sendLayers() {
  const { layers, truncated } = collectLayers(figma.currentPage.selection, opts, rules);
  post({ type: "layers", layers, opts, truncated });
}

// Coalesce bursts (rubber-band selection, several edits in a row) into one refresh.
let refreshTimer: ReturnType<typeof setTimeout> | undefined;
function scheduleRefresh() {
  if (refreshTimer) clearTimeout(refreshTimer);
  refreshTimer = setTimeout(() => { refreshTimer = undefined; sendLayers(); }, 80);
}
figma.on("selectionchange", scheduleRefresh);
figma.on("currentpagechange", scheduleRefresh);

async function resolveScene(ids: readonly string[]): Promise<SceneNode[]> {
  const nodes = await Promise.all(ids.map((id) => figma.getNodeByIdAsync(id)));
  return nodes.filter(isSceneNode).filter((node) => !node.removed);
}

function isIdList(value: unknown): value is string[] {
  return Array.isArray(value) && value.every((id) => typeof id === "string");
}

async function setTags(tags: Array<{ id: string; tag: string }>) {
  const nodes = await resolveScene(tags.map((entry) => entry.id));
  const tagById = new Map(tags.map((entry) => [entry.id, entry.tag]));
  for (const node of nodes) persistTag(node, tagById.get(node.id)!);
}

async function setAttrs(id: string, attrs: unknown) {
  const [node] = await resolveScene([id]);
  if (!node) return;
  post({ type: "attrs-saved", annotated: writeAttrs(node, normalizeAttrs(attrs)) });
}

async function renameLayers(ids: string[]) {
  const nodes = await resolveScene(ids);
  // Compute every name first: names of parents feed the paths of their children.
  const pathOf = createPathBuilder(opts, createResolution(rules).sources);
  const planned = nodes.map((node) => ({ node, name: pathOf(toTree(node)), original: ownName(node) }));
  for (const { node, name, original } of planned) {
    if (node.name === name) continue; // already named; keep any existing restore data
    node.setPluginData(ORIGINAL_NAME_KEY, original);
    node.setPluginData(WRITTEN_NAME_KEY, name);
    node.name = name;
    history = [{ id: node.id, before: original, after: name }, ...history.filter((entry) => entry.id !== node.id)].slice(0, MAX_HISTORY);
  }
  post({ type: "history", entries: history });
  post({ type: "renamed", count: planned.length });
}

async function restoreLayers(ids: string[]) {
  const nodes = await resolveScene(ids);
  let count = 0;
  for (const node of nodes) {
    if (!isRestorable(node)) continue;
    node.name = node.getPluginData(ORIGINAL_NAME_KEY) || node.name;
    node.setPluginData(ORIGINAL_NAME_KEY, "");
    node.setPluginData(WRITTEN_NAME_KEY, "");
    history = history.filter((entry) => entry.id !== node.id);
    count++;
  }
  post({ type: "history", entries: history });
  post({ type: "restored", count });
}

async function handle(msg: UiMessage) {
  switch (msg.type) {
    case "init":
      await loadPrefs();
      post({ type: "prefs", prefs });
      post({ type: "history", entries: history });
      sendLayers();
      return;
    case "set-options":
      {
        const next = normalizeOptions(msg.opts);
        if (!next) return;
        opts = next;
      }
      prefs.opts = opts;
      void savePrefs();
      sendLayers();
      return;
    case "set-rules":
      if (!Array.isArray(msg.rules)) return;
      rules = normalizeRules(msg.rules);
      prefs.rules = rules;
      void savePrefs();
      sendLayers();
      return;
    case "set-onboarded":
      prefs.onboarded = true;
      void savePrefs();
      return;
    case "set-options-open":
      if (typeof msg.open !== "boolean") return;
      prefs.optionsOpen = msg.open;
      void savePrefs();
      return;
    case "resize-window": {
      const size = msg.mode === "maximized" ? MAXIMIZED_SIZE : DEFAULT_SIZE;
      figma.ui.resize(size.width, size.height);
      return;
    }
    case "set-locale":
      if (!isLocale(msg.locale)) return;
      prefs.locale = msg.locale;
      void savePrefs();
      return;
    case "set-tags":
      if (!Array.isArray(msg.tags)) return;
      await setTags(msg.tags.filter((entry) => entry && typeof entry.id === "string" && typeof entry.tag === "string"));
      sendLayers();
      return;
    case "set-attrs":
      if (typeof msg.id !== "string") return;
      await setAttrs(msg.id, msg.attrs);
      sendLayers();
      return;
    case "rename":
      if (!isIdList(msg.ids)) return;
      await renameLayers(msg.ids);
      sendLayers();
      return;
    case "restore":
      if (!isIdList(msg.ids)) return;
      await restoreLayers(msg.ids);
      sendLayers();
      return;
    case "close":
      figma.closePlugin();
      return;
  }
}

figma.ui.onmessage = (msg: UiMessage) => {
  if (!msg || typeof msg.type !== "string") return;
  handle(msg).catch((error) => {
    console.error("HTMLayers:", error);
    post({ type: "failed", reason: error instanceof Error ? error.message : String(error) });
  });
};
