import { defaultTagFor, isKnownTag } from "../shared/tags";
import type { PathSources, TreeNode } from "../shared/path";

/** pluginData keys. Only non-default tags are written. */
export const TAG_KEY = "html_tag";
/** The layer's own name before HTMLayers renamed it. */
export const ORIGINAL_NAME_KEY = "html_name_original";
/** The name HTMLayers wrote; if the layer still has it, ORIGINAL_NAME_KEY is trusted. */
export const WRITTEN_NAME_KEY = "html_name_written";

export function isSceneNode(node: BaseNode | null): node is SceneNode {
  return !!node && node.type !== "PAGE" && node.type !== "DOCUMENT";
}

export function toTree(node: SceneNode): TreeNode {
  return node as unknown as TreeNode;
}

function scene(node: TreeNode): SceneNode {
  return node as unknown as SceneNode;
}

export function storedTag(node: SceneNode): string | null {
  return node.getPluginData(TAG_KEY) || null;
}

/** Writes the tag only when it differs from the automatic one. */
export function persistTag(node: SceneNode, tag: string): boolean {
  if (!isKnownTag(tag)) return false;
  node.setPluginData(TAG_KEY, tag === defaultTagFor(node.type) ? "" : tag);
  return true;
}

/** The layer's own name; a name this plugin wrote is swapped for what it replaced. */
export function ownName(node: SceneNode): string {
  const written = node.getPluginData(WRITTEN_NAME_KEY);
  if (written && node.name === written) return node.getPluginData(ORIGINAL_NAME_KEY) || node.name;
  return node.name;
}

export function isRestorable(node: SceneNode): boolean {
  const written = node.getPluginData(WRITTEN_NAME_KEY);
  return !!written && node.name === written;
}

export const pathSources: PathSources = {
  tagOf: (node) => storedTag(scene(node)) || defaultTagFor(node.type),
  originalNameOf: (node) => ownName(scene(node)),
};
