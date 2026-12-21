import type { Locale } from "./i18n";
import type { RenameOptions } from "./path";

/** Maximum layers listed at once; keeps the list and the rename responsive. */
export const MAX_LAYERS = 2000;

export interface LayerInfo {
  id: string;
  name: string;
  type: string;
  depth: number;
  /** Tag the user picked, or null when the layer uses its automatic tag. */
  storedTag: string | null;
  defaultTag: string;
  /** Name this layer would get from "Rename". */
  preview: string;
  /** True when the layer still carries the name HTMLayers gave it, so it can be restored. */
  restorable: boolean;
}

export interface Prefs {
  locale?: Locale;
  opts?: RenameOptions;
}

/** UI → plugin. */
export type UiMessage =
  | { type: "init" }
  | { type: "set-options"; opts: RenameOptions }
  | { type: "set-locale"; locale: Locale }
  | { type: "set-tags"; tags: Array<{ id: string; tag: string }> }
  | { type: "rename"; ids: string[] }
  | { type: "restore"; ids: string[] }
  | { type: "close" };

/** Plugin → UI. */
export type PluginMessage =
  | { type: "prefs"; prefs: Prefs }
  | { type: "layers"; layers: LayerInfo[]; opts: RenameOptions; truncated: boolean }
  | { type: "renamed"; count: number }
  | { type: "restored"; count: number }
  | { type: "failed"; reason: string };
