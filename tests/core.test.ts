import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, createPathBuilder, normalizeOptions, type RenameOptions, type TreeNode } from "../src/shared/path";
import { createTagResolver, headingForFontSize, normalizeRules, words, type NodeFacts } from "../src/shared/suggest";
import { findIssues } from "../src/shared/lint";
import { toHtml } from "../src/shared/export";
import { cleanValue, formatAttributeLines, formatNameAttributes, inputTypeFromName, mergeAttributeLines, nameValue, normalizeAttributeNames, normalizeAttrs, parseAttributeLines } from "../src/shared/attributes";
import { createLearner, ruleStem, stemOf } from "../src/shared/learn";
import { CONCEPTS, TEXT_ROLES, VOCABULARIES, normalizeText } from "../src/shared/vocabulary";
import { TAG_GROUPS, defaultTagFor, isKnownTag } from "../src/shared/tags";
import { MESSAGES, SUPPORTED_LOCALES, detectLocale, t, tn } from "../src/shared/i18n";

function node(id: string, type: string, name: string, parent: TreeNode | null, tag?: string): TreeNode & { tag?: string } {
  const n: TreeNode & { tag?: string } = { id, type, name, parent, children: [], tag };
  if (parent) (parent.children as TreeNode[]).push(n);
  return n;
}

function tree() {
  const page = node("0:0", "PAGE", "Page", null);
  const header = node("1", "FRAME", "Frame 1", page, "header");
  const nav = node("2", "FRAME", "Frame 2", header, "nav");
  const ul = node("3", "FRAME", "List", nav, "ul");
  const li1 = node("4", "FRAME", "Card A", ul, "li");
  const li2 = node("5", "FRAME", "Card B", ul, "li");
  const a = node("6", "TEXT", "Link", li1, "a");
  return { page, header, nav, ul, li1, li2, a };
}

const names = (o: Partial<RenameOptions>, nodes: Record<string, TreeNode & { tag?: string }>) => {
  const build = createPathBuilder({ ...DEFAULT_OPTIONS, ...o }, {
    tagOf: (n) => (n as { tag?: string }).tag ?? defaultTagFor(n.type),
    originalNameOf: (n) => n.name,
  });
  return Object.fromEntries(Object.entries(nodes).map(([k, n]) => [k, build(n)]));
};

test("full path joins ancestors with the separator and stops at the page", () => {
  const { header, nav, a } = tree();
  const out = names({}, { header, nav, a });
  assert.equal(out.header, "header");
  assert.equal(out.nav, "header > nav");
  assert.equal(out.a, "header > nav > ul > li > a");
});

test("leaf mode names only the item", () => {
  const { a } = tree();
  assert.equal(names({ pathMode: "leaf" }, { a }).a, "a");
});

test("sibling numbering only counts siblings with the same tag", () => {
  const { li1, li2, ul } = tree();
  const out = names({ numberSiblings: true }, { li1, li2, ul });
  assert.equal(out.li1, "ul > li · 1".replace("ul", "header > nav > ul"));
  assert.equal(out.li2, "header > nav > ul > li · 2");
  assert.equal(out.ul, "header > nav > ul", "an only child is not numbered");
});

test("top-level layers are never numbered", () => {
  const page = node("0:0", "PAGE", "Page", null);
  const f1 = node("1", "FRAME", "A", page, "div");
  const f2 = node("2", "FRAME", "B", page, "div");
  const out = names({ numberSiblings: true }, { f1, f2 });
  assert.equal(out.f1, "div");
  assert.equal(out.f2, "div");
});

test("original name is appended unless it equals the tag", () => {
  const { header, nav } = tree();
  nav.name = "nav";
  const out = names({ includeOriginalName: true, separator: " / " }, { header, nav });
  assert.equal(out.header, "header [Frame 1]");
  assert.equal(out.nav, "header [Frame 1] / nav");
});

test("option validation rejects malformed input and fills settings added later", () => {
  assert.deepEqual(normalizeOptions(DEFAULT_OPTIONS), DEFAULT_OPTIONS);
  assert.equal(normalizeOptions(null), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, separator: "" }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, separator: "x".repeat(11) }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, pathMode: "other" }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, numberSiblings: "yes" }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, maxDepth: -1 }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, maxDepth: 1.5 }), null);
  assert.equal(normalizeOptions({ ...DEFAULT_OPTIONS, skipHidden: "no" }), null);
  const v1_1 = { includeOriginalName: true, numberSiblings: false, separator: " / ", pathMode: "leaf" };
  assert.deepEqual(normalizeOptions(v1_1), { ...DEFAULT_OPTIONS, ...v1_1 });
});

test("maxDepth keeps only the last segments of the path", () => {
  const { a } = tree();
  assert.equal(names({ maxDepth: 1 }, { a }).a, "a");
  assert.equal(names({ maxDepth: 2 }, { a }).a, "li > a");
  assert.equal(names({ maxDepth: 3 }, { a }).a, "ul > li > a");
  assert.equal(names({ maxDepth: 9 }, { a }).a, "header > nav > ul > li > a");
  assert.equal(names({ maxDepth: 0 }, { a }).a, "header > nav > ul > li > a");
});

test("attributes are added after the tag, before numbering", () => {
  const { li1, li2 } = tree();
  const build = createPathBuilder({ ...DEFAULT_OPTIONS, numberSiblings: true, attributes: ["href"], pathMode: "leaf" }, {
    tagOf: (n) => (n as { tag?: string }).tag ?? "div",
    originalNameOf: (n) => n.name,
    attributesOf: (n, tag, enabled) => (tag === "li" && n.id === "4" && enabled.includes("href") ? "(x=1)" : ""),
  });
  assert.equal(build(li1), "li(x=1) · 1");
  assert.equal(build(li2), "li · 2");
});

test("tags: known list has no duplicates and defaults map node types", () => {
  const all = TAG_GROUPS.flatMap((group) => group.tags);
  assert.equal(new Set(all).size, all.length);
  assert.ok(isKnownTag("nav") && !isKnownTag("blink") && !isKnownTag(3));
  assert.equal(defaultTagFor("TEXT"), "span");
  assert.equal(defaultTagFor("ELLIPSE"), "svg");
  assert.equal(defaultTagFor("COMPONENT"), "section");
  assert.equal(defaultTagFor("FRAME"), "div");
  assert.ok(isKnownTag(defaultTagFor("VECTOR")));
});

test("i18n: every locale has the same keys and placeholders as English", () => {
  const placeholders = (s: string) => (s.match(/\{\w+\}/g) ?? []).sort().join();
  for (const locale of SUPPORTED_LOCALES) {
    assert.deepEqual(Object.keys(MESSAGES[locale]).sort(), Object.keys(MESSAGES.en).sort(), locale);
    for (const [key, value] of Object.entries(MESSAGES[locale])) {
      assert.equal(placeholders(value), placeholders((MESSAGES.en as Record<string, string>)[key]), `${locale}:${key}`);
    }
  }
});

test("i18n: locale detection and plurals", () => {
  assert.equal(detectLocale("pt-BR"), "pt-BR");
  assert.equal(detectLocale("es-MX"), "es");
  assert.equal(detectLocale("de"), "en");
  assert.equal(tn("footer.count", 1, "en"), "1 layer");
  assert.equal(tn("footer.count", 3, "en"), "3 layers");
  assert.equal(t("about.whatsNew", "en", { version: "1.1.0" }), "What's new in v1.1.0");
});

// ── Tag suggestions ──────────────────────────────────────────────────────────
interface Spec { id: string; type?: string; name: string; children?: Spec[]; facts?: NodeFacts; stored?: string }

function build(spec: Spec, parent: TreeNode | null, out: Map<string, TreeNode & { spec: Spec }>): TreeNode {
  const node = { id: spec.id, type: spec.type ?? "FRAME", name: spec.name, parent, children: [] as TreeNode[], spec } as TreeNode & { spec: Spec };
  out.set(spec.id, node);
  for (const child of spec.children ?? []) node.children = [...node.children!, build(child, node, out)];
  return node;
}

function resolver(spec: Spec, rules: Array<{ pattern: string; tag: string }> = []) {
  const nodes = new Map<string, TreeNode & { spec: Spec }>();
  const page: TreeNode = { id: "0:0", type: "PAGE", name: "Page", parent: null, children: [] };
  build(spec, page, nodes);
  const tags = createTagResolver({
    stored: (n) => nodes.get(n.id)?.spec.stored ?? null,
    facts: (n) => nodes.get(n.id)?.spec.facts ?? {},
    rules,
  });
  return { tags, node: (id: string) => nodes.get(id)! };
}

test("suggest: names map to tags, words are split from camelCase and separators", () => {
  assert.equal(words("NavBar_main-v2"), "nav bar main v2");
  const r = resolver({ id: "root", name: "Page layout", children: [
    { id: "1", name: "PrimaryButton" }, { id: "2", name: "Top Bar" }, { id: "3", name: "Footer" },
    { id: "4", name: "icon/arrow" }, { id: "5", name: "Hero image" }, { id: "6", name: "Frame 12" },
  ] });
  const got = ["1", "2", "3", "4", "5", "6"].map((id) => r.tags.suggest(r.node(id)));
  assert.deepEqual(got, ["button", "header", "footer", "svg", "img", "div"]);
});

test("suggest: text uses size and length, and only an exact role name", () => {
  const text = (id: string, name: string, facts: NodeFacts) => ({ id, type: "TEXT", name, facts });
  const r = resolver({ id: "root", name: "Card x", children: [
    text("1", "Welcome back", { fontSize: 48, textLength: 12 }),
    text("2", "Section title", { fontSize: 32, textLength: 13 }),
    text("3", "Sub", { fontSize: 24, textLength: 3 }),
    text("4", "Small text", { fontSize: 14, textLength: 10 }),
    text("5", "Long", { fontSize: 48, textLength: 200 }),
    text("6", "Button text", { fontSize: 14, textLength: 6 }),
    text("7", "Heading", { fontSize: 14, textLength: 6 }),
  ] });
  assert.deepEqual(["1", "2", "3", "4", "5", "6", "7"].map((id) => r.tags.suggest(r.node(id))), ["h1", "h2", "h3", "span", "p", "span", "h2"]);
  assert.equal(headingForFontSize(23), undefined);
});

test("suggest: repeated children make a list and their children list items", () => {
  const item = (n: number) => ({ id: `i${n}`, name: `Item ${n}`, children: [{ id: `t${n}`, type: "TEXT", name: "Label", facts: { fontSize: 14, textLength: 4 } }] });
  const r = resolver({ id: "list", name: "Items", children: [item(1), item(2), item(3)] });
  assert.equal(r.tags.suggest(r.node("list")), "ul");
  assert.equal(r.tags.suggest(r.node("i1")), "li");
  const two = resolver({ id: "list", name: "Items", children: [item(1), item(2)] });
  assert.equal(two.tags.suggest(two.node("list")), "div");
  const mixed = resolver({ id: "list", name: "Items", children: [item(1), item(2), { id: "x", name: "Other" }] });
  assert.equal(mixed.tags.suggest(mixed.node("list")), "div");
});

test("suggest: a user's tag changes what the children suggest; user rules win over keywords", () => {
  const r = resolver({ id: "p", name: "Frame", stored: "ol", children: [{ id: "c", name: "Frame" }] });
  assert.equal(r.tags.effective(r.node("c")), "li");
  const rules = normalizeRules([{ pattern: "  Card ", tag: "section" }, { pattern: "card", tag: "aside" }, { pattern: "x", tag: "nope" }]);
  assert.deepEqual(rules, [{ pattern: "card", tag: "section" }]);
  const ruled = resolver({ id: "c", name: "Pricing Card" }, rules);
  assert.equal(ruled.tags.suggest(ruled.node("c")), "section");
});

test("suggest: shapes with an image fill are images; table rows and cells need a table parent", () => {
  const r = resolver({ id: "t", name: "Prices table", children: [
    { id: "r", name: "Row", children: [{ id: "c", name: "Cell" }] },
    { id: "pic", type: "RECTANGLE", name: "Rectangle 1", facts: { imageFill: true } },
  ] });
  assert.deepEqual(["t", "r", "c", "pic"].map((id) => r.tags.suggest(r.node(id))), ["table", "tr", "td", "img"]);
});

// ── Semantic checks ──────────────────────────────────────────────────────────
function lint(spec: Spec) {
  const r = resolver(spec);
  const nodes: TreeNode[] = [];
  const walk = (n: TreeNode) => { nodes.push(n); n.children?.forEach(walk); };
  walk(r.node(spec.id));
  const found = findIssues({ nodes, tagOf: r.tags.effective, hasText: (n) => (r.node(n.id).spec.facts?.textLength ?? 0) > 0 });
  return Object.fromEntries([...found].map(([id, codes]) => [id, codes]));
}

test("lint: headings, lists and tables", () => {
  const out = lint({ id: "root", name: "Page", children: [
    { id: "a", name: "alpha", stored: "h1" }, { id: "b", name: "beta", stored: "h1" },
    { id: "c", name: "gamma", stored: "h4" },
    { id: "li", name: "delta", stored: "li" },
    { id: "ul", name: "epsilon", stored: "ul", children: [{ id: "ok", name: "zeta", stored: "li" }] },
    { id: "td", name: "eta", stored: "td" },
  ] });
  assert.deepEqual(out.a, ["multiple-h1"]);
  assert.deepEqual(out.b, ["multiple-h1"]);
  assert.deepEqual(out.c, ["heading-skip"]);
  assert.deepEqual(out.li, ["li-outside-list"]);
  assert.equal(out.ok, undefined);
  assert.deepEqual(out.td, ["cell-outside-row"]);
});

test("lint: links and buttons need text below them", () => {
  const out = lint({ id: "root", name: "Page", children: [
    { id: "empty", name: "x", stored: "a" },
    { id: "full", name: "x", stored: "button", children: [{ id: "t", type: "TEXT", name: "Go", facts: { textLength: 2 } }] },
  ] });
  assert.deepEqual(out.empty, ["empty-interactive"]);
  assert.equal(out.full, undefined);
});

test("suggest: Portuguese and Spanish names, with or without accents", () => {
  assert.equal(words("Cabeçalho Principal"), "cabecalho principal");
  const r = resolver({ id: "root", name: "Pagina", children: [
    { id: "1", name: "Botão principal" }, { id: "2", name: "Rodapé" }, { id: "3", name: "Cabeçalho" },
    { id: "4", name: "Tarjeta de producto" }, { id: "5", name: "Imagen hero" }, { id: "6", name: "Formulário de contato" },
    { id: "7", name: "Navegação" }, { id: "8", name: "Ícone seta" },
  ] });
  const got = ["1", "2", "3", "4", "5", "6", "7", "8"].map((id) => r.tags.suggest(r.node(id)));
  assert.deepEqual(got, ["button", "footer", "header", "article", "img", "form", "nav", "svg"]);
  const text = { id: "t", type: "TEXT", name: "Título", facts: { fontSize: 14, textLength: 10 } };
  const t2 = resolver({ id: "root", name: "Pagina", children: [text] });
  assert.equal(t2.tags.suggest(t2.node("t")), "h2");
});

test("export: nests by depth, keeps text, closes void tags and escapes", () => {
  const html = toHtml([
    { depth: 0, tag: "header", text: "" },
    { depth: 1, tag: "h1", text: "Fish & <Chips>" },
    { depth: 1, tag: "img", text: "Logo" },
    { depth: 1, tag: "nav", text: "" },
    { depth: 2, tag: "a", text: "Home" },
    { depth: 0, tag: "footer", text: "" },
  ]);
  assert.equal(html, [
    "<header>",
    "  <h1>Fish &amp; &lt;Chips&gt;</h1>",
    '  <img src="" alt="Logo">',
    "  <nav>",
    '    <a href="#">Home</a>',
    "  </nav>",
    "</header>",
    "<footer></footer>",
  ].join("\n"));
});

test("export: a partial scope starts at the left margin and empty input gives nothing", () => {
  assert.equal(toHtml([{ depth: 3, tag: "ul", text: "" }, { depth: 4, tag: "li", text: "One" }]), "<ul>\n  <li>One</li>\n</ul>");
  assert.equal(toHtml([]), "");
});

test("suggest: more name keywords (lists, steps, breadcrumb, divider, inputs, accordion, quote, hero)", () => {
  const names = ["Card list", "List item", "Steps", "Breadcrumb", "Divider", "Checkbox", "Dropdown", "FAQ accordion", "Testimonial", "Status badge", "Hero", "Hero image", "Depoimentos"];
  const r = resolver({ id: "root", name: "Page", children: names.map((name, i) => ({ id: String(i), name })) });
  const got = names.map((_, i) => r.tags.suggest(r.node(String(i))));
  assert.deepEqual(got, ["ul", "li", "ol", "nav", "hr", "input", "select", "details", "blockquote", "span", "section", "img", "blockquote"]);
});

test("suggest: a variant takes the name of its component set", () => {
  const r = resolver({ id: "root", name: "Page", children: [
    { id: "set", type: "COMPONENT_SET", name: "Button", children: [{ id: "v", type: "COMPONENT", name: "Size=L, State=Hover" }] },
  ] });
  assert.equal(r.tags.suggest(r.node("v")), "button");
});

test("suggest: structure finds buttons and dividers, text finds links and bold subheadings", () => {
  const box = (width: number, height: number, extra: NodeFacts = {}): NodeFacts => ({ width, height, rounded: true, filled: true, ...extra });
  const text = (id: string, facts: NodeFacts) => ({ id, type: "TEXT", name: `Text ${id}`, facts });
  const r = resolver({ id: "root", name: "Page", children: [
    { id: "btn", name: "Frame 1", facts: box(120, 40), children: [text("bt", { fontSize: 14, textLength: 6 })] },
    { id: "btnIcon", name: "Frame 2", facts: box(140, 40), children: [text("bi", { fontSize: 14, textLength: 6 }), { id: "ic", type: "VECTOR", name: "Vector", facts: { width: 16, height: 16 } }] },
    { id: "wide", name: "Frame 3", facts: box(600, 40), children: [text("w", { fontSize: 14, textLength: 6 })] },
    { id: "square", name: "Frame 4", facts: { width: 120, height: 40, filled: true }, children: [text("s", { fontSize: 14, textLength: 6 })] },
    { id: "two", name: "Frame 5", facts: box(120, 40), children: [text("t1", { fontSize: 14, textLength: 6 }), text("t2", { fontSize: 14, textLength: 6 })] },
    { id: "line", type: "LINE", name: "Line 1" },
    { id: "thin", type: "RECTANGLE", name: "Rectangle 1", facts: { width: 300, height: 1 } },
    { id: "box", type: "RECTANGLE", name: "Rectangle 2", facts: { width: 300, height: 100 } },
    text("link", { fontSize: 14, textLength: 8, linked: true }),
    text("sub", { fontSize: 20, textLength: 20, bold: true }),
    text("plain", { fontSize: 20, textLength: 20 }),
    text("small", { fontSize: 14, textLength: 20, bold: true }),
  ] });
  const got = ["btn", "btnIcon", "wide", "square", "two", "line", "thin", "box", "link", "sub", "plain", "small"].map((id) => r.tags.suggest(r.node(id)));
  assert.deepEqual(got, ["button", "button", "div", "div", "div", "hr", "hr", "div", "a", "h4", "span", "span"]);
});

test("vocabulary: terms are normalized, every concept has English terms, no term points to two concepts", () => {
  assert.deepEqual(Object.keys(VOCABULARIES).sort(), ["de", "en", "es", "fr", "it", "pt"]);
  const owner = new Map<string, string>();
  for (const [lang, vocabulary] of Object.entries(VOCABULARIES)) {
    for (const [group, ids] of [["concepts", CONCEPTS], ["textRoles", TEXT_ROLES]] as const) {
      const entries = vocabulary[group] as Record<string, string[] | undefined>;
      for (const key of Object.keys(entries)) assert.ok(ids.some(([id]) => id === key), `${lang}: unknown ${group} id ${key}`);
      for (const [id] of ids) {
        for (const term of entries[id] ?? []) {
          assert.equal(term, normalizeText(term), `${lang}/${id}: "${term}" is not normalized`);
          const key = `${group}:${term}`;
          assert.ok(!owner.has(key) || owner.get(key) === id, `"${term}" is in both ${owner.get(key)} and ${id}`);
          owner.set(key, id);
        }
      }
    }
    if (lang === "en") for (const [id] of CONCEPTS) assert.ok((vocabulary.concepts[id] ?? []).length, `en: no terms for ${id}`);
  }
});

test("suggest: French, German and Italian names, plurals and the German sharp s", () => {
  const names = ["Bouton principal", "Pied de page", "Kopfzeile", "Fußzeile", "Schaltfläche", "Pulsante", "Intestazione", "Formulaire", "Buttons", "Cards", "Icônes", "Tabelle", "Navigazione", "Liste"];
  const r = resolver({ id: "root", name: "Page", children: names.map((name, i) => ({ id: String(i), name })) });
  const got = names.map((_, i) => r.tags.suggest(r.node(String(i))));
  assert.deepEqual(got, ["button", "footer", "header", "footer", "button", "button", "header", "form", "button", "article", "svg", "table", "nav", "ul"]);
});

test("suggest: new concepts and a user rule written with accents", () => {
  const names = ["Tooltip", "Search bar", "Pricing", "Date", "Podcast", "Toast"];
  const r = resolver({ id: "root", name: "Page", children: names.map((name, i) => ({ id: String(i), name })) }, [{ pattern: "tooltip", tag: "span" }]);
  assert.deepEqual(names.map((_, i) => r.tags.suggest(r.node(String(i)))), ["span", "form", "section", "time", "audio", "dialog"]);
  const accent = resolver({ id: "root", name: "Page", children: [{ id: "1", name: "Cabeçalho do site" }] }, [{ pattern: "Cabeçalho", tag: "nav" }]);
  assert.equal(accent.tags.suggest(accent.node("1")), "nav");
});

test("suggest: every suggestion says why", () => {
  const text = (id: string, name: string, facts: NodeFacts) => ({ id, type: "TEXT", name, facts });
  const r = resolver({ id: "root", name: "Page", children: [
    { id: "a", name: "Botão principal" }, { id: "b", name: "Frame 9" }, { id: "c", name: "Tooltip" },
    text("d", "Welcome", { fontSize: 48, textLength: 7 }), text("e", "Title", { fontSize: 14, textLength: 5 }), text("f", "x", { fontSize: 14, textLength: 200 }),
    { id: "g", type: "LINE", name: "Line 1" },
    { id: "h", name: "Frame 1", facts: { width: 100, height: 40, rounded: true, filled: true }, children: [text("h1", "Go", { fontSize: 14, textLength: 2 })] },
  ] }, [{ pattern: "tooltip", tag: "span" }]);
  const why = (id: string) => JSON.parse(JSON.stringify(r.tags.reasonOf(r.node(id))));
  assert.deepEqual(why("a"), { code: "name", detail: "botao" });
  assert.deepEqual(why("b"), { code: "type", detail: "frame" });
  assert.deepEqual(why("c"), { code: "rule", detail: "tooltip" });
  assert.deepEqual(why("d"), { code: "heading", detail: "48" });
  assert.deepEqual(why("e"), { code: "textRole", detail: "title" });
  assert.deepEqual(why("f"), { code: "longText" });
  assert.deepEqual(why("g"), { code: "divider" });
  assert.deepEqual(why("h"), { code: "buttonShape" });
  assert.deepEqual(why("h1"), { code: "shortText" });
});

test("learn: stems ignore numbers, copies and Figma's default names", () => {
  assert.equal(stemOf("Chip 3"), "chip");
  assert.equal(stemOf("Status-Chip_12"), "status chip");
  assert.equal(stemOf("Tag copy"), "tag");
  assert.equal(ruleStem("Frame 12"), null);
  assert.equal(ruleStem("Rectangle"), null);
  assert.equal(ruleStem("A"), null);
  assert.equal(ruleStem("Chip 2"), "chip");
});

test("learn: the same correction on two different layers proposes a rule, once per tag and unless dismissed or covered", () => {
  let rules: Array<{ pattern: string; tag: string }> = [];
  const learner = createLearner(() => rules);
  assert.equal(learner.record("1", "Chip 1", "div", "button"), null);
  assert.equal(learner.record("1", "Chip 1", "div", "button"), null, "the same layer twice is one vote");
  assert.deepEqual(learner.record("2", "Chip 2", "div", "button"), { pattern: "chip", tag: "div", count: 2 });
  assert.equal(learner.record("3", "Other 1", "div", "div"), null, "a tag equal to the suggestion is not a correction");
  assert.equal(learner.record("4", "Pill 1", "auto", "span"), null, "Auto is not a correction");
  assert.equal(learner.record("5", "Frame 1", "div", "button"), null);
  assert.equal(learner.record("6", "Frame 2", "div", "button"), null, "default names never become rules");
  learner.record("7", "Card 1", "section", "article");
  learner.dismiss("card");
  assert.equal(learner.record("8", "Card 2", "section", "article"), null, "dismissed for the session");
  rules = [{ pattern: "badge", tag: "span" }];
  learner.record("9", "Badge 1", "div", "span");
  assert.equal(learner.record("10", "Badge 2", "div", "span"), null, "an existing rule already covers it");
  learner.record("11", "Menu 1", "ul", "nav");
  learner.record("11", "Menu 1", "ol", "nav");
  assert.equal(learner.record("12", "Menu 2", "ul", "nav"), null, "a layer moved to another tag stops counting for the first");
});

test("attributes: only catalog names, in catalog order; values are one clean line", () => {
  assert.deepEqual(normalizeAttributeNames(["type", "bogus", "href", "href"]), ["href", "type"]);
  assert.deepEqual(normalizeAttributeNames("href"), []);
  assert.deepEqual(normalizeAttrs({ alt: "  A   cat \n picture ", role: "", onclick: "x", href: 3 }), { alt: "A cat picture" });
  assert.equal(cleanValue("x".repeat(300)).length, 200);
});

test("attributes: annotation lines are read, written back and merged without touching other lines", () => {
  const note = "Hero link\n- href=https://x.com/a?b=1,2\nrole = button\nonclick=evil\nplain text = not a line";
  assert.deepEqual(parseAttributeLines(note), { href: "https://x.com/a?b=1,2", role: "button" });
  assert.equal(formatAttributeLines({ role: "nav", href: "/home" }), "href=/home\nrole=nav");
  assert.equal(mergeAttributeLines(note, { alt: "Logo" }), "Hero link\nonclick=evil\nplain text = not a line\nalt=Logo");
  assert.equal(mergeAttributeLines("href=/a", {}), "");
  assert.equal(mergeAttributeLines("", { id: "top" }), "id=top");
});

test("attributes: a name shows only enabled attributes, without characters that break the format", () => {
  const attrs = { href: "/a,b (c)=d", role: "nav", alt: "x".repeat(80) };
  assert.equal(formatNameAttributes(attrs, ["href", "role"]), "(href=/a b c d, role=nav)");
  assert.equal(formatNameAttributes(attrs, []), "");
  assert.equal(formatNameAttributes({ role: "nav" }, ["href"]), "");
  assert.equal(nameValue("x".repeat(80)).length, 40);
  assert.ok(nameValue("x".repeat(80)).endsWith("…"));
});

test("attributes: input type is guessed from the layer name", () => {
  assert.equal(inputTypeFromName("email field"), "email");
  assert.equal(inputTypeFromName("senha"), "password");
  assert.equal(inputTypeFromName("checkbox terms"), "checkbox");
  assert.equal(inputTypeFromName("name"), undefined);
});

test("options: the 1.2 attributes switch becomes href and alt, a list is cleaned, junk is rejected", () => {
  const base = { includeOriginalName: false, numberSiblings: false, separator: " > ", pathMode: "full" };
  assert.deepEqual(normalizeOptions({ ...base, attributes: true })?.attributes, ["href", "alt"]);
  assert.deepEqual(normalizeOptions({ ...base, attributes: false })?.attributes, []);
  assert.deepEqual(normalizeOptions({ ...base })?.attributes, []);
  assert.deepEqual(normalizeOptions({ ...base, attributes: ["role", "zzz", "alt"] })?.attributes, ["alt", "role"]);
  assert.equal(normalizeOptions({ ...base, attributes: "href" }), null);
});

test("lint: img without alt and input without type, only while that attribute is on", () => {
  const page = node("0:0", "PAGE", "Page", null);
  const root = node("r", "FRAME", "Root", page);
  const img = node("i", "RECTANGLE", "Rectangle 4", root, "img");
  const logo = node("l", "RECTANGLE", "Logo", root, "img");
  const input = node("n", "FRAME", "Field", root, "input");
  const attrs: Record<string, Record<string, string>> = { l: { alt: "Logo" } };
  const run = (enabledAttributes: Array<"alt" | "type">) => findIssues({
    nodes: [root, img, logo, input], tagOf: (n) => (n as { tag?: string }).tag ?? "div", hasText: () => false,
    attrsOf: (n) => attrs[n.id] ?? {}, enabledAttributes,
  });
  const both = run(["alt", "type"]);
  assert.deepEqual(both.get("i"), ["img-without-alt"]);
  assert.equal(both.get("l"), undefined);
  assert.deepEqual(both.get("n"), ["input-without-type"]);
  assert.equal(run([]).get("i"), undefined);
  assert.equal(run(["alt"]).get("n"), undefined);
});

test("export: attributes of a layer become HTML attributes, with defaults for links, images and inputs", () => {
  const html = toHtml([
    { depth: 0, tag: "a", text: "Home", attrs: { href: "/home", role: "button" } },
    { depth: 0, tag: "a", text: "Other" },
    { depth: 0, tag: "img", text: "", attrs: { alt: 'The "logo"' } },
    { depth: 0, tag: "input", text: "", attrs: { type: "email", id: "mail" } },
    { depth: 0, tag: "nav", text: "", attrs: { "aria-label": "Main" } },
  ]);
  assert.equal(html, [
    '<a href="/home" role="button">Home</a>',
    '<a href="#">Other</a>',
    '<img src="" alt="The &quot;logo&quot;">',
    '<input type="email" id="mail">',
    '<nav aria-label="Main"></nav>',
  ].join("\n"));
});

test("export: an image with no alt text has no alt attribute, not an empty one", () => {
  assert.equal(toHtml([{ depth: 0, tag: "img", text: "" }]), '<img src="">');
  assert.equal(toHtml([{ depth: 0, tag: "img", text: "", attrs: { alt: "Logo" } }]), '<img src="" alt="Logo">');
});

test("suggest: a text layer named like an Object property is not matched to it", () => {
  const text = (id: string, name: string) => ({ id, type: "TEXT", name, facts: { fontSize: 14, textLength: 5 } });
  const names = ["constructor", "toString", "__proto__", "hasOwnProperty"];
  const r = resolver({ id: "root", name: "Page", children: names.map((name, i) => text(String(i), name)) });
  assert.deepEqual(names.map((_, i) => r.tags.suggest(r.node(String(i)))), ["span", "span", "span", "span"]);
});
