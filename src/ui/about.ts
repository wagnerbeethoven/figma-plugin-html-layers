import { t, type Locale, type MessageKey } from "../shared/i18n";
import { bindDialog, byId } from "./dom";

declare const PLUGIN_VERSION: string;
declare const PLUGIN_BUILD_DATE: string;

const HOW_TO_USE = 7;
const WHATS_NEW = 4;

function fillList(id: string, prefix: string, count: number, locale: Locale) {
  const list = byId(id);
  list.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const item = document.createElement("li");
    item.textContent = t(`${prefix}.${i + 1}` as MessageKey, locale);
    return item;
  }));
}

/** Fills the parts of the About dialog that depend on the build or the language. */
export function renderAbout(locale: Locale) {
  byId("pluginVersion").textContent = PLUGIN_VERSION;
  byId("lastUpdatedDate").textContent = new Date(`${PLUGIN_BUILD_DATE}T12:00:00`).toLocaleDateString(locale, { year: "numeric", month: "long", day: "numeric" });
  byId("whatsNewTitle").textContent = t("about.whatsNew", locale, { version: PLUGIN_VERSION });
  fillList("howToUseList", "howToUse", HOW_TO_USE, locale);
  fillList("whatsNewList", "whatsNew", WHATS_NEW, locale);
}

export function initAbout() {
  bindDialog("aboutOverlay", "btnAbout", "btnCloseAbout");
}
