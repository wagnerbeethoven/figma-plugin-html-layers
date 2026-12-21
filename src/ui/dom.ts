export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export type ToastLevel = "success" | "error";

let toastTimer: number | undefined;

export function showToast(message: string, level: ToastLevel = "success") {
  const el = byId("toast");
  el.textContent = message;
  el.className = `toast ${level} visible`;
  if (toastTimer !== undefined) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.classList.remove("visible"), 3000);
}

export function postToPlugin(message: import("../shared/protocol").UiMessage) {
  parent.postMessage({ pluginMessage: message }, "*");
}

const dialogs: HTMLElement[] = [];

export function isDialogOpen(): boolean {
  return dialogs.some((overlay) => overlay.classList.contains("open"));
}

/**
 * Wires a modal: the close button, a click on the backdrop and Esc. With an opener id it also opens on that button;
 * either way it returns `open`. Focus goes back to whatever had it before the dialog opened.
 */
export function bindDialog(overlayId: string, openId: string | null, closeId: string, onOpen?: () => void): () => void {
  const overlay = byId(overlayId);
  dialogs.push(overlay);
  let returnTo: HTMLElement | null = null;
  const close = () => { overlay.classList.remove("open"); returnTo?.focus(); };
  const open = () => {
    returnTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    onOpen?.();
    overlay.classList.add("open");
    byId(closeId).focus();
  };
  if (openId) byId(openId).addEventListener("click", open);
  byId(closeId).addEventListener("click", close);
  overlay.addEventListener("click", (event) => { if (event.target === overlay) close(); });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && overlay.classList.contains("open")) close();
  });
  return open;
}

export function closeDialog(overlayId: string) {
  byId(overlayId).classList.remove("open");
}

export function makeOption(label: string, value: string): HTMLOptionElement {
  const option = document.createElement("option");
  option.textContent = label;
  option.value = value;
  return option;
}
