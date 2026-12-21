import type { Locale } from "./i18n";
import type { Attrs } from "./attributes";
import type { IssueCode } from "./lint";
import type { RenameOptions } from "./path";
import type { NameRule, SuggestionReason } from "./suggest";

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
  /** Why `defaultTag` was suggested. */
  reason: SuggestionReason;
  /** Name this layer would get from "Rename". */
  preview: string;
  /** True when the layer still carries the name HTMLayers gave it, so it can be restored. */
  restorable: boolean;
  /** True when the layer has listed children, so the list can collapse it. */
  hasChildren: boolean;
  /** Attributes the user set on this layer (from its annotation). */
  attrs: Attrs;
  /** Attributes the plugin worked out itself; `attrs` wins over these. */
  autoAttrs: Attrs;
  /** First 200 characters of a text layer, for the HTML export. Empty for other layers. */
  text: string;
  /** Semantic problems with this layer's tag in its place in the tree. */
  issues: IssueCode[];
}

/** A rename made in this session, newest first. */
export interface HistoryEntry {
  id: string;
  before: string;
  after: string;
}

export const MAX_HISTORY = 200;

export interface Prefs {
  locale?: Locale;
  opts?: RenameOptions;
  rules?: NameRule[];
  /** True once the welcome strip was dismissed. */
  onboarded?: boolean;
  /** Whether the options panel is open. */
  optionsOpen?: boolean;
}

/** UI → plugin. */
export type UiMessage =
  | { type: "init" }
  | { type: "set-options"; opts: RenameOptions }
  | { type: "set-locale"; locale: Locale }
  | { type: "set-rules"; rules: NameRule[] }
  | { type: "set-onboarded" }
  | { type: "set-options-open"; open: boolean }
  | { type: "resize-window"; mode: "default" | "maximized" }
  | { type: "set-attrs"; id: string; attrs: Attrs }
  | { type: "set-tags"; tags: Array<{ id: string; tag: string }> }
  | { type: "rename"; ids: string[] }
  | { type: "restore"; ids: string[] }
  | { type: "close" };

/** Plugin → UI. */
export type PluginMessage =
  | { type: "prefs"; prefs: Prefs }
  | { type: "layers"; layers: LayerInfo[]; opts: RenameOptions; truncated: boolean }
  | { type: "history"; entries: HistoryEntry[] }
  | { type: "attrs-saved"; annotated: boolean }
  | { type: "renamed"; count: number }
  | { type: "restored"; count: number }
  | { type: "failed"; reason: string };
