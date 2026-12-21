import { LOCALE_LABELS, SUPPORTED_LOCALES, detectLocale, isLocale, t, tn, type Locale, type MessageKey } from "./shared/i18n";
import { DEFAULT_OPTIONS, MAX_DEPTH_CHOICES, normalizeOptions, type RenameOptions } from "./shared/path";
import type { HistoryEntry, LayerInfo, PluginMessage } from "./shared/protocol";
import { createLearner, type RuleProposal } from "./shared/learn";
import { MAX_RULES, normalizeRules, type NameRule } from "./shared/suggest";
import { initAbout, renderAbout } from "./ui/about";
import { initMenu, initOptionsToggle, initWindowToggle } from "./ui/menu";
import { attributeSummary, initAttributesDialog, initLayerAttributesDialog } from "./ui/attributes";
import { initExportDialog, initHistoryDialog, initRulesDialog, renderHistory, renderRules } from "./ui/dialogs";
import { byId, isDialogOpen, makeOption, postToPlugin, showToast } from "./ui/dom";
import { initTagSelects, renderActions, renderCount, renderList, scopeLayers, visibleLayers, type ListState } from "./ui/list";

interface UiState extends ListState {
  opts: RenameOptions;
  rules: NameRule[];
  history: HistoryEntry[];
}

const state: UiState = {
  layers: [],
  checked: new Set(),
  collapsed: new Set(),
  query: "",
  truncated: false,
  locale: detectLocale(navigator.language),
  opts: { ...DEFAULT_OPTIONS },
  rules: [],
  history: [],
};

const learner = createLearner(() => state.rules);
let proposal: RuleProposal | null = null;

const langSelect = byId<HTMLSelectElement>("langSelect");
const listEl = byId("layerList");
const searchInput = byId<HTMLInputElement>("searchInput");

/** Checkbox options, by the control that edits them. */
const FLAG_CONTROLS: ReadonlyArray<[keyof RenameOptions, string, string]> = [
  ["includeOriginalName", "optOriginalName", "lblOrigName"],
  ["numberSiblings", "optNumberSiblings", "lblNumSiblings"],
  ["skipInstances", "optSkipInstances", "lblSkipInstances"],
  ["skipHidden", "optSkipHidden", "lblSkipHidden"],
  ["skipLocked", "optSkipLocked", "lblSkipLocked"],
];
const optSeparator = byId<HTMLSelectElement>("optSeparator");
const optPathMode = byId<HTMLSelectElement>("optPathMode");
const optMaxDepth = byId<HTMLSelectElement>("optMaxDepth");

// ── i18n ──────────────────────────────────────────────────────────────────────
function fillDepthOptions() {
  optMaxDepth.replaceChildren(...MAX_DEPTH_CHOICES.map((depth) =>
    makeOption(depth === 0 ? t("toolbar.depthAll", state.locale) : t("toolbar.depthN", state.locale, { n: depth }), String(depth))));
  optMaxDepth.value = String(state.opts.maxDepth);
}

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
  document.querySelectorAll<HTMLInputElement>("[data-i18n-placeholder]").forEach((el) => {
    el.placeholder = t(el.dataset.i18nPlaceholder as MessageKey, state.locale);
  });
  langSelect.value = state.locale;
  fillDepthOptions();
  renderAbout(state.locale);
  initTagSelects(state.locale);
  renderRules(state.rules, state.locale);
  renderHistory(state.history, state.locale);
}

function setLocale(locale: Locale, persist: boolean) {
  state.locale = locale;
  applyTranslations();
  renderHint();
  renderWindowButton();
  syncOptionControls();
  render();
  if (persist) postToPlugin({ type: "set-locale", locale });
}

// ── Rendering ─────────────────────────────────────────────────────────────────
function render() {
  renderList(state);
  renderCount(state);
  renderActions(state);
}

function syncOptionControls() {
  const { opts } = state;
  for (const [key, controlId, labelId] of FLAG_CONTROLS) {
    byId<HTMLInputElement>(controlId).checked = opts[key] as boolean;
    byId(labelId).classList.toggle("active", opts[key] as boolean);
  }
  byId("attrSummary").textContent = attributeSummary(opts.attributes, state.locale);
  byId("btnAttributes").classList.toggle("active", opts.attributes.length > 0);
  optPathMode.value = opts.pathMode;
  // A separator saved by another build may not be in the list.
  if (!Array.from(optSeparator.options).some((option) => option.value === opts.separator)) {
    optSeparator.add(makeOption(opts.separator.trim() || opts.separator, opts.separator));
  }
  optSeparator.value = opts.separator;
  optMaxDepth.value = String(opts.maxDepth);
  byId("separatorItem").classList.toggle("disabled", opts.pathMode === "leaf");
  byId("depthItem").classList.toggle("disabled", opts.pathMode === "leaf");
}

function applyRules(rules: NameRule[]) {
  state.rules = rules;
  renderRules(rules, state.locale);
  postToPlugin({ type: "set-rules", rules });
}

/** The "create a rule?" strip, shown when the same kind of layer keeps getting the same correction. */
function renderHint() {
  const hint = byId("ruleHint");
  hint.hidden = !proposal;
  if (proposal) byId("ruleHintText").textContent = t("hint.text", state.locale, { name: proposal.pattern, tag: proposal.tag, n: proposal.count });
}

byId("btnHintCreate").addEventListener("click", () => {
  if (!proposal) return;
  const { pattern, tag } = proposal;
  applyRules(normalizeRules([...state.rules.filter((rule) => rule.pattern !== pattern), { pattern, tag }]).slice(0, MAX_RULES));
  showToast(t("hint.created", state.locale, { name: pattern, tag }));
  proposal = null;
  renderHint();
});
byId("btnHintDismiss").addEventListener("click", () => {
  if (proposal) learner.dismiss(proposal.pattern);
  proposal = null;
  renderHint();
});

function assignTags(ids: string[], tag: string) {
  if (!ids.length) return;
  const layerById = new Map(state.layers.map((layer) => [layer.id, layer]));
  for (const id of ids) {
    const layer = layerById.get(id);
    if (!layer) continue;
    // A layer carrying a name this plugin wrote says nothing about what its original name meant.
    const found = layer.restorable ? null : learner.record(id, layer.name, tag, layer.defaultTag);
    if (found) proposal = found;
    layer.storedTag = tag === "auto" ? null : tag; // optimistic; the plugin echoes the truth
  }
  renderHint();
  postToPlugin({ type: "set-tags", tags: ids.map((id) => ({ id, tag })) });
  render();
}

// ── Layer list events ─────────────────────────────────────────────────────────
listEl.addEventListener("change", (event) => {
  const el = event.target as HTMLElement;
  const id = el.dataset.id;
  if (!id) return;
  if (el instanceof HTMLSelectElement && el.classList.contains("tag-select")) {
    assignTags([id], el.value);
  } else if (el instanceof HTMLInputElement && el.classList.contains("row-check")) {
    if (el.checked) state.checked.add(id); else state.checked.delete(id);
    el.closest(".layer-row")?.classList.toggle("checked", el.checked);
    renderCount(state);
    renderActions(state);
  }
});

listEl.addEventListener("click", (event) => {
  const attrs = (event.target as HTMLElement).closest<HTMLElement>("[data-attrs]");
  if (attrs?.dataset.attrs) { openLayerAttributes(attrs.dataset.attrs); return; }
  const toggle = (event.target as HTMLElement).closest<HTMLElement>("[data-toggle]");
  if (!toggle?.dataset.toggle) return;
  const id = toggle.dataset.toggle;
  if (state.collapsed.has(id)) state.collapsed.delete(id); else state.collapsed.add(id);
  render();
});

let scrollFrame = 0;
listEl.addEventListener("scroll", () => {
  if (scrollFrame) return;
  scrollFrame = window.requestAnimationFrame(() => { scrollFrame = 0; renderList(state); });
});

byId<HTMLInputElement>("checkAll").addEventListener("change", (event) => {
  const rows = visibleLayers(state);
  if ((event.target as HTMLInputElement).checked) rows.forEach((layer) => state.checked.add(layer.id));
  else rows.forEach((layer) => state.checked.delete(layer.id));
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

let searchTimer: number | undefined;
searchInput.addEventListener("input", () => {
  if (searchTimer !== undefined) window.clearTimeout(searchTimer);
  searchTimer = window.setTimeout(() => {
    searchTimer = undefined;
    state.query = searchInput.value;
    listEl.scrollTop = 0;
    render();
  }, 120);
});

// ── Options ───────────────────────────────────────────────────────────────────
function onOptionChange() {
  const next: Record<string, unknown> = {
    separator: optSeparator.value,
    pathMode: optPathMode.value === "leaf" ? "leaf" : "full",
    maxDepth: Number(optMaxDepth.value) || 0,
    attributes: state.opts.attributes, // edited in its own dialog
  };
  for (const [key, controlId] of FLAG_CONTROLS) next[key] = byId<HTMLInputElement>(controlId).checked;
  state.opts = normalizeOptions(next) ?? state.opts;
  syncOptionControls();
  postToPlugin({ type: "set-options", opts: state.opts });
}

for (const control of [optSeparator, optPathMode, optMaxDepth, ...FLAG_CONTROLS.map(([, id]) => byId(id))]) control.addEventListener("change", onOptionChange);

langSelect.replaceChildren(...SUPPORTED_LOCALES.map((locale) => makeOption(LOCALE_LABELS[locale], locale)));
langSelect.addEventListener("change", () => { if (isLocale(langSelect.value)) setLocale(langSelect.value, true); });

// ── Header: menu, window size, options panel ─────────────────────────────────
initMenu();
const renderWindowButton = initWindowToggle(() => state.locale);
const setOptionsOpen = initOptionsToggle((open) => postToPlugin({ type: "set-options-open", open }));

// ── Welcome strip ─────────────────────────────────────────────────────────────
function dismissOnboarding() {
  byId("onboarding").hidden = true;
  postToPlugin({ type: "set-onboarded" });
}
byId("btnOnboardingDone").addEventListener("click", dismissOnboarding);
byId("btnOnboardingMore").addEventListener("click", () => { dismissOnboarding(); byId("btnAbout").click(); });

function showWelcome() {
  byId("aboutOverlay").classList.remove("open");
  byId("onboarding").hidden = false;
}
byId("btnShowWelcome").addEventListener("click", showWelcome);
byId("btnWelcome").addEventListener("click", showWelcome);

// ── Rules and history dialogs ─────────────────────────────────────────────────
initRulesDialog(() => state.rules, applyRules);
initHistoryDialog();
initAttributesDialog(() => state.opts.attributes, (attributes) => {
  state.opts = { ...state.opts, attributes };
  syncOptionControls();
  postToPlugin({ type: "set-options", opts: state.opts });
}, () => state.locale);
const openLayerAttributes = initLayerAttributesDialog((id) => state.layers.find((layer) => layer.id === id), () => state.locale);
initExportDialog(() => scopeLayers(state), () => state.locale);

// ── Footer ────────────────────────────────────────────────────────────────────
const scopeIds = () => scopeLayers(state).map((layer) => layer.id);

function rename() {
  const button = byId<HTMLButtonElement>("btnRename");
  if (button.disabled) return;
  button.disabled = true; // re-enabled when the plugin answers
  postToPlugin({ type: "rename", ids: scopeIds() });
}

byId("btnCancel").addEventListener("click", () => postToPlugin({ type: "close" }));
byId("btnRename").addEventListener("click", rename);
byId("btnRestore").addEventListener("click", () => postToPlugin({ type: "restore", ids: scopeIds() }));

// ── Keyboard ──────────────────────────────────────────────────────────────────
document.addEventListener("keydown", (event) => {
  if (isDialogOpen()) return;
  const target = event.target as HTMLElement;
  const typing = target instanceof HTMLInputElement && target.type !== "checkbox" || target instanceof HTMLTextAreaElement || target instanceof HTMLSelectElement;

  if (event.key === "Escape") {
    if (target === searchInput && searchInput.value) { searchInput.value = ""; state.query = ""; render(); }
    else if (state.checked.size) { state.checked.clear(); render(); }
    return;
  }
  if (typing) return;
  if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") {
    event.preventDefault();
    visibleLayers(state).forEach((layer) => state.checked.add(layer.id));
    render();
  } else if (event.key === "Enter" && (target === document.body || listEl.contains(target)) && !(target instanceof HTMLButtonElement)) {
    event.preventDefault();
    rename();
  }
});

// ── Plugin messages ───────────────────────────────────────────────────────────
function isLayerList(value: unknown): value is LayerInfo[] {
  return Array.isArray(value) && value.every((layer) =>
    layer && typeof layer.id === "string" && typeof layer.name === "string" && typeof layer.type === "string" &&
    typeof layer.depth === "number" && typeof layer.defaultTag === "string" && typeof layer.preview === "string" &&
    Array.isArray(layer.issues));
}

function handleMessage(msg: PluginMessage) {
  switch (msg.type) {
    case "prefs":
      byId("onboarding").hidden = !!msg.prefs?.onboarded;
      if (typeof msg.prefs?.optionsOpen === "boolean") setOptionsOpen(msg.prefs.optionsOpen);
      if (msg.prefs?.rules) { state.rules = normalizeRules(msg.prefs.rules); renderRules(state.rules, state.locale); }
      if (msg.prefs && isLocale(msg.prefs.locale) && msg.prefs.locale !== state.locale) setLocale(msg.prefs.locale, false);
      return;
    case "history":
      state.history = Array.isArray(msg.entries) ? msg.entries : [];
      renderHistory(state.history, state.locale);
      return;
    case "layers": {
      if (!isLayerList(msg.layers)) return;
      state.layers = msg.layers;
      state.truncated = !!msg.truncated;
      const opts = normalizeOptions(msg.opts);
      if (opts) { state.opts = opts; syncOptionControls(); }
      const ids = new Set(state.layers.map((layer) => layer.id));
      state.checked = new Set([...state.checked].filter((id) => ids.has(id)));
      state.collapsed = new Set([...state.collapsed].filter((id) => ids.has(id)));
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
    case "attrs-saved":
      showToast(t(msg.annotated ? "layerAttr.savedAnnotation" : "layerAttr.savedPlugin", state.locale), msg.annotated ? "success" : "error");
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
render();
postToPlugin({ type: "init" });
