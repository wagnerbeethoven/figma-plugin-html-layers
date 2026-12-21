import { LOCALE_LABELS, SUPPORTED_LOCALES, detectLocale, isLocale, t, tn, type Locale, type MessageKey } from "./shared/i18n";
import { DEFAULT_OPTIONS, isValidOptions, type RenameOptions } from "./shared/path";
import type { LayerInfo, PluginMessage } from "./shared/protocol";
import { isKnownTag } from "./shared/tags";
import { initAbout, renderAbout } from "./ui/about";
import { byId, postToPlugin, showToast } from "./ui/dom";
import { expandTagSelect, initBulkSelect, renderActions, renderCount, renderList, type ListState } from "./ui/list";

const state: ListState & { opts: RenameOptions } = {
  layers: [],
  checked: new Set(),
  truncated: false,
  locale: detectLocale(navigator.language),
  opts: { ...DEFAULT_OPTIONS },
};

const langSelect = byId<HTMLSelectElement>("langSelect");
const optOriginalName = byId<HTMLInputElement>("optOriginalName");
const optNumberSiblings = byId<HTMLInputElement>("optNumberSiblings");
const optSeparator = byId<HTMLSelectElement>("optSeparator");
const optPathMode = byId<HTMLSelectElement>("optPathMode");

// ── i18n ──────────────────────────────────────────────────────────────────────
function applyTranslations() {
  document.documentElement.lang = state.locale;
  document.querySelectorAll<HTMLElement>("[data-i18n]").forEach((el) => {
    el.textContent = t(el.dataset.i18n as MessageKey, state.locale);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-opt]").forEach((el) => {
    el.textContent = t(el.dataset.i18nOpt as MessageKey, state.locale);
  });
  document.querySelectorAll<HTMLElement>("[data-i18n-aria-label]").forEach((el) => {
    el.setAttribute("aria-label", t(el.dataset.i18nAriaLabel as MessageKey, state.locale));
  });
  langSelect.value = state.locale;
  renderAbout(state.locale);
  initBulkSelect(state.locale);
}

function setLocale(locale: Locale, persist: boolean) {
  state.locale = locale;
  applyTranslations();
  render(true);
  if (persist) postToPlugin({ type: "set-locale", locale });
}

// ── Rendering ─────────────────────────────────────────────────────────────────
function render(forceRebuild = false) {
  renderList(state, forceRebuild);
  renderCount(state);
  renderActions(state);
}

function syncOptionControls() {
  const { opts } = state;
  optOriginalName.checked = opts.includeOriginalName;
  optNumberSiblings.checked = opts.numberSiblings;
  optPathMode.value = opts.pathMode;
  // A separator saved from an older build may not be in the list.
  if (!Array.from(optSeparator.options).some((option) => option.value === opts.separator)) {
    optSeparator.add(new Option(opts.separator.trim() || opts.separator, opts.separator));
  }
  optSeparator.value = opts.separator;
  byId("lblOrigName").classList.toggle("active", opts.includeOriginalName);
  byId("lblNumSiblings").classList.toggle("active", opts.numberSiblings);
  byId("separatorItem").classList.toggle("disabled", opts.pathMode === "leaf");
}

/** Layers the next Rename/Restore applies to: the checked rows, or all of them. */
function scopeIds(): string[] {
  const scope = state.checked.size ? state.layers.filter((layer) => state.checked.has(layer.id)) : state.layers;
  return scope.map((layer) => layer.id);
}

function assignTags(ids: string[], tag: string) {
  if (!isKnownTag(tag) || !ids.length) return;
  const layerById = new Map(state.layers.map((layer) => [layer.id, layer]));
  for (const id of ids) {
    const layer = layerById.get(id);
    if (layer) layer.storedTag = tag === layer.defaultTag ? null : tag; // optimistic; the plugin echoes the truth
  }
  postToPlugin({ type: "set-tags", tags: ids.map((id) => ({ id, tag })) });
  render();
}

// ── Layer list events ─────────────────────────────────────────────────────────
const listEl = byId("layerList");

for (const eventName of ["pointerdown", "focusin"] as const) {
  listEl.addEventListener(eventName, (event) => {
    const el = event.target as HTMLElement;
    if (el instanceof HTMLSelectElement && el.classList.contains("tag-select")) expandTagSelect(el, state.layers, state.locale);
  });
}

listEl.addEventListener("change", (event) => {
  const el = event.target as HTMLElement;
  const id = el.dataset.id;
  if (!id) return;
  if (el instanceof HTMLSelectElement && el.classList.contains("tag-select")) {
    assignTags([id], el.value);
  } else if (el instanceof HTMLInputElement && el.classList.contains("row-check")) {
    if (el.checked) state.checked.add(id); else state.checked.delete(id);
    el.closest(".layer-row")?.classList.toggle("checked", el.checked);
    renderActions(state);
  }
});

byId<HTMLInputElement>("checkAll").addEventListener("change", (event) => {
  if ((event.target as HTMLInputElement).checked) state.layers.forEach((layer) => state.checked.add(layer.id));
  else state.checked.clear();
  render();
});

byId("btnBulkApply").addEventListener("click", () => {
  const select = byId<HTMLSelectElement>("bulkTagSelect");
  if (!select.value) return;
  assignTags([...state.checked], select.value);
  select.value = "";
});

byId("btnDeselectAll").addEventListener("click", () => {
  state.checked.clear();
  render();
});

// ── Options ───────────────────────────────────────────────────────────────────
function onOptionChange() {
  state.opts = {
    includeOriginalName: optOriginalName.checked,
    numberSiblings: optNumberSiblings.checked,
    separator: optSeparator.value,
    pathMode: optPathMode.value === "leaf" ? "leaf" : "full",
  };
  syncOptionControls();
  postToPlugin({ type: "set-options", opts: state.opts });
}

for (const control of [optOriginalName, optNumberSiblings, optSeparator, optPathMode]) control.addEventListener("change", onOptionChange);

langSelect.replaceChildren(...SUPPORTED_LOCALES.map((locale) => new Option(LOCALE_LABELS[locale], locale)));
langSelect.addEventListener("change", () => { if (isLocale(langSelect.value)) setLocale(langSelect.value, true); });

// ── Footer ────────────────────────────────────────────────────────────────────
byId("btnCancel").addEventListener("click", () => postToPlugin({ type: "close" }));

byId<HTMLButtonElement>("btnRename").addEventListener("click", (event) => {
  (event.currentTarget as HTMLButtonElement).disabled = true; // re-enabled when the plugin answers
  postToPlugin({ type: "rename", ids: scopeIds() });
});

byId<HTMLButtonElement>("btnRestore").addEventListener("click", () => {
  postToPlugin({ type: "restore", ids: scopeIds() });
});

// ── Plugin messages ───────────────────────────────────────────────────────────
function isLayerList(value: unknown): value is LayerInfo[] {
  return Array.isArray(value) && value.every((layer) =>
    layer && typeof layer.id === "string" && typeof layer.name === "string" && typeof layer.type === "string" &&
    typeof layer.depth === "number" && typeof layer.defaultTag === "string" && typeof layer.preview === "string");
}

function handleMessage(msg: PluginMessage) {
  switch (msg.type) {
    case "prefs":
      if (msg.prefs && isLocale(msg.prefs.locale) && msg.prefs.locale !== state.locale) setLocale(msg.prefs.locale, false);
      return;
    case "layers": {
      if (!isLayerList(msg.layers)) return;
      state.layers = msg.layers;
      state.truncated = !!msg.truncated;
      if (isValidOptions(msg.opts)) { state.opts = msg.opts; syncOptionControls(); }
      const ids = new Set(state.layers.map((layer) => layer.id));
      state.checked = new Set([...state.checked].filter((id) => ids.has(id)));
      render();
      return;
    }
    case "renamed":
      showToast(tn("toast.renamed", msg.count, state.locale));
      renderActions(state);
      return;
    case "restored":
      if (msg.count) showToast(tn("toast.restored", msg.count, state.locale));
      else showToast(t("toast.nothingToRestore", state.locale), "error");
      return;
    case "failed":
      showToast(t("toast.failed", state.locale), "error");
      renderActions(state);
      return;
  }
}

window.addEventListener("message", (event) => {
  const msg = event.data?.pluginMessage as PluginMessage | undefined;
  if (msg && typeof msg.type === "string") handleMessage(msg);
});

// ── Init ──────────────────────────────────────────────────────────────────────
initAbout();
syncOptionControls();
applyTranslations();
render(true);
postToPlugin({ type: "init" });
