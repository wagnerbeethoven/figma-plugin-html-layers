import { formatAttributeLines, formatNameAttributes, inputTypeFromName, mergeAttributeLines, normalizeAttrs, parseAttributeLines, type Attrs } from "../shared/attributes";
import { ruleStem } from "../shared/learn";
import type { TreeNode } from "../shared/path";
import { words } from "../shared/suggest";
import { hrefBelow, ownName, scene } from "./nodes";

/** Fallback store for attributes, used only when the layer cannot hold an annotation. */
export const ATTRS_KEY = "html_attrs";

function annotationText(annotation: Annotation): string {
  return annotation.label ?? annotation.labelMarkdown ?? "";
}

/** Attributes written as `name=value` lines in the layer's Figma annotations. */
function annotationAttrs(node: SceneNode): Attrs {
  if (!("annotations" in node)) return {};
  try {
    const attrs: Attrs = {};
    for (const annotation of node.annotations ?? []) Object.assign(attrs, parseAttributeLines(annotationText(annotation)));
    return attrs;
  } catch {
    return {};
  }
}

function storedAttrs(node: SceneNode): Attrs {
  const raw = node.getPluginData(ATTRS_KEY);
  if (!raw) return {};
  try { return normalizeAttrs(JSON.parse(raw)); } catch { return {}; }
}

/** What the user set on the layer: annotation lines, under the plugin's own fallback copy. */
export function explicitAttrs(node: SceneNode): Attrs {
  // The plugin copy exists only after an annotation could not be written, so it is the newer one.
  return { ...annotationAttrs(node), ...storedAttrs(node) };
}

/** What the plugin can work out from the layer: link target, image alt, input type. */
export function autoAttrs(node: SceneNode, tag: string): Attrs {
  if (tag === "a") {
    const href = hrefBelow(node);
    return href ? normalizeAttrs({ href }) : {};
  }
  if (tag === "img") {
    const name = ownName(node);
    // Figma's default names ("Rectangle 5") would make a useless alt text.
    return ruleStem(name) ? normalizeAttrs({ alt: name }) : {};
  }
  if (tag === "input") {
    const type = inputTypeFromName(words(ownName(node)));
    return type ? { type } : {};
  }
  return {};
}

export const effectiveAttrs = (node: SceneNode, tag: string): Attrs => ({ ...autoAttrs(node, tag), ...explicitAttrs(node) });

export function attributesOf(tree: TreeNode, tag: string, enabled: readonly string[]): string {
  const node = scene(tree);
  return formatNameAttributes(effectiveAttrs(node, tag), enabled);
}

/**
 * Saves the user's attributes on a layer. They go into a Figma annotation, so developers see them in Dev Mode;
 * if the layer cannot take annotations they are kept in plugin data instead. Returns true when annotated.
 */
export function writeAttrs(node: SceneNode, attrs: Attrs): boolean {
  const clean = normalizeAttrs(attrs);
  try {
    if (!("annotations" in node)) throw new Error("no annotations");
    const list = [...(node.annotations ?? [])];
    // The annotation that holds attribute lines, in whichever text field they were read from.
    const index = list.findIndex((annotation) => Object.keys(parseAttributeLines(annotationText(annotation))).length > 0);
    if (index >= 0) {
      const annotation = list[index];
      const field = annotation.label !== undefined ? "label" : "labelMarkdown";
      const text = mergeAttributeLines(annotationText(annotation), clean);
      if (text) list[index] = { ...annotation, [field]: text };
      else if (annotation.properties?.length) {
        // Design properties pinned on this annotation are not ours to delete.
        const { label: _label, labelMarkdown: _markdown, ...rest } = annotation;
        list[index] = rest;
      } else list.splice(index, 1);
    } else if (Object.keys(clean).length) {
      list.push({ label: formatAttributeLines(clean) });
    }
    node.annotations = list;
    node.setPluginData(ATTRS_KEY, "");
    return true;
  } catch {
    node.setPluginData(ATTRS_KEY, Object.keys(clean).length ? JSON.stringify(clean) : "");
    return false;
  }
}

