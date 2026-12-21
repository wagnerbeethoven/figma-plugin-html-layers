import { collectLayers } from "./backend/layers";
import { ORIGINAL_NAME_KEY, WRITTEN_NAME_KEY, isRestorable, isSceneNode, ownName, pathSources, persistTag, toTree } from "./backend/nodes";
import { isLocale } from "./shared/i18n";
import { DEFAULT_OPTIONS, createPathBuilder, isValidOptions, type RenameOptions } from "./shared/path";
import type { PluginMessage, Prefs, UiMessage } from "./shared/protocol";

figma.showUI(__html__, { width: 560, height: 620, title: "HTMLayers", themeColors: true });

const PREFS_KEY = "ui-prefs";

let opts: RenameOptions = { ...DEFAULT_OPTIONS };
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
        if (isValidOptions(stored.opts)) { prefs.opts = stored.opts; opts = stored.opts; }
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
  const { layers, truncated } = collectLayers(figma.currentPage.selection, opts);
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

async function renameLayers(ids: string[]) {
  const nodes = await resolveScene(ids);
  // Compute every name first: names of parents feed the paths of their children.
  const pathOf = createPathBuilder(opts, pathSources);
  const planned = nodes.map((node) => ({ node, name: pathOf(toTree(node)), original: ownName(node) }));
  for (const { node, name, original } of planned) {
    if (node.name === name) continue; // already named; keep any existing restore data
    node.setPluginData(ORIGINAL_NAME_KEY, original);
    node.setPluginData(WRITTEN_NAME_KEY, name);
    node.name = name;
  }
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
    count++;
  }
  post({ type: "restored", count });
}

async function handle(msg: UiMessage) {
  switch (msg.type) {
    case "init":
      await loadPrefs();
      post({ type: "prefs", prefs });
      sendLayers();
      return;
    case "set-options":
      if (!isValidOptions(msg.opts)) return;
      opts = msg.opts;
      prefs.opts = opts;
      void savePrefs();
      sendLayers();
      return;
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
