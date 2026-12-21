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
| **Smart auto-detection** | From the layer type, its name in six languages (`Button`, `Botão`, `Pied de page`…), text size and weight, links, image fills, buttons and dividers by shape, and repeated items (`ul` / `li`). Hover a tag to see why it was suggested |
| **Name rules** | "Name contains X → tag Y", saved between sessions. The plugin offers to create one when you correct the same kind of layer twice |
| **Warnings** | Several `h1`, skipped heading levels, `li` outside a list, cells outside rows, links and buttons without text, images without `alt`, inputs without `type` |
| **Levels** | Keep only the last 1–5 segments of the path |
| **Attributes** | Choose `href`, `alt`, `role`, `aria-label`, `type`, `id`, `title`, `name`; set per layer with `@`, stored as a Figma annotation |
| **Skip options** | Instance contents, hidden and locked layers |
| **Search and collapse** | Filter by name, tag or path; collapse any level |
| **HTML export** | Copy the layers in scope as a nested HTML skeleton |
| **History** | Renames of this session, restorable one by one |
| **Persistent tags** | Every tag you pick is saved on the layer via `pluginData` — survives file reopens |
| **Restore names** | Brings back the names from before the rename (only if you did not rename the layer since) |
| **Live preview** | See the final name before renaming |
| **Maximize and menu** | Maximize the window; Rules, HTML, History and About live in a Menu; the Options panel collapses |
| **Dark / Light mode** | Follows Figma's theme |
| **EN / PT-BR / ES** | Interface language switcher in the header; language and options are remembered |

---

## How to use

1. **Select layers** in Figma (single or multiple, any nesting depth)
2. The plugin lists the layer tree with a suggested tag per row (hover it to see why)
3. **Assign tags** — override the suggestion for any layer; "Auto" goes back to it
4. Configure in **Options**:
   - **Mode** — full hierarchy path or item-only
   - **Separator** — ` > ` ` / ` ` → ` ` . ` ` _ ` ` — ` (disabled in item-only mode)
   - **Levels** — keep only the last 1–5 segments
   - **Include original name**, **Number siblings**, **Attributes**, and what to skip
5. **Check rows** or **search** to scope the rename to some layers only
6. Click **Rename** — the plugin stays open and shows a toast
7. Optional: **Restore names** brings the previous names back; **Menu → HTML** copies a skeleton of the tree

### Attributes

**Options → Attributes** picks which of `href`, `alt`, `role`, `aria-label`, `type`, `id`, `title` and `name` are written after the tag, like `nav(role=tablist)`. The **@** button on a row sets that layer's values. They are saved as a Figma annotation with lines like `role=tablist`, so developers see them in Dev Mode, and annotation lines you write by hand are read too. The plugin fills in what it can tell: a text link (`href`), an image's own name (`alt`), an input's `type` from its name.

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
npm run demo      # regenerate assets/img/demo.gif (needs Chrome and Python with Pillow)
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
│   ├── backend/         # nodes.ts (pluginData, node facts), attrs.ts (attributes in annotations), resolution.ts, layers.ts (selection → list)
│   ├── shared/          # path.ts (naming), suggest.ts (auto tags, rules), vocabulary.ts and vocab/ (name keywords per language), learn.ts (rules from corrections), lint.ts (warnings), attributes.ts (attribute catalog and annotation lines), export.ts (HTML skeleton), tags.ts, i18n.ts, protocol.ts
│   └── ui/              # list.ts (windowed list), dialogs.ts (rules, history, export), attributes.ts, menu.ts, about.ts, icons.ts, dom.ts
├── tests/               # core (naming, suggestions, warnings, i18n), backend (fake figma), UI (static checks and happy-dom flows)
├── scripts/             # test runner and the demo GIF generator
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
| **i18n** | Typed message maps (EN, PT-BR, ES), `data-i18n` attributes, plural rules; name vocabulary in six languages |
| **Persistence** | `setPluginData` for picked tags and original names; Figma annotations for attributes; `clientStorage` for language, options and rules |
| **Quality** | ESLint, `tsc --noEmit`, `node:test` |

## Adding words or a language

Name keywords live in `src/shared/vocab/<language>.ts`, one list of terms per concept (`button`, `footer`, `list`…), lowercase and without accents. Add a term to the right concept, or copy a language file, register it in `src/shared/vocabulary.ts` and run `npm run check`: the vocabulary test rejects terms that are not normalized or that appear under two concepts. The order of concepts in `vocabulary.ts` is the match order.

---

## License

MIT © [Wagner Beethoven](https://github.com/wagnerbeethoven)
