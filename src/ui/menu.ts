import { t, type Locale } from "../shared/i18n";
import { byId, postToPlugin } from "./dom";

/** The header menu: opens under its button, closes on a choice, an outside click or Esc. */
export function initMenu() {
  const button = byId("btnMenu");
  const popover = byId("menuPopover");

  const setOpen = (open: boolean) => {
    popover.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  const items = () => Array.from(popover.querySelectorAll<HTMLElement>("[role=menuitem]"));

  button.addEventListener("click", () => {
    const open = popover.hidden;
    setOpen(open);
    if (open) items()[0]?.focus();
  });
  // Capture phase: close first and give focus back to the button, so a dialog opened by the
  // item returns focus to a button that is still visible.
  popover.addEventListener("click", (event) => {
    if ((event.target as HTMLElement).closest("[role=menuitem]")) { setOpen(false); button.focus(); }
  }, true);
  // Tabbing out of the menu closes it instead of leaving it open behind the focus.
  button.parentElement?.addEventListener("focusout", (event) => {
    const next = (event as FocusEvent).relatedTarget as Node | null;
    if (next && !button.parentElement?.contains(next)) setOpen(false);
  });
  document.addEventListener("click", (event) => {
    if (!popover.hidden && !(event.target as HTMLElement).closest(".menu-wrap")) setOpen(false);
  });
  document.addEventListener("keydown", (event) => {
    if (popover.hidden) return;
    if (event.key === "Escape") { setOpen(false); button.focus(); event.stopPropagation(); return; }
    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const list = items();
      const at = list.indexOf(document.activeElement as HTMLElement);
      const next = event.key === "ArrowDown" ? (at + 1) % list.length : (at - 1 + list.length) % list.length;
      list[next]?.focus();
    }
  }, true);
}

/** The maximize / restore button: asks the plugin to resize its window. */
export function initWindowToggle(locale: () => Locale) {
  let maximized = false;
  const button = byId("btnWindow");
  const render = () => { button.textContent = t(maximized ? "header.restoreSize" : "header.maximize", locale()); };
  button.addEventListener("click", () => {
    maximized = !maximized;
    postToPlugin({ type: "resize-window", mode: maximized ? "maximized" : "default" });
    render();
  });
  render();
  return render;
}

/** The collapsible options panel; `onChange` lets the plugin remember the choice. */
export function initOptionsToggle(onChange: (open: boolean) => void) {
  const button = byId("btnOptions");
  const body = byId("toolbarBody");
  const set = (open: boolean) => {
    body.hidden = !open;
    button.setAttribute("aria-expanded", String(open));
  };
  button.addEventListener("click", () => {
    const open = body.hidden;
    set(open);
    onChange(open);
  });
  return set;
}
