/** HTML attributes a layer can carry in its name and in the HTML export. The user picks which ones count. */
export const ATTRIBUTE_NAMES = ["href", "alt", "role", "aria-label", "type", "id", "title", "name"] as const;
export type AttributeName = (typeof ATTRIBUTE_NAMES)[number];
export type Attrs = Partial<Record<AttributeName, string>>;

/** What "turn attributes on" means for settings saved before 1.3. */
export const DEFAULT_ATTRIBUTES: readonly AttributeName[] = ["href", "alt"];

/** Longest value kept for the HTML export. */
export const MAX_ATTRIBUTE_VALUE = 200;
/** Longest value written into a layer name; the rest is cut with "…". */
export const MAX_NAME_VALUE = 40;

export function isAttributeName(value: unknown): value is AttributeName {
  return typeof value === "string" && (ATTRIBUTE_NAMES as readonly string[]).includes(value);
}

/** Known names only, once each, in catalog order. Anything else is dropped. */
export function normalizeAttributeNames(value: unknown): AttributeName[] {
  if (!Array.isArray(value)) return [];
  return ATTRIBUTE_NAMES.filter((name) => value.includes(name));
}

/** One line, single spaces, trimmed, at most MAX_ATTRIBUTE_VALUE characters. */
export function cleanValue(value: string): string {
  return value.replace(/\s+/g, " ").trim().slice(0, MAX_ATTRIBUTE_VALUE);
}

export function normalizeAttrs(value: unknown): Attrs {
  const attrs: Attrs = {};
  if (!value || typeof value !== "object") return attrs;
  for (const name of ATTRIBUTE_NAMES) {
    const raw = (value as Record<string, unknown>)[name];
    if (typeof raw !== "string") continue;
    const clean = cleanValue(raw);
    if (clean) attrs[name] = clean;
  }
  return attrs;
}

const LINE = /^\s*(?:[-*•]\s*)?([a-z][a-z-]*)\s*=\s*(.+?)\s*$/i;

/** Reads `name=value` lines from annotation text. Other lines, and names outside the catalog, are ignored. */
export function parseAttributeLines(text: string): Attrs {
  const attrs: Attrs = {};
  for (const line of text.split(/\r?\n/)) {
    const match = LINE.exec(line);
    if (!match) continue;
    const name = match[1].toLowerCase();
    if (!isAttributeName(name)) continue;
    const value = cleanValue(match[2]);
    if (value) attrs[name] = value;
  }
  return attrs;
}

/** `name=value` lines in catalog order. */
export function formatAttributeLines(attrs: Attrs): string {
  return ATTRIBUTE_NAMES.filter((name) => attrs[name]).map((name) => `${name}=${attrs[name]}`).join("\n");
}

/** Annotation text with its attribute lines replaced by `attrs`; every other line is kept as it was. */
export function mergeAttributeLines(text: string, attrs: Attrs): string {
  const kept = text.split(/\r?\n/).filter((line) => {
    const match = LINE.exec(line);
    return !(match && isAttributeName(match[1].toLowerCase()));
  });
  const lines = formatAttributeLines(attrs);
  return [...kept, ...(lines ? [lines] : [])].join("\n").replace(/^\n+|\n+$/g, "");
}

/** A value as it appears in a layer name: no `( ) , =`, clipped. */
export function nameValue(value: string): string {
  const safe = cleanValue(value.replace(/[(),=]/g, " "));
  return safe.length > MAX_NAME_VALUE ? safe.slice(0, MAX_NAME_VALUE - 1) + "…" : safe;
}

/** `(href=/home, role=nav)`: the enabled attributes that have a value, in catalog order; "" when none. */
export function formatNameAttributes(attrs: Attrs, enabled: readonly string[]): string {
  const parts = ATTRIBUTE_NAMES.filter((name) => enabled.includes(name) && attrs[name] && nameValue(attrs[name]!)).map((name) => `${name}=${nameValue(attrs[name]!)}`);
  return parts.length ? `(${parts.join(", ")})` : "";
}

const INPUT_TYPES: ReadonlyArray<[RegExp, string]> = [
  [/\b(checkbox|caixa de selecao|casilla)\b/, "checkbox"],
  [/\b(radio)\b/, "radio"],
  [/\b(password|senha|contrasena|mot de passe|passwort)\b/, "password"],
  [/\b(email|e mail|correo)\b/, "email"],
  [/\b(search|busca|pesquisa|busqueda|recherche|suche)\b/, "search"],
  [/\b(number|numero)\b/, "number"],
  [/\b(date|data|fecha|datum)\b/, "date"],
  [/\b(tel|telefone|telefono|phone)\b/, "tel"],
  [/\b(url)\b/, "url"],
  [/\b(file|arquivo|archivo|fichier|datei)\b/, "file"],
  [/\b(range|slider)\b/, "range"],
  [/\b(color|cor)\b/, "color"],
];

/** `type` for an input guessed from its layer name (already normalized by `words`). */
export function inputTypeFromName(normalizedName: string): string | undefined {
  for (const [pattern, type] of INPUT_TYPES) if (pattern.test(normalizedName)) return type;
  return undefined;
}
