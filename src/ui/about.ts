import { MAX_LAYERS } from "../shared/protocol";
import { t, type Locale, type MessageKey } from "../shared/i18n";
import { byId } from "./dom";

declare const PLUGIN_VERSION: string;
declare const PLUGIN_BUILD_DATE: string;

const HOW_TO_USE = 5;
const WHATS_NEW = 5;

function fillList(id: string, prefix: string, count: number, locale: Locale) {
  const list = byId(id);
  list.replaceChildren(...Array.from({ length: count }, (_, i) => {
    const item = document.createElement("li");
    item.textContent = t(`${prefix}.${i + 1}` as MessageKey, locale, { max: MAX_LAYERS });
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
  const overlay = byId("aboutOverlay");
  const open = byId("btnAbout");
  const close = () => { overlay.classList.remove("open"); open.focus(); };
  open.addEventListener("click", () => { overlay.classList.add("open"); byId("btnCloseAbout").focus(); });
  byId("btnCloseAbout").addEventListener("click", close);
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlay.classList.contains("open")) close();
  });
}
