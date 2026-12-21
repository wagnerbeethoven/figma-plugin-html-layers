/** One layer as the HTML export sees it: its place in the tree, its final tag and its text. */
export interface ExportNode {
  depth: number;
  tag: string;
  text: string;
}

const VOID_TAGS = new Set(["img", "input", "hr", "br"]);
const INDENT = "  ";

export function escapeText(value: string): string {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

function openTag(tag: string, text: string): string {
  if (tag === "a") return '<a href="#">';
  if (tag === "img") return `<img src="" alt="${escapeText(text)}">`;
  if (tag === "input") return '<input type="text">';
  return `<${tag}>`;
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
      lines.push(pad + openTag(node.tag, node.text));
    } else if (!hasChildren) {
      lines.push(`${pad}${openTag(node.tag, node.text)}${escapeText(node.text)}</${node.tag}>`);
    } else {
      lines.push(pad + openTag(node.tag, node.text));
      open.push({ tag: node.tag, depth });
    }
  });
  closeTo(0);
  return lines.join("\n");
}
