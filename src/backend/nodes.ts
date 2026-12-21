import type { PathSources, TreeNode } from "../shared/path";
import { createTagResolver, type NameRule, type NodeFacts, type TagResolver } from "../shared/suggest";
import { isKnownTag } from "../shared/tags";

/** pluginData keys. A tag is only written when the user picks one. */
export const TAG_KEY = "html_tag";
/** The layer's own name before HTMLayers renamed it. */
export const ORIGINAL_NAME_KEY = "html_name_original";
/** The name HTMLayers wrote; if the layer still has it, ORIGINAL_NAME_KEY is trusted. */
export const WRITTEN_NAME_KEY = "html_name_written";

/** Value sent by the UI to drop the user's tag and go back to the automatic one. */
export const AUTO_TAG = "auto";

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

/** Stores the user's pick, or clears it for AUTO_TAG. Returns false for an unknown tag. */
export function persistTag(node: SceneNode, tag: string): boolean {
  if (tag === AUTO_TAG) { node.setPluginData(TAG_KEY, ""); return true; }
  if (!isKnownTag(tag)) return false;
  node.setPluginData(TAG_KEY, tag);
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

const IMAGE_SHAPES = new Set(["RECTANGLE", "ELLIPSE", "POLYGON", "STAR"]);

const BOLD_STYLE = /bold|black|heavy/i;

function isBold(node: TextNode): boolean {
  const font = node.fontName;
  return typeof font === "object" && font !== null && BOLD_STYLE.test(font.style);
}

function hasLink(node: TextNode): boolean {
  if (!node.characters.length) return false;
  try {
    return !!node.getRangeHyperlink(0, node.characters.length);
  } catch {
    return false;
  }
}

function hasVisible(paints: unknown, type?: string): boolean {
  return Array.isArray(paints) && paints.some((paint) => paint.visible !== false && (!type || paint.type === type));
}

export function factsOf(tree: TreeNode): NodeFacts {
  const node = scene(tree);
  if (node.type === "TEXT") {
    const size = node.fontSize;
    return { fontSize: typeof size === "number" ? size : undefined, textLength: node.characters.length, bold: isBold(node), linked: hasLink(node) };
  }
  const facts: NodeFacts = {};
  if (typeof node.width === "number") { facts.width = node.width; facts.height = node.height; }
  if ("cornerRadius" in node) facts.rounded = typeof node.cornerRadius === "number" ? node.cornerRadius > 0 : node.cornerRadius !== undefined;
  if ("strokes" in node) facts.bordered = hasVisible(node.strokes) && (typeof node.strokeWeight !== "number" || node.strokeWeight > 0);
  if ("fills" in node) {
    facts.filled = hasVisible(node.fills, "SOLID");
    if (IMAGE_SHAPES.has(node.type)) facts.imageFill = hasVisible(node.fills, "IMAGE");
  }
  return facts;
}

const HREF_SEARCH_LIMIT = 40;

/** Link target of the first text layer at or below `node`, if the text carries a hyperlink. */
function hrefBelow(root: SceneNode): string | undefined {
  const stack: SceneNode[] = [root];
  let looked = 0;
  while (stack.length && looked++ < HREF_SEARCH_LIMIT) {
    const node = stack.shift()!;
    if (node.type === "TEXT" && node.characters.length) {
      try {
        const link = node.getRangeHyperlink(0, node.characters.length);
        if (link && typeof link === "object" && "value" in link) return String(link.value);
      } catch { /* mixed or unavailable */ }
    }
    if ("children" in node) stack.push(...node.children);
  }
  return undefined;
}

const ATTRIBUTE_MAX = 40;
const clip = (value: string) => (value.length > ATTRIBUTE_MAX ? value.slice(0, ATTRIBUTE_MAX - 1) + "…" : value);

function attributesOf(tree: TreeNode, tag: string): string {
  const node = scene(tree);
  if (tag === "a") {
    const href = hrefBelow(node);
    return href ? `(href=${clip(href)})` : "";
  }
  if (tag === "img") {
    const alt = ownName(node).trim();
    return alt ? `(alt=${clip(alt)})` : "";
  }
  return "";
}

export interface Resolution {
  tags: TagResolver;
  sources: PathSources;
}

/** Tag lookups and naming sources for one pass over the tree. Build a new one after tags, rules or names change. */
export function createResolution(rules: readonly NameRule[]): Resolution {
  const tags = createTagResolver({
    stored: (node) => storedTag(scene(node)),
    facts: factsOf,
    nameOf: (node) => ownName(scene(node)),

    rules,
  });
  return {
    tags,
    sources: {
      tagOf: tags.effective,
      originalNameOf: (node) => ownName(scene(node)),
      attributesOf,
    },
  };
}
