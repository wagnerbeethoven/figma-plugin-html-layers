import type { AttributeName, Attrs } from "./attributes";
import type { TreeNode } from "./path";

/** Codes of the semantic checks; each has a message `issue.<code>` in the translations. */
export type IssueCode =
  | "multiple-h1"
  | "heading-skip"
  | "li-outside-list"
  | "dt-dd-outside-dl"
  | "row-outside-table"
  | "cell-outside-row"
  | "legend-outside-fieldset"
  | "figcaption-outside-figure"
  | "summary-outside-details"
  | "empty-interactive"
  | "img-without-alt"
  | "input-without-type";

export const ISSUE_CODES: readonly IssueCode[] = [
  "multiple-h1", "heading-skip", "li-outside-list", "dt-dd-outside-dl", "row-outside-table",
  "cell-outside-row", "legend-outside-fieldset", "figcaption-outside-figure", "summary-outside-details", "empty-interactive",
  "img-without-alt", "input-without-type",
];

export interface LintInput {
  /** Layers in document order (parents before children). */
  nodes: readonly TreeNode[];
  tagOf(node: TreeNode): string;
  /** True when the layer is a text layer with content. */
  hasText(node: TreeNode): boolean;
  /** Attributes of a layer as they will be exported (the user's, else the automatic ones). */
  attrsOf?(node: TreeNode): Attrs;
  /** Attributes the user turned on; a missing one is only reported while it is on. */
  enabledAttributes?: readonly AttributeName[];
}

const headingLevel = (tag: string) => (/^h[1-6]$/.test(tag) ? Number(tag[1]) : 0);

const requiresParent: ReadonlyArray<[string[], string[], IssueCode]> = [
  [["li"], ["ul", "ol", "menu"], "li-outside-list"],
  [["dt", "dd"], ["dl"], "dt-dd-outside-dl"],
  [["tr"], ["table", "thead", "tbody", "tfoot"], "row-outside-table"],
  [["td", "th"], ["tr"], "cell-outside-row"],
  [["legend"], ["fieldset"], "legend-outside-fieldset"],
  [["figcaption"], ["figure"], "figcaption-outside-figure"],
  [["summary"], ["details"], "summary-outside-details"],
];

/** Semantic problems per layer id. Only layers in `nodes` are reported; their parents are read for context. */
export function findIssues(input: LintInput): Map<string, IssueCode[]> {
  const issues = new Map<string, IssueCode[]>();
  const add = (node: TreeNode, code: IssueCode) => {
    const list = issues.get(node.id);
    if (list) { if (!list.includes(code)) list.push(code); } else issues.set(node.id, [code]);
  };

  const hasTextBelow = (node: TreeNode): boolean => {
    const stack: TreeNode[] = [node];
    while (stack.length) {
      const current = stack.pop()!;
      if (input.hasText(current)) return true;
      for (const child of current.children ?? []) stack.push(child);
    }
    return false;
  };

  const h1s = input.nodes.filter((node) => input.tagOf(node) === "h1");
  if (h1s.length > 1) for (const node of h1s) add(node, "multiple-h1");

  let lastLevel = 0;
  for (const node of input.nodes) {
    const tag = input.tagOf(node);
    const level = headingLevel(tag);
    if (level) {
      if (lastLevel && level > lastLevel + 1) add(node, "heading-skip");
      lastLevel = level;
    }

    if (input.attrsOf && input.enabledAttributes) {
      if (tag === "img" && input.enabledAttributes.includes("alt") && !input.attrsOf(node).alt) add(node, "img-without-alt");
      if (tag === "input" && input.enabledAttributes.includes("type") && !input.attrsOf(node).type) add(node, "input-without-type");
    }

    const parent = node.parent && node.parent.type !== "PAGE" && node.parent.type !== "DOCUMENT" ? node.parent : null;
    if (parent) {
      const parentTag = input.tagOf(parent);
      for (const [tags, allowed, code] of requiresParent) if (tags.includes(tag) && !allowed.includes(parentTag)) add(node, code);
    }

    if ((tag === "a" || tag === "button") && !hasTextBelow(node)) add(node, "empty-interactive");
  }
  return issues;
}
