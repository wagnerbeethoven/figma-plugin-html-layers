import { toHtml } from "../shared/export";
import { t, type Locale } from "../shared/i18n";
import type { HistoryEntry, LayerInfo } from "../shared/protocol";
import { MAX_PATTERN_LENGTH, MAX_RULES, normalizeRules, type NameRule } from "../shared/suggest";
import { bindDialog, byId, postToPlugin, showToast } from "./dom";

function listItem(...children: Array<Node | string>): HTMLLIElement {
  const li = document.createElement("li");
  li.append(...children);
  return li;
}

function emptyItem(text: string): HTMLLIElement {
  const li = listItem(text);
  li.className = "empty";
  return li;
}

function grow(...children: Array<Node | string>): HTMLSpanElement {
  const span = document.createElement("span");
  span.className = "grow";
  span.append(...children);
  return span;
}

function code(text: string): HTMLElement {
  const el = document.createElement("code");
  el.textContent = text;
  return el;
}

// ── Name rules ───────────────────────────────────────────────────────────────
export function renderRules(rules: readonly NameRule[], locale: Locale) {
  const list = byId("ruleList");
  if (!rules.length) { list.replaceChildren(emptyItem(t("rules.empty", locale))); return; }
  list.replaceChildren(...rules.map((rule) => {
    const remove = document.createElement("button");
    remove.type = "button";
    remove.className = "btn-sm btn-sm-ghost";
    remove.textContent = "×";
    remove.dataset.pattern = rule.pattern;
    remove.setAttribute("aria-label", t("rules.remove", locale, { pattern: rule.pattern }));
    return listItem(grow(`“${rule.pattern}” → `, code(rule.tag)), remove);
  }));
}

export function initRulesDialog(getRules: () => NameRule[], setRules: (rules: NameRule[]) => void) {
  bindDialog("rulesOverlay", "btnRules", "btnCloseRules");
  const form = byId<HTMLFormElement>("ruleForm");
  const pattern = byId<HTMLInputElement>("rulePattern");
  pattern.maxLength = MAX_PATTERN_LENGTH;

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const text = pattern.value.trim().toLowerCase();
    if (!text) return;
    // Adding a pattern that already exists replaces its tag.
    const kept = getRules().filter((rule) => rule.pattern !== text);
    setRules(normalizeRules([...kept, { pattern: text, tag: byId<HTMLSelectElement>("ruleTag").value }]).slice(0, MAX_RULES));
    pattern.value = "";
    pattern.focus();
  });

  byId("ruleList").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("button[data-pattern]");
    if (button) setRules(getRules().filter((rule) => rule.pattern !== button.dataset.pattern));
  });
}

// ── Session history ──────────────────────────────────────────────────────────
export function renderHistory(entries: readonly HistoryEntry[], locale: Locale) {
  const list = byId("historyList");
  if (!entries.length) { list.replaceChildren(emptyItem(t("history.empty", locale))); return; }
  list.replaceChildren(...entries.map((entry) => {
    const restore = document.createElement("button");
    restore.type = "button";
    restore.className = "btn-sm btn-sm-ghost";
    restore.textContent = t("history.restore", locale);
    restore.dataset.id = entry.id;
    const text = document.createElement("span");
    text.title = `${entry.before} → ${entry.after}`;
    text.append(entry.before, " → ", code(entry.after));
    return listItem(grow(text), restore);
  }));
}

export function initHistoryDialog() {
  bindDialog("historyOverlay", "btnHistory", "btnCloseHistory");
  byId("historyList").addEventListener("click", (event) => {
    const button = (event.target as HTMLElement).closest<HTMLElement>("button[data-id]");
    if (button?.dataset.id) postToPlugin({ type: "restore", ids: [button.dataset.id] });
  });
}

/** Skeleton HTML of the layers in scope, with each layer's final tag. */
export function renderExport(layers: readonly LayerInfo[], locale: Locale) {
  const box = byId<HTMLTextAreaElement>("exportCode");
  box.value = toHtml(layers.map((layer) => ({ depth: layer.depth, tag: layer.storedTag ?? layer.defaultTag, text: layer.text ?? "", attrs: { ...layer.autoAttrs, ...layer.attrs } })));
  box.placeholder = t("export.empty", locale);
}

export function initExportDialog(scope: () => readonly LayerInfo[], locale: () => Locale) {
  bindDialog("exportOverlay", "btnExport", "btnCloseExport", () => renderExport(scope(), locale()));
  byId("btnCopyExport").addEventListener("click", () => {
    const box = byId<HTMLTextAreaElement>("exportCode");
    if (!box.value) return showToast(t("export.empty", locale()), "error");
    box.select();
    document.execCommand("copy");
    showToast(t("export.copied", locale()));
  });
}
