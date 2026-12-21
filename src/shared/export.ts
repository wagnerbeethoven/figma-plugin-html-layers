import { ATTRIBUTE_NAMES, type Attrs } from "./attributes";

/** One layer as the HTML export sees it: its place in the tree, its final tag, its text and its attributes. */
export interface ExportNode {
  depth: number;
  tag: string;
  text: string;
  attrs?: Attrs;
}

const VOID_TAGS = new Set(["img", "input", "hr", "br"]);
const INDENT = "  ";

export function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

const quote = (name: string, value: string) => ` ${name}="${escapeText(value)}"`;

function openTag(tag: string, text: string, attrs: Attrs = {}): string {
  let head = "";
  const handled = new Set<string>();
  const put = (name: keyof Attrs, fallback?: string) => {
    const value = attrs[name] ?? fallback;
    handled.add(name);
    if (value !== undefined) head += quote(name, value);
  };
  if (tag === "a") put("href", "#");
  // No alt at all is not the same as alt="" (decorative), so it is only written when there is text for it.
  if (tag === "img") { head += ' src=""'; if (attrs.alt || text) put("alt", text); }
  if (tag === "input") put("type", "text");
  for (const name of ATTRIBUTE_NAMES) if (!handled.has(name) && attrs[name]) head += quote(name, attrs[name]!);
  return `<${tag}${head}>`;
}

/**
 * Builds a skeleton from layers listed depth-first: tags nest by depth, text layers keep their text.
 * The first node sets the base depth, so a partial scope still starts at the left margin.
 */
export function toHtml(nodes: readonly ExportNode[]): string {
  if (!nodes.length) return "";
  const base = Math.min(...nodes.map((node) => node.depth));
  const lines: string[] = [];
  const open: Array<{ tag: string; depth: number }> = [];

  const closeTo = (depth: number) => {
    while (open.length && open[open.length - 1].depth >= depth) {
      const top = open.pop()!;
      lines.push(`${INDENT.repeat(open.length)}</${top.tag}>`);
    }
  };

  nodes.forEach((node, i) => {
    const depth = node.depth - base;
    closeTo(depth);
    const pad = INDENT.repeat(open.length);
    const next = nodes[i + 1];
    const hasChildren = !!next && next.depth - base > depth;
    if (VOID_TAGS.has(node.tag)) {
      lines.push(pad + openTag(node.tag, node.text, node.attrs));
    } else if (!hasChildren) {
      lines.push(`${pad}${openTag(node.tag, node.text, node.attrs)}${escapeText(node.text)}</${node.tag}>`);
    } else {
      lines.push(pad + openTag(node.tag, node.text, node.attrs));
      open.push({ tag: node.tag, depth });
    }
  });
  closeTo(0);
  return lines.join("\n");
}
