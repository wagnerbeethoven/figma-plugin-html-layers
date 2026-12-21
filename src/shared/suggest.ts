import type { TreeNode } from "./path";
import { defaultTagFor, isKnownTag } from "./tags";

/** What the suggester needs to know about a layer beyond its type and name. */
export interface NodeFacts {
  fontSize?: number;
  textLength?: number;
  /** True for a shape with an image fill. */
  imageFill?: boolean;
  /** Text only: semibold or heavier. */
  bold?: boolean;
  /** Text only: carries a hyperlink. */
  linked?: boolean;
  /** Boxes only (not text): size in pixels. */
  width?: number;
  height?: number;
  /** Boxes only: has rounded corners, a visible stroke, a visible solid fill. */
  rounded?: boolean;
  bordered?: boolean;
  filled?: boolean;
}

/** A user rule: a layer whose name contains `pattern` gets `tag`. */
export interface NameRule {
  pattern: string;
  tag: string;
}

export const MAX_RULES = 50;
export const MAX_PATTERN_LENGTH = 60;

export function normalizeRules(value: unknown): NameRule[] {
  if (!Array.isArray(value)) return [];
  const rules: NameRule[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object") continue;
    const { pattern, tag } = entry as Record<string, unknown>;
    if (typeof pattern !== "string" || !isKnownTag(tag)) continue;
    const clean = pattern.trim().toLowerCase();
    if (clean && clean.length <= MAX_PATTERN_LENGTH && !rules.some((rule) => rule.pattern === clean)) rules.push({ pattern: clean, tag });
    if (rules.length >= MAX_RULES) break;
  }
  return rules;
}

/** "NavBar_main-v2" → "nav bar main v2": words the keyword rules can match. */
export function words(name: string): string {
  return name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-./\\:]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .toLowerCase();
}

const CONTAINER_TYPES = new Set(["FRAME", "GROUP", "COMPONENT", "COMPONENT_SET", "INSTANCE", "SECTION"]);
const SHAPE_TYPES = new Set(["RECTANGLE", "ELLIPSE", "POLYGON", "STAR"]);
const LIST_TAGS = new Set(["ul", "ol", "menu"]);
const TABLE_TAGS = new Set(["table", "thead", "tbody", "tfoot"]);

/** Keyword → tag, tried in order against the layer's words. */
const NAME_RULES: ReadonlyArray<[RegExp, string]> = [
  [/\b(list item|listitem|item de lista|item da lista|item de la lista)\b/, "li"],
  [/\b(steps|passos|pasos|ordered|numbered|numerada|numerado)\b/, "ol"],
  [/\b(list|lista)\b/, "ul"],
  [/\b(breadcrumb|breadcrumbs|pagination|paginacao|paginacion|migalhas)\b/, "nav"],
  [/\b(divider|separator|separador|divisor)\b/, "hr"],
  [/\b(checkbox|radio|switch|toggle|slider)\b/, "input"],
  [/\b(dropdown|select|combobox)\b/, "select"],
  [/\b(accordion|details|acordeao|acordeon)\b/, "details"],
  [/\b(quote|blockquote|testimonials?|citacao|cita|depoimentos?|testimonios?)\b/, "blockquote"],
  [/\b(address|endereco|direccion)\b/, "address"],
  [/\b(badge|chip|pill)\b/, "span"],
  [/\bfigure\b/, "figure"],
  [/\b(button|btn|cta|botao|boton)\b/, "button"],
  [/\b(link|anchor|enlace)\b/, "a"],
  [/\b(navbar|nav bar|navigation|navegacao|navegacion|nav|menu)\b/, "nav"],
  [/\b(header|topbar|top bar|app bar|appbar|cabecalho|cabecera|encabezado|topo)\b/, "header"],
  [/\b(footer|rodape|pie de pagina)\b/, "footer"],
  [/\b(sidebar|side bar|aside|barra lateral|lateral)\b/, "aside"],
  [/\bmain\b/, "main"],
  [/\b(section|secao|seccion)\b/, "section"],
  [/\b(article|card|post|cartao|tarjeta|artigo|articulo|postagem|publicacion)\b/, "article"],
  [/\b(form|formulario)\b/, "form"],
  [/\btextarea\b/, "textarea"],
  [/\b(input|text field|textfield|campo de texto|campo)\b/, "input"],
  [/\b(label|rotulo|etiqueta)\b/, "label"],
  [/\b(dialog|modal|popup|dialogo)\b/, "dialog"],
  [/\b(table|tabela|tabla)\b/, "table"],
  [/\bvideo\b/, "video"],
  [/\b(image|img|photo|picture|thumbnail|avatar|cover|imagem|imagen|foto|miniatura|capa|portada)\b/, "img"],
  [/\b(icon|icone|icono)\b/, "svg"],
  [/\b(hero|banner)\b/, "section"],
];

/** For text layers the name usually mirrors the content, so only a layer named exactly like the role counts. */
const TEXT_NAMES: Record<string, string> = {
  heading: "h2", headline: "h2", title: "h2", subtitle: "h3", paragraph: "p", body: "p", description: "p", label: "label", link: "a", caption: "small",
  titulo: "h2", subtitulo: "h3", paragrafo: "p", parrafo: "p", descricao: "p", descripcion: "p", legenda: "small", leyenda: "small", texto: "p", rotulo: "label", etiqueta: "label", enlace: "a",
};

export function headingForFontSize(size: number): string | undefined {
  if (size >= 40) return "h1";
  if (size >= 32) return "h2";
  if (size >= 24) return "h3";
  return undefined;
}

export interface TagResolverInput {
  /** Tag the user picked for a layer, if any. */
  stored(node: TreeNode): string | null;
  facts(node: TreeNode): NodeFacts;
  /** The layer's own name. A name this plugin wrote must not feed the next suggestion. Defaults to `node.name`. */
  nameOf?(node: TreeNode): string;
  rules?: readonly NameRule[];
}

export interface TagResolver {
  /** What the plugin would pick without the user's choice. */
  suggest(node: TreeNode): string;
  /** The user's choice, else the suggestion. */
  effective(node: TreeNode): string;
}

export function createTagResolver(input: TagResolverInput): TagResolver {
  const rules = input.rules ?? [];
  const nameOf = input.nameOf ?? ((node: TreeNode) => node.name);
  const stripNumber = (node: TreeNode) => words(nameOf(node)).replace(/\s*\d+$/, "");
  const suggestions = new Map<string, string>();
  const effectives = new Map<string, string>();

  function parentTag(node: TreeNode): string | undefined {
    const parent = node.parent;
    return parent && parent.type !== "PAGE" && parent.type !== "DOCUMENT" ? effective(parent) : undefined;
  }

  /** A frame whose children are three or more containers with the same name looks like a list. */
  function looksLikeList(node: TreeNode): boolean {
    const children = node.children ?? [];
    if (children.length < 3 || !CONTAINER_TYPES.has(node.type)) return false;
    if (!children.every((child) => CONTAINER_TYPES.has(child.type))) return false;
    const first = stripNumber(children[0]);
    return first !== "" && children.every((child) => stripNumber(child) === first);
  }

  /** The words a layer is matched by. A variant of a component set takes the set's name ("Size=L" says nothing). */
  const labelOf = (node: TreeNode) => (node.parent && node.parent.type === "COMPONENT_SET" ? nameOf(node.parent) : nameOf(node));

  /** A small rounded, filled or outlined box holding one short text and at most one icon. */
  function looksLikeButton(node: TreeNode): boolean {
    if (node.type !== "FRAME" && node.type !== "INSTANCE" && node.type !== "COMPONENT") return false;
    const facts = input.facts(node);
    if (!facts.rounded || !(facts.filled || facts.bordered)) return false;
    const { width = 0, height = 0 } = facts;
    if (width > 320 || height < 24 || height > 64) return false;
    const children = node.children ?? [];
    const texts = children.filter((child) => child.type === "TEXT");
    const others = children.filter((child) => child.type !== "TEXT");
    if (texts.length !== 1 || others.length > 1) return false;
    const length = input.facts(texts[0]).textLength ?? 0;
    if (length < 1 || length > 30) return false;
    return others.every((child) => (input.facts(child).width ?? 0) <= 32);
  }

  function looksLikeDivider(node: TreeNode): boolean {
    if (node.type === "LINE") return true;
    if (node.type !== "RECTANGLE") return false;
    const { width = 0, height = 0 } = input.facts(node);
    return Math.min(width, height) > 0 && Math.min(width, height) <= 2 && Math.max(width, height) >= 8;
  }

  function compute(node: TreeNode): string {
    const name = words(labelOf(node));
    const isText = node.type === "TEXT";

    const rule = rules.find((r) => name.includes(r.pattern));
    if (rule) return rule.tag;

    const parent = parentTag(node);
    if (isText) {
      const facts = input.facts(node);
      const exact = TEXT_NAMES[name];
      if (exact) return exact;
      if (parent && LIST_TAGS.has(parent)) return "li";
      if (facts.linked) return "a";
      if (facts.fontSize !== undefined && (facts.textLength ?? 0) <= 80) {
        const heading = headingForFontSize(facts.fontSize);
        if (heading) return heading;
        if (facts.bold && facts.fontSize >= 18 && (facts.textLength ?? 0) <= 60) return "h4";
      }
      return (facts.textLength ?? 0) > 80 ? "p" : "span";
    }

    for (const [pattern, tag] of NAME_RULES) if (pattern.test(name)) return tag;
    if (/\brow\b/.test(name) && parent && TABLE_TAGS.has(parent)) return "tr";
    if (/\bcell\b/.test(name) && parent === "tr") return "td";
    if (parent && LIST_TAGS.has(parent)) return "li";
    if (SHAPE_TYPES.has(node.type) && input.facts(node).imageFill) return "img";
    if (looksLikeDivider(node)) return "hr";
    if (looksLikeButton(node)) return "button";
    if (looksLikeList(node)) return "ul";
    return defaultTagFor(node.type);
  }

  function suggest(node: TreeNode): string {
    let tag = suggestions.get(node.id);
    if (tag === undefined) { tag = compute(node); suggestions.set(node.id, tag); }
    return tag;
  }

  function effective(node: TreeNode): string {
    let tag = effectives.get(node.id);
    if (tag === undefined) {
      const stored = input.stored(node);
      tag = stored && isKnownTag(stored) ? stored : suggest(node);
      effectives.set(node.id, tag);
    }
    return tag;
  }

  return { suggest, effective };
}
