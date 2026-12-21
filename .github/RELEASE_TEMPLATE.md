# Release Checklist

## Version

- [ ] Update `package.json`
- [ ] Review plugin metadata

## Validation

- [ ] Run `npm test`
- [ ] Run `npm run typecheck`
- [ ] Run `npm run build`
- [ ] Test in Figma Desktop

## Functional Checks

- [ ] Select nested layers (3+ levels) and check the preview paths
- [ ] Change a tag, then `Rename`; `Ctrl+Z` undoes the whole rename
- [ ] `Rename` twice with "Include original name": names do not nest
- [ ] `Restore names` brings back the original names
- [ ] Batch assign, sibling numbering, item-only mode and each separator
- [ ] Language switch (EN, PT-BR, ES) and light/dark theme

## Docs

- [ ] Review `README.md`
- [ ] Review changelog or release notes

## Publish

- [ ] Commit release changes
- [ ] Create tag
- [ ] Publish or share
