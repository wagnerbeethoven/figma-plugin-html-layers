# HTMLayers

> Figma plugin — rename layers using semantic HTML tags with full hierarchy path notation.

![HTMLayers preview](assets/img/thumbnail.png)

![HTMLayers demo: suggested tags, warnings, rename, history and restore](assets/img/demo.gif)

🔗 [Figma Community](https://www.figma.com/community/plugin/1642298458655026735) · [linktr.ee/wagnerbeethoven](https://linktr.ee/wagnerbeethoven)

---

## What it does

Turn generic names like `Frame 47` into meaningful names like `header > nav > ul > li > a` — directly in Figma.

Select layers, assign HTML tags, and rename everything in one click. The plugin automatically generates the full hierarchical path based on parent elements.

```
header
header > nav
header > nav > ul
header > nav > ul > li · 1
header > nav > ul > li · 1 > a [CTA Button]
```

---

## Features

| Feature | Description |
|---|---|
| **50+ HTML tags** | Organized in 7 categories: Structural, Text, List, Interactive, Media, Table, Semantic |
| **Full hierarchy path** | Renames with complete ancestry chain |
| **Item-only mode** | Rename just the current layer without the path |
| **Batch assign** | Select multiple layers → apply the same tag to all at once |
| **Sibling numbering** | Auto-adds `· 1`, `· 2`, `· 3` to repeated tags at the same level |
| **Include original name** | Appends the original Figma layer name: `li [Card Item]` |
| **Custom separator** | Choose ` > `, ` / `, ` → `, ` . `, ` _ `, ` — ` |
| **Smart auto-detection** | From the layer type, its name (`Button`, `Nav`, `Hero image`…), text size (`h1`–`h3`), image fills and repeated items (`ul` / `li`) |
| **Name rules** | "Name contains X → tag Y", saved between sessions |
| **Warnings** | Several `h1`, skipped heading levels, `li` outside a list, cells outside rows, links and buttons without text |
| **Levels** | Keep only the last 1–5 segments of the path |
| **Attributes** | Choose `href`, `alt`, `role`, `aria-label`, `type`, `id`, `title`, `name`; set per layer with `@`, stored as a Figma annotation |
| **Skip options** | Instance contents, hidden and locked layers |
| **Search and collapse** | Filter by name, tag or path; collapse any level |
| **HTML export** | Copy the layers in scope as a nested HTML skeleton |
| **History** | Renames of this session, restorable one by one |
| **Persistent tags** | Assignments saved per layer via `pluginData` — survive file reopens |
| **Restore names** | Brings back the names from before the rename (only if you did not rename the layer since) |
| **Live preview** | See the final name before renaming |
| **Dark / Light mode** | Follows Figma's theme |
| **EN / PT-BR / ES** | Language switcher in the header; language and options are remembered |

---

## How to use

1. **Select layers** in Figma (single or multiple, any nesting depth)
2. Plugin shows the layer tree with a tag dropdown per row
3. **Assign tags** — override the auto-detected tag for any layer
4. Configure via toolbar:
   - **Mode** — full hierarchy path or item-only
   - **Separator** — ` > ` ` / ` ` → ` ` . ` ` _ ` ` — ` (disabled in item-only mode)
   - **Include original name** — appends `[layer name]` to each segment
   - **Number siblings** — adds `· 1`, `· 2` to repeated tags at the same level
5. **Check rows** to scope the rename to selected layers only
6. Click **Rename** — plugin stays open, shows a success toast
7. Optional: **Restore names** brings the previous names back

### Batch assign

Check multiple rows → bulk bar appears → pick a tag → **Apply to all**.

### Keyboard

`Enter` renames, `Ctrl/⌘ + A` selects the rows shown, `Esc` clears the selection (or the search when you are typing in it).

### Undo

Figma's native **Ctrl+Z / ⌘Z** undoes all renames in a single step. Later, **Restore names** brings back the names from before the rename, for the checked rows or all rows. Layers you renamed by hand afterwards are left alone.

---

## Development

### Prerequisites

- [Node.js](https://nodejs.org/) 20+
- [Figma Desktop](https://www.figma.com/downloads/)

### Setup

```bash
npm install       # install dependencies
npm run build     # bundle src/ → dist/code.js and dist/ui.html
npm run watch     # rebuild on change
npm run check     # typecheck + lint + tests
```

### Load in Figma

1. Open **Figma Desktop**
2. **Plugins → Development → Import plugin from manifest**
3. Select `manifest.json` (it loads `dist/`, so run `npm run build` first)
4. Plugin appears under **Plugins → Development → HTMLayers**

### Project structure

```
html-layers/
├── src/
│   ├── code.ts          # Plugin backend entry (Figma sandbox)
│   ├── ui.ts            # UI entry
│   ├── ui.html          # UI template: markup; styles and script are inlined at build
│   ├── ui.css           # UI styles
│   ├── backend/         # nodes.ts (pluginData, node facts), layers.ts (selection → list)
│   ├── shared/          # path.ts (naming), suggest.ts (auto tags, rules), vocabulary.ts and vocab/ (name keywords per language), lint.ts (warnings), attributes.ts (attribute catalog and annotation lines), export.ts (HTML skeleton), tags.ts, i18n.ts, protocol.ts
│   └── ui/              # list.ts (windowed list), dialogs.ts (rules, history), about.ts, icons.ts, dom.ts
├── tests/               # core (naming, suggestions, warnings, i18n), backend (fake figma), UI (static checks and happy-dom flows)
├── scripts/test.js      # test runner
├── build.js             # esbuild bundle + UI inlining
├── assets/img/          # icons (16, 32, 128 px) and Community thumbnail
├── manifest.json        # Figma plugin manifest (id: 1642298458655026735)
├── CHANGELOG.md
└── .github/             # issue, PR and release templates
```

## Tech stack

| | |
|---|---|
| **Language** | TypeScript |
| **Build** | esbuild — one bundle for the plugin, one inlined into `dist/ui.html` |
| **UI** | Vanilla DOM, no framework, no runtime dependencies; windowed list |
| **Plugin API** | Figma Plugin API v1, `dynamic-page` document access, no network access |
| **Theming** | `themeColors` → `--figma-color-*` variables and the `figma-dark` class |
| **i18n** | Typed message maps (EN, PT-BR, ES), `data-i18n` attributes, plural rules |
| **Persistence** | `setPluginData` for tags (non-default only) and original names; `clientStorage` for language and options |
| **Quality** | ESLint, `tsc --noEmit`, `node:test` |

---

## License

MIT © [Wagner Beethoven](https://github.com/wagnerbeethoven)

## Adding words or a language

Name keywords live in `src/shared/vocab/<language>.ts`, one list of terms per concept (`button`, `footer`, `list`…), lowercase and without accents. Add a term to the right concept, or copy a language file, register it in `src/shared/vocabulary.ts` and run `npm run check`: the vocabulary test rejects terms that are not normalized or that appear under two concepts. The order of concepts in `vocabulary.ts` is the match order.
