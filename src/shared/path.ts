/**
 * Pure naming rules. No Figma API here, so the logic can be unit tested:
 * the backend adapts SceneNodes to `TreeNode` and supplies the tag lookups.
 */
import { DEFAULT_ATTRIBUTES, normalizeAttributeNames, type AttributeName } from "./attributes";
export interface RenameOptions {
  includeOriginalName: boolean;
  numberSiblings: boolean;
  separator: string;
  pathMode: "full" | "leaf";
  /** Segments kept from the end of the path; 0 keeps them all. */
  maxDepth: number;
  /** Attributes written after the tag, like `a(href=…)`; empty for none. */
  attributes: AttributeName[];
  skipInstances: boolean;
  skipHidden: boolean;
  skipLocked: boolean;
}

export const DEFAULT_OPTIONS: RenameOptions = {
  includeOriginalName: false,
  numberSiblings: false,
  separator: " > ",
  pathMode: "full",
  maxDepth: 0,
  attributes: [],
  skipInstances: false,
  skipHidden: false,
  skipLocked: false,
};

export const MAX_DEPTH_CHOICES: readonly number[] = [0, 1, 2, 3, 4, 5];

export const SEPARATORS: readonly string[] = [" > ", " / ", " → ", " . ", " _ ", " — "];

export const MAX_SEPARATOR_LENGTH = 10;

export interface TreeNode {
  id: string;
  name: string;
  type: string;
  parent: TreeNode | null;
  children?: readonly TreeNode[];
}

export interface PathSources {
  /** Tag shown and written for a node (stored tag, else the default for its type). */
  tagOf(node: TreeNode): string;
  /** Name to show in `[brackets]`: the layer's own name, never one this plugin wrote. */
  originalNameOf(node: TreeNode): string;
  /** Text added right after the tag, such as `(href=/home)`. Only asked for when the option is on. */
  attributesOf?(node: TreeNode, tag: string, enabled: readonly string[]): string;
}

/**
 * Accepts options from the UI or from storage. Settings added in later versions may be
 * missing and take their default; anything malformed rejects the whole object.
 */
export function normalizeOptions(value: unknown): RenameOptions | null {
  if (!value || typeof value !== "object") return null;
  const o = value as Record<string, unknown>;
  if (typeof o.includeOriginalName !== "boolean" || typeof o.numberSiblings !== "boolean") return null;
  if (typeof o.separator !== "string" || o.separator.length === 0 || o.separator.length > MAX_SEPARATOR_LENGTH) return null;
  if (o.pathMode !== "full" && o.pathMode !== "leaf") return null;
  const flag = (key: keyof RenameOptions): boolean | null => {
    if (o[key] === undefined) return DEFAULT_OPTIONS[key] as boolean;
    return typeof o[key] === "boolean" ? (o[key] as boolean) : null;
  };
  const skipInstances = flag("skipInstances"), skipHidden = flag("skipHidden"), skipLocked = flag("skipLocked");
  if (skipInstances === null || skipHidden === null || skipLocked === null) return null;
  // 1.2 saved a single on/off switch; it meant "href and alt".
  let attributes: AttributeName[];
  if (o.attributes === undefined) attributes = [];
  else if (typeof o.attributes === "boolean") attributes = o.attributes ? [...DEFAULT_ATTRIBUTES] : [];
  else if (Array.isArray(o.attributes)) attributes = normalizeAttributeNames(o.attributes);
  else return null;
  const maxDepth = o.maxDepth === undefined ? 0 : o.maxDepth;
  if (typeof maxDepth !== "number" || !Number.isInteger(maxDepth) || maxDepth < 0 || maxDepth > 20) return null;
  return {
    includeOriginalName: o.includeOriginalName, numberSiblings: o.numberSiblings, separator: o.separator, pathMode: o.pathMode,
    maxDepth, attributes, skipInstances, skipHidden, skipLocked,
  };
}

function isContainerRoot(node: TreeNode): boolean {
  return node.type === "PAGE" || node.type === "DOCUMENT";
}

/**
 * Returns a function that names nodes. Results are memoized, so naming a whole
 * tree costs one pass; build a new one after tags or names change.
 */
export function createPathBuilder(options: RenameOptions, sources: PathSources): (node: TreeNode) => string {
  const tags = new Map<string, string>();
  const segments = new Map<string, string>();
  const paths = new Map<string, string>();
  const positions = new Map<string, Map<string, { index: number; count: number }>>();

  const tagOf = (node: TreeNode) => {
    let tag = tags.get(node.id);
    if (tag === undefined) { tag = sources.tagOf(node); tags.set(node.id, tag); }
    return tag;
  };

  /** Position of `node` among siblings that share its tag, computed once per parent. */
  function position(node: TreeNode, parent: TreeNode) {
    let byNode = positions.get(parent.id);
    if (!byNode) {
      byNode = new Map();
      const seen = new Map<string, number>();
      const totals = new Map<string, number>();
      for (const sibling of parent.children ?? []) totals.set(tagOf(sibling), (totals.get(tagOf(sibling)) ?? 0) + 1);
      for (const sibling of parent.children ?? []) {
        const tag = tagOf(sibling);
        const index = (seen.get(tag) ?? 0) + 1;
        seen.set(tag, index);
        byNode.set(sibling.id, { index, count: totals.get(tag) ?? 1 });
      }
      positions.set(parent.id, byNode);
    }
    return byNode.get(node.id);
  }

  function segment(node: TreeNode): string {
    const cached = segments.get(node.id);
    if (cached !== undefined) return cached;
    const tag = tagOf(node);
    let part = tag;
    if (options.attributes.length && sources.attributesOf) part += sources.attributesOf(node, tag, options.attributes);
    const parent = node.parent;
    if (options.numberSiblings && parent && !isContainerRoot(parent)) {
      const place = position(node, parent);
      if (place && place.count > 1) part += ` · ${place.index}`;
    }
    if (options.includeOriginalName) {
      const original = sources.originalNameOf(node).trim();
      if (original && original !== tag) part += ` [${original}]`;
    }
    segments.set(node.id, part);
    return part;
  }

  function path(node: TreeNode): string {
    if (options.pathMode === "leaf" || options.maxDepth === 1) return segment(node);
    if (options.maxDepth > 1) {
      const parts = [segment(node)];
      for (let cur = node.parent; cur && !isContainerRoot(cur) && parts.length < options.maxDepth; cur = cur.parent) parts.unshift(segment(cur));
      return parts.join(options.separator);
    }
    const cached = paths.get(node.id);
    if (cached !== undefined) return cached;
    const parent = node.parent;
    const value = parent && !isContainerRoot(parent) ? path(parent) + options.separator + segment(node) : segment(node);
    paths.set(node.id, value);
    return value;
  }

  return path;
}
