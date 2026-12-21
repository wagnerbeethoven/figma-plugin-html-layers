import { findIssues } from "../shared/lint";
import { createPathBuilder, type RenameOptions } from "../shared/path";
import { MAX_LAYERS, type LayerInfo } from "../shared/protocol";
import type { NameRule } from "../shared/suggest";
import { autoAttrs, explicitAttrs } from "./attrs";
import { factsOf, isRestorable, storedTag, toTree } from "./nodes";
import { createResolution } from "./resolution";

/** True when the options say this layer and everything below it stays out of the list. */
function isSkipped(node: SceneNode, options: RenameOptions): boolean {
  return (options.skipHidden && !node.visible) || (options.skipLocked && node.locked);
}

/** Lists the selection depth-first (parents before children), up to MAX_LAYERS. */
export function collectLayers(selection: readonly SceneNode[], options: RenameOptions, rules: readonly NameRule[]): { layers: LayerInfo[]; truncated: boolean } {
  const { tags, sources } = createResolution(rules);
  const pathOf = createPathBuilder(options, sources);
  const listed: SceneNode[] = [];
  const depths: number[] = [];
  let truncated = false;

  const stack: Array<{ node: SceneNode; depth: number }> = [];
  for (let i = selection.length - 1; i >= 0; i--) stack.push({ node: selection[i], depth: 0 });

  while (stack.length) {
    const { node, depth } = stack.pop()!;
    if (isSkipped(node, options)) continue;
    if (listed.length >= MAX_LAYERS) { truncated = true; break; }
    listed.push(node);
    depths.push(depth);
    if ("children" in node && !(options.skipInstances && node.type === "INSTANCE")) {
      const children = node.children;
      for (let i = children.length - 1; i >= 0; i--) stack.push({ node: children[i], depth: depth + 1 });
    }
  }

  const explicit = new Map(listed.map((node) => [node.id, explicitAttrs(node)]));
  const automatic = new Map(listed.map((node) => [node.id, autoAttrs(node, tags.effective(toTree(node)))]));

  const issues = findIssues({
    nodes: listed.map(toTree),
    tagOf: tags.effective,
    hasText: (node) => (factsOf(node).textLength ?? 0) > 0,
    attrsOf: (node) => ({ ...automatic.get(node.id), ...explicit.get(node.id) }),
    enabledAttributes: options.attributes,
  });

  const layers = listed.map((node, i): LayerInfo => ({
    id: node.id,
    name: node.name,
    type: node.type,
    depth: depths[i],
    storedTag: storedTag(node),
    defaultTag: tags.suggest(toTree(node)),
    reason: tags.reasonOf(toTree(node)),
    preview: pathOf(toTree(node)),
    restorable: isRestorable(node),
    hasChildren: "children" in node && node.children.length > 0 && !(options.skipInstances && node.type === "INSTANCE"),
    attrs: explicit.get(node.id) ?? {},
    autoAttrs: automatic.get(node.id) ?? {},
    text: node.type === "TEXT" ? node.characters.slice(0, 200) : "",
    issues: issues.get(node.id) ?? [],
  }));
  return { layers, truncated };
}
