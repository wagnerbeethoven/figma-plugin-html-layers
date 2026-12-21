import { createPathBuilder, type RenameOptions } from "../shared/path";
import { MAX_LAYERS, type LayerInfo } from "../shared/protocol";
import { defaultTagFor } from "../shared/tags";
import { isRestorable, pathSources, storedTag, toTree } from "./nodes";

/** Lists the selection depth-first (parents before children), up to MAX_LAYERS. */
export function collectLayers(selection: readonly SceneNode[], options: RenameOptions): { layers: LayerInfo[]; truncated: boolean } {
  const pathOf = createPathBuilder(options, pathSources);
  const layers: LayerInfo[] = [];
  let truncated = false;

  const stack: Array<{ node: SceneNode; depth: number }> = [];
  for (let i = selection.length - 1; i >= 0; i--) stack.push({ node: selection[i], depth: 0 });

  while (stack.length) {
    if (layers.length >= MAX_LAYERS) { truncated = true; break; }
    const { node, depth } = stack.pop()!;
    layers.push({
      id: node.id,
      name: node.name,
      type: node.type,
      depth,
      storedTag: storedTag(node),
      defaultTag: defaultTagFor(node.type),
      preview: pathOf(toTree(node)),
      restorable: isRestorable(node),
    });
    if ("children" in node) {
      const children = node.children;
      for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], depth: depth + 1 });
    }
  }
  return { layers, truncated };
}
