import { de } from "./vocab/de";
import { en } from "./vocab/en";
import { es } from "./vocab/es";
import { fr } from "./vocab/fr";
import { it } from "./vocab/it";
import { pt } from "./vocab/pt";

/** Terms per concept, for one language. A missing concept adds nothing. */
export interface Vocabulary {
  /** Words in a layer's name that point to a tag. */
  concepts: Partial<Record<ConceptId, readonly string[]>>;
  /** Names a text layer carries when it is named exactly like its role. */
  textRoles: Partial<Record<TextRoleId, readonly string[]>>;
}

/** Concepts in match order: the first concept with a term in the name wins. */
export const CONCEPTS = [
  ["listItem", "li"],
  ["steps", "ol"],
  ["list", "ul"],
  ["breadcrumb", "nav"],
  ["divider", "hr"],
  ["toggle", "input"],
  ["dropdown", "select"],
  ["accordion", "details"],
  ["quote", "blockquote"],
  ["address", "address"],
  ["badge", "span"],
  ["figure", "figure"],
  ["button", "button"],
  ["link", "a"],
  ["nav", "nav"],
  ["header", "header"],
  ["footer", "footer"],
  ["aside", "aside"],
  ["main", "main"],
  ["section", "section"],
  ["article", "article"],
  ["textarea", "textarea"],
  ["input", "input"],
  ["form", "form"],
  ["label", "label"],
  ["dialog", "dialog"],
  ["table", "table"],
  ["video", "video"],
  ["audio", "audio"],
  ["image", "img"],
  ["icon", "svg"],
  ["time", "time"],
  ["hero", "section"],
] as const;

export const TEXT_ROLES = [
  ["heading", "h2"],
  ["subtitle", "h3"],
  ["paragraph", "p"],
  ["label", "label"],
  ["link", "a"],
  ["caption", "small"],
] as const;

export type ConceptId = (typeof CONCEPTS)[number][0];
export type TextRoleId = (typeof TEXT_ROLES)[number][0];

export const VOCABULARIES: Readonly<Record<string, Vocabulary>> = { en, pt, es, fr, de, it };

/** Lowercase, without accents, "ß" as "ss": the form names and terms are compared in. */
export function normalizeText(value: string): string {
  return value.replace(/ß/g, "ss").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

const escapeRegex = (term: string) => term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

function termsOf(pick: (vocabulary: Vocabulary) => readonly string[] | undefined): string[] {
  const seen = new Set<string>();
  for (const vocabulary of Object.values(VOCABULARIES)) for (const term of pick(vocabulary) ?? []) seen.add(normalizeText(term));
  return [...seen].sort((a, b) => b.length - a.length);
}

/** [pattern, tag] pairs in match order. A term matches whole words, with an optional plural. */
export function buildNameRules(): Array<[RegExp, string]> {
  const rules: Array<[RegExp, string]> = [];
  for (const [id, tag] of CONCEPTS) {
    const terms = termsOf((vocabulary) => vocabulary.concepts[id]);
    if (terms.length) rules.push([new RegExp(`\\b(?:${terms.map(escapeRegex).join("|")})(?:e?s)?\\b`), tag]);
  }
  return rules;
}

/** Exact text-layer names → tag. */
export function buildTextRoles(): Record<string, string> {
  // No prototype: a layer named "constructor" must not find an inherited function.
  const roles: Record<string, string> = Object.create(null);
  for (const [id, tag] of TEXT_ROLES) for (const term of termsOf((vocabulary) => vocabulary.textRoles[id])) roles[term] = tag;
  return roles;
}
