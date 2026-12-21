import test from "node:test";
import assert from "node:assert/strict";
import { DEFAULT_OPTIONS, createPathBuilder, isValidOptions, type RenameOptions, type TreeNode } from "../src/shared/path";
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

test("option validation rejects malformed input", () => {
  assert.ok(isValidOptions(DEFAULT_OPTIONS));
  assert.ok(!isValidOptions(null));
  assert.ok(!isValidOptions({ ...DEFAULT_OPTIONS, separator: "" }));
  assert.ok(!isValidOptions({ ...DEFAULT_OPTIONS, separator: "x".repeat(11) }));
  assert.ok(!isValidOptions({ ...DEFAULT_OPTIONS, pathMode: "other" }));
  assert.ok(!isValidOptions({ ...DEFAULT_OPTIONS, numberSiblings: "yes" }));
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
