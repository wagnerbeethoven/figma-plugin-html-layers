import { t, tn, type Locale, type MessageKey } from "../shared/i18n";
import type { LayerInfo } from "../shared/protocol";
import { TAG_GROUPS } from "../shared/tags";
import { byId, escapeHtml } from "./dom";
import { iconFor } from "./icons";

export interface ListState {
  layers: LayerInfo[];
  checked: Set<string>;
  collapsed: Set<string>;
  query: string;
  truncated: boolean;
  locale: Locale;
}

export const ROW_HEIGHT = 28;
const OVERSCAN = 6;
const INDENT_PX = 12;
/** Used before the list has a size (first paint, tests). */
const FALLBACK_VIEWPORT = 600;

export const currentTag = (layer: LayerInfo) => layer.storedTag ?? layer.defaultTag;

const CHEVRON = `<svg aria-hidden="true" width="8" height="8" viewBox="0 0 8 8" fill="currentColor"><path d="M2 0.5 6.5 4 2 7.5z"/></svg>`;

// ── Which rows are shown and which a rename touches ──────────────────────────
function matches(layer: LayerInfo, query: string): boolean {
  return layer.name.toLowerCase().includes(query) || layer.preview.toLowerCase().includes(query) || currentTag(layer).includes(query);
}

/** Rows in the list: the search matches, or the tree minus what is collapsed. */
export function visibleLayers(state: ListState): LayerInfo[] {
  const query = state.query.trim().toLowerCase();
  if (query) return state.layers.filter((layer) => matches(layer, query));
  const rows: LayerInfo[] = [];
  let hideBelow = -1;
  for (const layer of state.layers) {
    if (hideBelow >= 0 && layer.depth > hideBelow) continue;
    hideBelow = -1;
    rows.push(layer);
    if (layer.hasChildren && state.collapsed.has(layer.id)) hideBelow = layer.depth;
  }
  return rows;
}

/** What Rename and Restore apply to: checked rows; else the search results; else everything. */
export function scopeLayers(state: ListState): LayerInfo[] {
  if (state.checked.size) return state.layers.filter((layer) => state.checked.has(layer.id));
  return state.query.trim() ? visibleLayers(state) : state.layers;
}

// ── Markup ───────────────────────────────────────────────────────────────────
/** Options for a tag dropdown. With a layer, the first group is its automatic choice. */
export function tagOptionsHtml(layer: LayerInfo | null, locale: Locale): string {
  const selected = layer ? layer.storedTag : null;
  const option = (value: string, label: string, isSelected: boolean) => `<option value="${escapeHtml(value)}"${isSelected ? " selected" : ""}>${escapeHtml(label)}</option>`;
  let html = layer
    ? `<optgroup label="${escapeHtml(t("list.auto", locale))}">${option("auto", t("list.auto.named", locale, { tag: layer.defaultTag }), selected === null)}</optgroup>`
    : option("", t("bulk.placeholder", locale), true) + `<optgroup label="${escapeHtml(t("list.auto", locale))}">${option("auto", t("list.auto", locale), false)}</optgroup>`;
  for (const group of TAG_GROUPS) {
    html += `<optgroup label="${escapeHtml(t(`tags.${group.key}` as MessageKey, locale))}">`;
    for (const tag of group.tags) html += option(tag, tag, selected === tag);
    html += "</optgroup>";
  }
  return html;
}

export function initTagSelects(locale: Locale) {
  byId<HTMLSelectElement>("bulkTagSelect").innerHTML = tagOptionsHtml(null, locale);
  byId<HTMLSelectElement>("ruleTag").innerHTML = TAG_GROUPS
    .map((group) => `<optgroup label="${escapeHtml(t(`tags.${group.key}` as MessageKey, locale))}">${group.tags.map((tag) => `<option value="${tag}">${tag}</option>`).join("")}</optgroup>`)
    .join("");
}

function issueTitle(layer: LayerInfo, locale: Locale): string {
  return layer.issues.map((code) => t(`issue.${code}` as MessageKey, locale)).join("\n");
}

/** "Auto · button: name contains “botao”": the tooltip that says why a tag was suggested. */
export function reasonTitle(layer: LayerInfo, locale: Locale): string {
  if (!layer.reason) return "";
  const why = t(`reason.${layer.reason.code}` as MessageKey, locale, { d: layer.reason.detail ?? "" });
  return t("reason.tip", locale, { tag: layer.defaultTag, why });
}

/** Everything a row shows; when this string is unchanged the row is left alone. */
function signature(layer: LayerInfo, state: ListState): string {
  return [layer.name, layer.preview, layer.storedTag, layer.defaultTag, layer.reason?.code, layer.reason?.detail, JSON.stringify(layer.attrs), JSON.stringify(layer.autoAttrs), layer.hasChildren, layer.issues.join(), state.checked.has(layer.id), state.collapsed.has(layer.id), state.locale].join("\u0001");
}

function rowHtml(layer: LayerInfo, state: ListState): string {
  const { locale } = state;
  const isChecked = state.checked.has(layer.id);
  const isCollapsed = state.collapsed.has(layer.id);
  const id = escapeHtml(layer.id);
  const name = escapeHtml(layer.name);
  const chevron = layer.hasChildren
    ? `<button type="button" class="chevron" data-toggle="${id}" aria-expanded="${!isCollapsed}" aria-label="${escapeHtml(t(isCollapsed ? "aria.expand" : "aria.collapse", locale, { name: layer.name }))}">${CHEVRON}</button>`
    : "<span></span>";
  const issue = layer.issues.length ? `<span class="issue" role="img" title="${escapeHtml(issueTitle(layer, locale))}" aria-label="${escapeHtml(issueTitle(layer, locale))}">!</span>` : "";
  const hasAttrs = Object.keys(layer.attrs ?? {}).length > 0;
  const attrsLabel = escapeHtml(t("aria.attributes", locale, { name: layer.name }));
  const attrButton = `<button type="button" class="attr-btn${hasAttrs ? " has" : ""}" data-attrs="${id}" title="${attrsLabel}" aria-label="${attrsLabel}">@</button>`;
  return `<div class="layer-row${isChecked ? " checked" : ""}" data-id="${id}" data-sig="${escapeHtml(signature(layer, state))}">
      <input type="checkbox" class="row-check" data-id="${id}" aria-label="${escapeHtml(t("aria.selectRow", locale, { name: layer.name }))}"${isChecked ? " checked" : ""}>
      <div style="width:${layer.depth * INDENT_PX}px;flex-shrink:0"></div>
      ${chevron}
      <div class="layer-icon">${iconFor(layer.type)}</div>
      <div class="layer-name-cell"><span class="layer-name" title="${name} → ${escapeHtml(layer.preview)}">${name}</span>${issue}${attrButton}</div>
      <select class="tag-select${layer.storedTag ? "" : " tag-auto"}" data-id="${id}" title="${escapeHtml(reasonTitle(layer, locale))}" aria-label="${escapeHtml(t("aria.tagFor", locale, { name: layer.name }))}">${tagOptionsHtml(layer, locale)}</select>
      <div class="preview-path" title="${escapeHtml(layer.preview)}">${escapeHtml(layer.preview)}</div>
    </div>`;
}

// ── Windowed rendering ───────────────────────────────────────────────────────
/** Sets each row's dropdown from its layer; the `selected` attribute alone is not honored inside option groups everywhere. */
function syncSelects(container: Element, rows: readonly LayerInfo[]) {
  const byLayer = new Map(rows.map((layer) => [layer.id, layer]));
  container.querySelectorAll<HTMLSelectElement>(".tag-select").forEach((select) => {
    const layer = byLayer.get(select.dataset.id ?? "");
    if (layer) select.value = layer.storedTag ?? "auto";
  });
}

/** Replaces one row, keeping keyboard focus on the same kind of control. */
function replaceRow(row: Element, html: string, layer: LayerInfo) {
  const active = document.activeElement;
  const focused = active && row.contains(active) ? Array.from(active.classList).find((name) => ["tag-select", "row-check", "chevron"].includes(name)) : undefined;
  row.outerHTML = html;
  const id = row.getAttribute("data-id") ?? "";
  const fresh = Array.from(document.querySelectorAll(".layer-row")).find((candidate) => candidate.getAttribute("data-id") === id);
  if (!fresh) return;
  syncSelects(fresh, [layer]);
  if (focused) fresh.querySelector<HTMLElement>(`.${focused}`)?.focus();
}

export function renderList(state: ListState) {
  const list = byId("layerList");
  const header = byId("listHeader");
  const spacer = byId("listSpacer");
  const win = byId("listWindow");
  const empty = byId("emptyState");
  const rows = visibleLayers(state);

  const message = !state.layers.length ? t("empty.message", state.locale) : !rows.length ? t("search.empty", state.locale) : "";
  header.classList.toggle("visible", state.layers.length > 0);
  if (message) {
    spacer.style.height = "0";
    win.innerHTML = "";
    empty.innerHTML = `<div class="empty-state"><svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg><p>${escapeHtml(message)}</p></div>`;
    return;
  }
  empty.innerHTML = "";

  const viewport = list.clientHeight || FALLBACK_VIEWPORT;
  const first = Math.max(0, Math.floor(list.scrollTop / ROW_HEIGHT) - OVERSCAN);
  const last = Math.min(rows.length, Math.ceil((list.scrollTop + viewport) / ROW_HEIGHT) + OVERSCAN);
  const slice = rows.slice(first, last);

  spacer.style.height = `${rows.length * ROW_HEIGHT}px`;
  win.style.transform = `translateY(${first * ROW_HEIGHT}px)`;

  const current = Array.from(win.children);
  const sameRows = current.length === slice.length && current.every((row, i) => row.getAttribute("data-id") === slice[i].id);
  if (sameRows) {
    slice.forEach((layer, i) => {
      if (current[i].getAttribute("data-sig") !== signature(layer, state)) replaceRow(current[i], rowHtml(layer, state), layer);
    });
  } else {
    win.innerHTML = slice.map((layer) => rowHtml(layer, state)).join("");
    syncSelects(win, slice);
  }
}

export function renderCount(state: ListState) {
  const { layers, truncated, locale } = state;
  const shown = visibleLayers(state).length;
  let text: string;
  if (!layers.length) text = t("footer.none", locale);
  else if (truncated) text = t("footer.truncated", locale, { n: layers.length });
  else if (state.query.trim()) text = t("footer.filtered", locale, { m: shown, n: layers.length });
  else text = tn("footer.count", layers.length, locale);
  const warnings = layers.filter((layer) => layer.issues.length).length;
  const changing = layers.filter((layer) => layer.preview !== layer.name).length;
  const el = byId("countBadge");
  el.textContent = text;
  if (warnings) {
    const badge = document.createElement("span");
    badge.className = "count-warn";
    badge.textContent = ` · ${tn("footer.issues", warnings, locale)}`;
    el.append(badge);
  }
  if (layers.length && !truncated) el.append(` · ${t("footer.toRename", locale, { n: changing })}`);
}

export function renderActions(state: ListState) {
  const { layers, checked, locale } = state;
  const scope = scopeLayers(state);
  const rename = byId<HTMLButtonElement>("btnRename");
  rename.disabled = !layers.length || !scope.length;
  rename.textContent = !layers.length
    ? t("footer.rename", locale)
    : `${t(checked.size ? "footer.renameSelected" : "footer.rename", locale)} (${scope.length})`;
  byId<HTMLButtonElement>("btnRestore").disabled = !scope.some((layer) => layer.restorable);

  byId("bulkCount").textContent = tn("bulk.selected", checked.size, locale);
  byId("bulkBar").classList.toggle("visible", checked.size > 0);

  const rows = visibleLayers(state);
  const checkedShown = rows.filter((layer) => checked.has(layer.id)).length;
  const all = byId<HTMLInputElement>("checkAll");
  all.checked = rows.length > 0 && checkedShown === rows.length;
  all.indeterminate = checkedShown > 0 && checkedShown < rows.length;
}
