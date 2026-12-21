import { t, tn, type Locale } from "../shared/i18n";
import type { LayerInfo } from "../shared/protocol";
import { TAG_GROUPS } from "../shared/tags";
import { byId, escapeHtml } from "./dom";
import { iconFor } from "./icons";

export interface ListState {
  layers: LayerInfo[];
  checked: Set<string>;
  truncated: boolean;
  locale: Locale;
}

/** Layer id + type + depth of the rows on screen, to know when a patch is enough. */
let renderedKeys: string[] = [];

const INDENT_PX = 12;

export const currentTag = (layer: LayerInfo) => layer.storedTag ?? layer.defaultTag;

/** Options for a tag dropdown. Built on demand: thousands of rows × ~70 tags would be slow to create up front. */
export function tagOptionsHtml(layer: LayerInfo | null, locale: Locale): string {
  let html = layer ? `<optgroup label="${escapeHtml(t("list.auto", locale))}"><option value="${escapeHtml(layer.defaultTag)}">${escapeHtml(layer.defaultTag)}</option></optgroup>` : `<option value="">${escapeHtml(t("bulk.placeholder", locale))}</option>`;
  for (const group of TAG_GROUPS) {
    html += `<optgroup label="${escapeHtml(t(`tags.${group.key}`, locale))}">`;
    for (const tag of group.tags) html += `<option value="${tag}">${tag}</option>`;
    html += "</optgroup>";
  }
  return html;
}

/** Fills the dropdown with every tag the first time the user reaches for it. */
export function expandTagSelect(select: HTMLSelectElement, layers: LayerInfo[], locale: Locale) {
  if (select.dataset.full) return;
  const layer = layers.find((candidate) => candidate.id === select.dataset.id);
  if (!layer) return;
  select.innerHTML = tagOptionsHtml(layer, locale);
  select.value = currentTag(layer);
  select.dataset.full = "1";
}

export function initBulkSelect(locale: Locale) {
  byId<HTMLSelectElement>("bulkTagSelect").innerHTML = tagOptionsHtml(null, locale);
}

function rowHtml(layer: LayerInfo, state: ListState): string {
  const isChecked = state.checked.has(layer.id);
  const tag = currentTag(layer);
  const name = escapeHtml(layer.name);
  return `
    <div class="layer-row${isChecked ? " checked" : ""}">
      <input type="checkbox" class="row-check" data-id="${escapeHtml(layer.id)}" aria-label="${escapeHtml(t("aria.selectRow", state.locale, { name: layer.name }))}"${isChecked ? " checked" : ""}>
      <div style="width:${layer.depth * INDENT_PX}px;flex-shrink:0"></div>
      <div class="layer-icon">${iconFor(layer.type)}</div>
      <div class="layer-name" title="${name}">${name}</div>
      <select class="tag-select${layer.storedTag ? "" : " tag-auto"}" data-id="${escapeHtml(layer.id)}" aria-label="${escapeHtml(t("aria.tagFor", state.locale, { name: layer.name }))}"><option value="${escapeHtml(tag)}">${escapeHtml(tag)}</option></select>
      <div class="preview-path" title="${escapeHtml(layer.preview)}">${escapeHtml(layer.preview)}</div>
    </div>`;
}

function patchRows(rows: NodeListOf<Element>, state: ListState) {
  state.layers.forEach((layer, i) => {
    const row = rows[i];
    if (!row) return;
    const isChecked = state.checked.has(layer.id);
    const nameEl = row.querySelector<HTMLElement>(".layer-name");
    if (nameEl && nameEl.textContent !== layer.name) { nameEl.textContent = layer.name; nameEl.title = layer.name; }
    const preview = row.querySelector<HTMLElement>(".preview-path");
    if (preview && preview.textContent !== layer.preview) { preview.textContent = layer.preview; preview.title = layer.preview; }
    const select = row.querySelector<HTMLSelectElement>(".tag-select");
    if (select) {
      if (select.value !== currentTag(layer)) {
        if (!select.dataset.full) select.innerHTML = `<option value="${escapeHtml(currentTag(layer))}">${escapeHtml(currentTag(layer))}</option>`;
        select.value = currentTag(layer);
      }
      select.classList.toggle("tag-auto", !layer.storedTag);
    }
    const box = row.querySelector<HTMLInputElement>(".row-check");
    if (box && box.checked !== isChecked) box.checked = isChecked;
    row.classList.toggle("checked", isChecked);
  });
}

export function renderList(state: ListState, forceRebuild = false) {
  const list = byId("layerList");
  const header = byId("listHeader");
  const { layers, locale } = state;

  if (!layers.length) {
    list.innerHTML = `<div class="empty-state">
      <svg aria-hidden="true" width="36" height="36" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4"><rect x="3" y="3" width="18" height="18" rx="2"/><path d="M3 9h18M9 21V9"/></svg>
      <p>${escapeHtml(t("empty.message", locale))}</p>
    </div>`;
    header.classList.remove("visible");
    renderedKeys = [];
    return;
  }

  header.classList.add("visible");
  const keys = layers.map((layer) => `${layer.id}:${layer.type}:${layer.depth}`);
  const sameStructure = !forceRebuild && keys.length === renderedKeys.length && keys.every((key, i) => key === renderedKeys[i]);
  if (sameStructure) {
    patchRows(list.querySelectorAll(".layer-row"), state);
  } else {
    list.innerHTML = layers.map((layer) => rowHtml(layer, state)).join("");
    renderedKeys = keys;
  }
}

export function renderCount(state: ListState) {
  const { layers, truncated, locale } = state;
  byId("countBadge").textContent = !layers.length
    ? t("footer.none", locale)
    : truncated
      ? t("footer.truncated", locale, { n: layers.length })
      : tn("footer.count", layers.length, locale);
}

export function renderActions(state: ListState) {
  const { layers, checked, locale } = state;
  const scope = checked.size ? layers.filter((layer) => checked.has(layer.id)) : layers;
  const rename = byId<HTMLButtonElement>("btnRename");
  rename.disabled = !layers.length;
  rename.textContent = !layers.length
    ? t("footer.rename", locale)
    : `${t(checked.size ? "footer.renameSelected" : "footer.rename", locale)} (${scope.length})`;
  byId<HTMLButtonElement>("btnRestore").disabled = !scope.some((layer) => layer.restorable);

  byId("bulkCount").textContent = tn("bulk.selected", checked.size, locale);
  byId("bulkBar").classList.toggle("visible", checked.size > 0);

  const all = byId<HTMLInputElement>("checkAll");
  all.checked = layers.length > 0 && checked.size === layers.length;
  all.indeterminate = checked.size > 0 && checked.size < layers.length;
}
