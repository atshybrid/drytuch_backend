# HexBee reference package (retired)

> Retired in December 2026. The storefront no longer uses this prototype. See `reference/hexbee-2026/README.md` and `.cursor/rules/hexbee.mdc`.

| File | Purpose |
|------|---------|
| `hexbee-store.html` | Full prototype — open in browser = source of truth |
| `DESIGN_SPEC.md` | Exact tokens, timings, breakpoints |
| `CURSOR_PORT.md` | Phase 1–7 Composer prompts |
| `hexbee.mdc` | Cursor rule (copy to `.cursor/rules/hexbee.mdc`) |
| `parts/` | Same HTML/CSS/JS split for accurate ports |

**Setup**

```bash
cp reference/hexbee/hexbee.mdc .cursor/rules/hexbee.mdc
node scripts/build-hexbee-theme-css.mjs   # after hexbee-store.html CSS changes
```

**Zip note:** Use the full archive (`hexbee-theme (1).zip` with `parts/` + `DESIGN_SPEC.md`). The smaller zip only has HTML + guide.

**Gumasta status (2026-10-28)**

- Reference synced; CSS rebuilt from latest `hexbee-store.html` (includes `.hx-flow` hero styles).
- Storefront still uses **legacy hero** (`HexBeeHeroSection` + `HexBeeFilm`) until **Phase 3** (`HexBeeHero` + `heroTiles.ts` + `useHeroTimeline.ts`) is ported from `parts/12-hero-flow.js`.
- `HexBeeArtDefs` + settings logo wired; next: `productArt.ts` from `10-product-art.js`, then hero flow.
