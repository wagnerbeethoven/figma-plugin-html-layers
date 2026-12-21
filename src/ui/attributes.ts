import { ATTRIBUTE_NAMES, normalizeAttrs, type AttributeName, type Attrs } from "../shared/attributes";
import { t, type Locale, type MessageKey } from "../shared/i18n";
import type { LayerInfo } from "../shared/protocol";
import { bindDialog, byId, closeDialog, postToPlugin } from "./dom";

const mono = (text: string) => {
  const el = document.createElement("code");
  el.textContent = text;
  return el;
};

/** Short label for the toolbar button: the attributes that are on, or "none". */
export function attributeSummary(enabled: readonly string[], locale: Locale): string {
  return enabled.length ? enabled.join(", ") : t("attr.none", locale);
}

/** The dialog that picks which attributes appear in layer names. */
export function initAttributesDialog(enabled: () => readonly AttributeName[], setEnabled: (names: AttributeName[]) => void, locale: () => Locale) {
  const box = byId("attrChoices");
  bindDialog("attributesOverlay", "btnAttributes", "btnCloseAttributes", () => {
    const on = enabled();
    box.replaceChildren(...ATTRIBUTE_NAMES.map((name) => {
      const label = document.createElement("label");
      label.className = "attr-choice";
      const input = document.createElement("input");
      input.type = "checkbox";
      input.value = name;
      input.checked = on.includes(name);
      const hint = document.createElement("span");
      hint.className = "hint";
      hint.textContent = t(`attr.hint.${name}` as MessageKey, locale());
      label.append(input, mono(name), hint);
      return label;
    }));
  });
  box.addEventListener("change", () => {
    const names = Array.from(box.querySelectorAll<HTMLInputElement>("input:checked")).map((input) => input.value as AttributeName);
    setEnabled(names);
  });
}

/** The dialog that edits one layer's attributes. Returns the function that opens it for a layer. */
export function initLayerAttributesDialog(layerOf: (id: string) => LayerInfo | undefined, locale: () => Locale): (id: string) => void {
  const form = byId<HTMLFormElement>("layerAttrsForm");
  let current: string | null = null;
  const open = bindDialog("layerAttrsOverlay", null, "btnCloseLayerAttrs");

  const save = () => {
    if (!current) return;
    const values: Record<string, string> = {};
    form.querySelectorAll<HTMLInputElement>("input").forEach((input) => { values[input.name] = input.value; });
    const attrs: Attrs = normalizeAttrs(values);
    postToPlugin({ type: "set-attrs", id: current, attrs });
    closeDialog("layerAttrsOverlay");
  };
  byId("btnLayerAttrsSave").addEventListener("click", save);
  byId("btnLayerAttrsCancel").addEventListener("click", () => closeDialog("layerAttrsOverlay"));
  form.addEventListener("submit", (event) => { event.preventDefault(); save(); });

  return (id) => {
    const layer = layerOf(id);
    if (!layer) return;
    current = id;
    byId("layerAttrsTitle").textContent = t("layerAttr.title", locale(), { name: layer.name });
    form.replaceChildren(...ATTRIBUTE_NAMES.flatMap((name) => {
      const label = document.createElement("label");
      label.htmlFor = `attr-${name}`;
      label.textContent = name;
      label.title = t(`attr.hint.${name}` as MessageKey, locale());
      const input = document.createElement("input");
      input.id = `attr-${name}`;
      input.name = name;
      input.type = "text";
      input.autocomplete = "off";
      input.value = layer.attrs[name] ?? "";
      input.placeholder = layer.autoAttrs[name] ?? "";
      return [label, input];
    }));
    open();
    form.querySelector<HTMLInputElement>("input")?.focus();
  };
}
