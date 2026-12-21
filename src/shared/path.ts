/**
 * Pure naming rules. No Figma API here, so the logic can be unit tested:
 * the backend adapts SceneNodes to `TreeNode` and supplies the tag lookups.
 */
export interface RenameOptions {
  includeOriginalName: boolean;
  numberSiblings: boolean;
  separator: string;
  pathMode: "full" | "leaf";
}

export const DEFAULT_OPTIONS: RenameOptions = {
  includeOriginalName: false,
  numberSiblings: false,
  separator: " > ",
  pathMode: "full",
};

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
}

export function isValidOptions(value: unknown): value is RenameOptions {
  if (!value || typeof value !== "object") return false;
  const o = value as Record<string, unknown>;
  return (
    typeof o.includeOriginalName === "boolean" &&
    typeof o.numberSiblings === "boolean" &&
    typeof o.separator === "string" && o.separator.length > 0 && o.separator.length <= MAX_SEPARATOR_LENGTH &&
    (o.pathMode === "full" || o.pathMode === "leaf")
  );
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
    if (options.pathMode === "leaf") return segment(node);
    const cached = paths.get(node.id);
    if (cached !== undefined) return cached;
    const parent = node.parent;
    const value = parent && !isContainerRoot(parent) ? path(parent) + options.separator + segment(node) : segment(node);
    paths.set(node.id, value);
    return value;
  }

  return path;
}
