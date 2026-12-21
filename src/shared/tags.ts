/** HTML tags offered by the plugin, grouped for the dropdowns. */
export interface TagGroup {
  key: "structural" | "text" | "list" | "interactive" | "media" | "table" | "semantic";
  tags: readonly string[];
}

export const TAG_GROUPS: readonly TagGroup[] = [
  { key: "structural", tags: ["div", "section", "article", "aside", "main", "header", "footer", "nav", "hr"] },
  { key: "text", tags: ["p", "span", "h1", "h2", "h3", "h4", "h5", "h6", "blockquote", "cite", "code", "pre", "kbd", "abbr", "strong", "em", "small", "mark", "del", "ins", "sub", "sup"] },
  { key: "list", tags: ["ul", "ol", "li", "dl", "dt", "dd"] },
  { key: "interactive", tags: ["a", "button", "form", "input", "label", "select", "textarea", "fieldset", "legend", "output"] },
  { key: "media", tags: ["img", "figure", "figcaption", "video", "audio", "svg", "canvas", "picture"] },
  { key: "table", tags: ["table", "thead", "tbody", "tfoot", "tr", "th", "td", "caption"] },
  { key: "semantic", tags: ["address", "time", "details", "summary", "dialog", "menu"] },
];

const KNOWN_TAGS: ReadonlySet<string> = new Set(TAG_GROUPS.flatMap((group) => group.tags));

export function isKnownTag(tag: unknown): tag is string {
  return typeof tag === "string" && KNOWN_TAGS.has(tag);
}

/** Tag for a node type when nothing better is known (the suggester starts from this). */
export function defaultTagFor(nodeType: string): string {
  switch (nodeType) {
    case "TEXT":
      return "span";
    case "VECTOR":
    case "BOOLEAN_OPERATION":
    case "STAR":
    case "LINE":
    case "ELLIPSE":
    case "POLYGON":
      return "svg";
    case "COMPONENT":
    case "COMPONENT_SET":
      return "section";
    default:
      return "div";
  }
}
