# Changelog

All notable changes to **HTMLayers** are documented here.  
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

---

## [1.3.0] — 2026-12-21

### Added

- **HTML skeleton export** (Menu → HTML skeleton): the layers in scope as nested HTML with your final tags and the text of text layers (`<a href="#">`, `<img src="" alt="…">`), ready to copy.
- The footer shows how many layers the rename would change ("15 to rename").
- Tag suggestions also understand Portuguese and Spanish names (`Botão`, `Rodapé`, `Cabeçalho`, `Tarjeta`, `Formulário`, `Título`…), with or without accents.
- "Send feedback or report a problem" link in About.
- **Stronger offline suggestions** (no network, no AI): structure now finds buttons (a small rounded box with one short text and at most one icon), dividers (`LINE`, or a rectangle 2 px thin → `hr`), links (linked text → `a`) and bold subheadings (`h4`). A variant takes the name of its component set. New name keywords: lists and list items, steps (`ol`), breadcrumb and pagination (`nav`), divider, checkbox/radio/switch/slider (`input`), dropdown (`select`), accordion (`details`), quote and testimonial (`blockquote`), address, badge/chip (`span`), figure, hero/banner (`section`). `hr` joins the tag list.

- **Name vocabulary in data, in six languages.** The keywords that map a layer name to a tag moved from regular expressions into `shared/vocabulary.ts` and one file per language in `shared/vocab/` (English, Portuguese, Spanish, French, German, Italian). Plurals match (`Buttons`, `Cards`), `ß` and accents are ignored, and a variant of a component set uses the set's name. New terms include search (`form`), date and time (`time`), podcast and audio (`audio`), toast and snackbar (`dialog`), tabs and pagination (`nav`), pricing, FAQ and carousel (`section`), gallery (`img`). Your own rules also ignore accents now.

- **Why this tag?** Hover a tag dropdown to read the reason for the suggestion: "Auto · button: name contains “botao”", "text size 48 px", "small rounded box with one short text", "your rule: …".
- **Rules from your corrections.** When you set the same kind of layer to the same tag on two different layers ("Chip 1", "Chip 2" → `div`), a strip offers to create the rule. "Not now" silences that pattern for the session. Default names (`Frame 3`, `Rectangle`…), names the plugin wrote and kinds a rule already covers are ignored.

- **Attributes you choose.** The "Attributes" toggle became a dialog: pick any of `href`, `alt`, `role`, `aria-label`, `type`, `id`, `title`, `name` and they are written after the tag, like `nav(role=tablist, aria-label=Main)`. Each layer has an `@` button to set its own values. They are saved as a **Figma annotation** (lines like `role=tablist`) so developers see them in Dev Mode; you can also write those lines in an annotation by hand. If a layer cannot take annotations, the values stay in the plugin. The plugin fills in what it can tell: a text link (`href`), an image's own name (`alt`, never a default name like `Rectangle 5`), an input's `type` from its name (`Email field`). Your value wins over the automatic one. The HTML export uses the same attributes.
- Warnings for an image without `alt` and an input without `type`, only while that attribute is turned on.
- Settings saved by 1.2 keep working: the old on/off switch means `href` and `alt`.
- "Search input" now suggests `input`, not `form`.

- **Welcome strip** on the first run: three steps (select, check the tags, rename) with "Got it" and "More help" (opens About). Dismissing it is remembered; Menu → Welcome tips (and About) bring it back.

- **Maximize / Restore size** button in the header (560×620 ↔ 920×900), as in Selection to Variables. The Preview column grows with the window.
- **Menu.** Rules, HTML skeleton, History and About moved into one "Menu" in the header; it closes on a choice, an outside click or Esc, and works with the arrow keys.
- **Collapsible Options panel**, remembered between sessions.

### Fixed

- Changing any other option (for example "Number siblings") reset the chosen attributes.
- The HTML export wrote `alt=""` on every image without alt text, which marks it as decorative; it now writes `alt` only when there is a value.
- Clearing a layer's attributes no longer deletes an annotation that carries design properties, and lines in a markdown annotation are rewritten in place instead of being left behind.
- If an annotation cannot be written, the value saved in the plugin now wins over the old annotation value.
- Text with only part of it linked is no longer suggested as `a`.
- A text layer named `constructor`, `toString` or similar no longer picks up an inherited property as its tag.
- Tabbing out of the open Menu closes it.

### Internal

- `npm run demo` regenerates `assets/img/demo.gif` from the real UI and backend (needs Chrome and Python with Pillow).
- `shared/attributes.ts` (catalog, parsing and merging of annotation lines, name formatting; pure and tested), `backend/attrs.ts` (reads and writes annotations), `backend/resolution.ts`.
- `shared/learn.ts` (pure, tested); `reasonOf` in the tag resolver; `reason` on each listed layer.
- `shared/export.ts` (pure, tested); UI flow tests for export, footer count and list scrolling (100 tests); the vocabulary test checks that every term is normalized and none points to two concepts.

---

## [1.2.0] — 2026-12-21

### Added

- **Smarter automatic tags.** Besides the layer type, the plugin now reads the name (`PrimaryButton` → `button`, `Top Bar` → `header`, `icon/arrow` → `svg`, `Hero image` → `img`), the text size and length (`h1` to `h3`, long text `p`), image fills (`img`), and structure: three or more same-named sibling containers make a `ul` and their children `li`; rows and cells inside a `table`. A text layer is only matched by name when it is named exactly like the role (`Heading`, `Paragraph`, `Label`).
- **Warnings for semantic and accessibility problems**, shown as a marker on the layer and a count in the footer: more than one `h1`, skipped heading levels, `li` outside `ul`/`ol`/`menu`, `dt`/`dd`, `tr`, `td`/`th`, `legend`, `figcaption` and `summary` outside their parents, and links or buttons without any text. They never block the rename.
- **Name rules** (Rules): "a layer whose name contains X gets tag Y", saved between sessions. Rules win over the built-in suggestions; a tag picked by hand wins over both.
- **Levels**: keep only the last 1 to 5 segments of the path (`nav > ul > li`).
- **Attributes** (optional): `a(href=…)` from the text's hyperlink and `img(alt=…)` from the layer's own name.
- **Skip options** for instance contents, hidden layers and locked layers.
- **Search** by layer name, tag or path; **collapsible tree**. Rename and Restore cover the checked rows, else the search results, else every layer.
- **History** of the session's renames, with a restore button per layer.
- **Keyboard**: `Enter` renames, `Ctrl/Cmd+A` selects the rows shown, `Esc` clears the selection or the search.
- Tag dropdowns have an explicit "Auto · tag" entry that clears your pick.

### Fixed

- Automatic tag suggestions read the name a layer got from a previous rename (`main > header > img`), so renaming a second time could change tags (the logo became `header`). Suggestions now use the layer's own name, the one before HTMLayers renamed it.

### Changed

- The list is windowed: only the rows near the viewport exist in the DOM, so 2000 layers scroll smoothly. Tag dropdowns are now complete on every row, which replaces the load-on-open workaround.
- A tag you pick is always stored, even when it equals the current suggestion, so a later change to a layer name or to your rules never silently changes it.
- The column header reads "Layer → new name" and every row's tooltip shows both names.
- Settings saved by 1.1 load with defaults for the new options.

### Internal

- New pure modules `shared/suggest.ts` (tag resolver, rules) and `shared/lint.ts` (semantic checks), with tests; `backend/nodes.ts` reads the Figma facts they need.
- UI flow tests run the real UI bundle in happy-dom (14 tests); 49 tests in total.
- `assets/img/demo.gif` in the README, generated from the real UI and backend running on a scripted fake document.
- Dropdown options are built with `createElement` instead of `new Option`, so they work in any DOM.

---

## [1.1.0] — 2026-12-20

### Added

- **Restore names**: brings back the layer names from before the rename. The original name is stored on each layer and is only restored while the layer still has the name HTMLayers gave it, so a name you changed by hand is never overwritten.
- Spanish interface (English, Brazilian Portuguese and Spanish), with plural forms per language.
- Language and options are remembered between sessions.
- Screen reader labels on every control, visible keyboard focus and reduced-motion support.
- The plugin follows Figma's light and dark theme (`themeColors`) instead of the system setting.
- Layers are capped at 2000 per selection, with a notice in the footer.
- The About dialog shows the real version and build date.

### Fixed

- "Include original name" nested names on the second rename (`header [header [Frame 1]]`), because the new name was read as the original. Original names are now remembered and all names are computed before any layer is renamed.
- Sibling numbering and paths could differ between the preview and the rename when siblings were renamed in the same pass.
- The "last updated" date in About showed today's date instead of the build date.
- The plugin ignored page changes: the list now refreshes when you switch pages.
- Unknown tag values sent to the plugin were written to the layer; they are now validated against the tag list.

### Changed

- Faster on large selections: paths are computed in one memoized pass, and tag dropdowns are filled the first time you open them instead of for every row.
- Rename sends only layer ids; tags are read from the layers, so the preview, the list and the rename always agree.
- "Cancel" is now "Close", since nothing is pending.

### Internal

- Same project layout as Selection to Variables: `src/backend`, `src/shared`, `src/ui`, esbuild bundle (`build.js`) with the UI script inlined into `dist/ui.html`, ESLint, `npm run check`, unit and backend tests, and GitHub templates.
- The naming rules live in `src/shared/path.ts` with no Figma API, so they are unit tested.
- `manifest.json` points to `dist/ui.html`, declares no permissions and no network access.
- Styles live in `src/ui.css` and are inlined into `dist/ui.html` by the build; GitHub Actions runs `npm run check` and `npm run build` on every push and pull request.
- Assets moved to `assets/img/` with icons at 16, 32 and 128 px, as in Selection to Variables.
- `package-lock.json` is tracked; Community publication notes moved out of the repository.

---

## [1.0.0]

- First release: 50+ HTML tags in 7 categories, full-hierarchy and item-only paths, batch assign, sibling numbering, original name, custom separator, persistent tags, live preview, PT-BR / EN.
