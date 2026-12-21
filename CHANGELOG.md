# Changelog

All notable changes to **HTMLayers** are documented here.  
Format based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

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
