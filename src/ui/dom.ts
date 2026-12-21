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
