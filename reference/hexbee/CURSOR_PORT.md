# HexBee → Gumasta: Cursor Composer guide (v2, realistic hero)

## 1. Package lo emi undi
```
reference/hexbee/
  hexbee-store.html        ← full working prototype (browser lo open cheyandi) = source of truth
  DESIGN_SPEC.md           ← exact colours, fonts, sizes, timings, motion, commerce rules
  CURSOR_PORT.md           ← ee guide
  hexbee.mdc               ← Cursor rule (step 2 lo .cursor/rules ki copy)
  parts/                   ← same code, chinna files ga split (Composer ki easy)
    00-page-markup.html            page HTML (header, hero, sections, sheets, tab bar)
    01-tokens.css                  :root tokens + base
    02-base-and-sections.css       nav, categories, products, sheets, checkout, mobile, keyframes
    03-hero-flow.css               hero process-flow (.hx-*) styles + keyframes
    art-defs.svg                   shared gradients / textures / filters (render once)
    10-product-art.js              realistic honey jar, ghee jar, oil bottle
    11-store-catalog-cart-checkout.js  catalog, cart, PDP, checkout, tabs, search
    12-hero-flow.js                hero: HERO_MEDIA, 12 tile scenes, stories, timeline engine
```

## 2. One-time setup
```bash
# zip extract chesi repo root lo:
mkdir -p .cursor/rules
cp reference/hexbee/hexbee.mdc .cursor/rules/hexbee.mdc
git add reference/hexbee .cursor/rules/hexbee.mdc
git commit -m "Add HexBee reference, design spec and Cursor rule"
```
Cursor lo **Composer** open cheyandi (`Ctrl+I` / `Cmd+I`; kotha versions lo **Agent** panel), mode **Agent**, model lo strongest one select cheyandi.

## 3. Composer rules (exact design kosam)
1. **Okka phase = okka prompt.** Order follow avvandi (Phase 1 → 7).
2. Prathi prompt lo `@DESIGN_SPEC.md` + aa phase ki matching `parts/` file + target files attach cheyandi. Full `hexbee-store.html` avasaram ainappude matrame.
3. Prompt chivara eppudu: **"Copy SVG paths, gradients, class names and timings verbatim. Do not simplify."**
4. Phase ayyaka: diff review → Accept → `pnpm dev:web` → reference HTML pakkane open chesi **side-by-side compare** (same width: 1366px and 390px) → commit.
5. Tedaa unte: screenshot attach chesi "match the reference exactly at 390px — fix X" ani specific ga adagandi.

## 4. Target file map
| Reference part | Gumasta file |
|---|---|
| `01-tokens.css` | `apps/web/src/lib/store-theme.ts` (`THEME_BRAND_PRESETS.hexbee`) + `globals.css` |
| `02-base-and-sections.css`, `03-hero-flow.css` | `apps/web/src/app/globals.css` under `html[data-store-theme='hexbee']` |
| `art-defs.svg` | `components/shop/hexbee/HexBeeArtDefs.tsx` |
| `10-product-art.js` | `components/shop/hexbee/productArt.ts` |
| `12-hero-flow.js` | `components/shop/hexbee/heroTiles.ts`, `useHeroTimeline.ts`, `components/shop/hexbee-hero.tsx` |
| header/nav markup | `components/shop/hexbee/HexBeeHeader.tsx` |
| categories + marquee | `components/shop/hexbee/HexBeeCategories.tsx` |
| product grid / PDP | `HexBeeProductGrid.tsx`, `ProductSheet.tsx` |
| tab bar + cart bar | `MobileAppShell.tsx` |
| checkout | `CheckoutSheet.tsx` |
| page | `components/shop/hexbee-home.tsx` |

## 5. Phase prompts (copy-paste)

### Phase 1: Tokens, fonts, CSS
```
@reference/hexbee/DESIGN_SPEC.md @reference/hexbee/parts/01-tokens.css @reference/hexbee/parts/02-base-and-sections.css @reference/hexbee/parts/03-hero-flow.css @apps/web/src/lib/store-theme.ts @apps/web/src/app/globals.css
Port the HexBee theme styles.
- THEME_BRAND_PRESETS.hexbee from the :root --hb-* tokens (map --hb-gold→--color-sun, --hb-leaf→--color-forest, --hb-brown→--color-ink, --hb-cream→--color-surface; keep all other --hb-* vars).
- Copy every rule from the three CSS parts into globals.css scoped under html[data-store-theme='hexbee']. Keyframes stay global, renamed with an hb- prefix (update every animation reference).
- Fonts via next/font/google: Fraunces (500,700,800), Manrope (400–800), Noto Sans Telugu (500,700) → --font-display, --font-body, and the .te class.
- Keep the prefers-reduced-motion block. Do not touch other themes.
Copy values verbatim. Do not simplify.
```

### Phase 2: Art library + product packs
```
@reference/hexbee/DESIGN_SPEC.md @reference/hexbee/parts/art-defs.svg @reference/hexbee/parts/10-product-art.js
1. HexBeeArtDefs.tsx: render the hidden <svg width=0 height=0 style="position:absolute"> with ALL gradients, filters and patterns from art-defs.svg, unchanged ids. Render it once in the HexBee layout (never inside display:none).
2. productArt.ts: export honeyArt(color), gheeArt(color), oilArt(color) returning the exact SVG strings from 10-product-art.js, plus <ProductArt category color /> that renders them. Use it wherever a product has no photo.
Copy SVG verbatim. Do not simplify.
```

### Phase 3: Hero process flow (most important)
```
@reference/hexbee/DESIGN_SPEC.md @reference/hexbee/parts/12-hero-flow.js @reference/hexbee/parts/03-hero-flow.css @reference/hexbee/parts/00-page-markup.html @apps/web/src/components/shop/hexbee-hero.tsx
Build the hero exactly like the reference "HERO: 3-story animated process flow".
- heroTiles.ts: move helpers (rot, loopM, shadow, fin, blades, outdoor, indoor, bee, butterfly, sunflower, hive, pot, cow, arm, farmerSit, fire), the 12 tile builders T.h1–T.o4 and runGhani verbatim as pure TS functions (SVG strings).
- STORIES config verbatim; productId/variant resolved from storeApi.products (fallback to the reference sample data if missing).
- useHeroTimeline.ts: one requestAnimationFrame loop with STEP=2.2, TRAVEL=0.7, LAST=1.5, HOLD=2.3; returns {story, t, idx, ready}; pauses on flow hover (hover devices), off-screen (IntersectionObserver 0.2), document.hidden; reduced motion = all done, no autoplay; tab click = setStory, step click = jump to k*STEP.
- HexBeeHero.tsx: markup + class names exactly as the <header class="hexbee-hero hx"> block in 00-page-markup.html. Tiles rendered with <svg viewBox="0 0 160 110" preserveAspectRatio="xMidYMid slice" dangerouslySetInnerHTML> keyed by `${story}-${k}` so animations restart; runGhani in useEffect with cleanup.
- Flow line: useLayoutEffect + ResizeObserver + document.fonts.ready → build the cubic path through each card's offsetLeft+width/2, offsetTop (lift 24, mobile 12), progress via strokeDashoffset, drop via getPointAtLength, node classes active/done, product card .ready/.pop.
- HERO_MEDIA / PRODUCT_PHOTO become props (from store settings later); render <video muted loop playsInline> / <img> / Lottie over the tile, play only the active step's video, remove on error.
- Product card "+" uses our cart store; CTA filters products by category and scrolls to #products.
Copy SVG, class names and timings verbatim. Do not simplify.
```

### Phase 4: Header, categories, product grid, PDP
```
@reference/hexbee/DESIGN_SPEC.md @reference/hexbee/parts/00-page-markup.html @reference/hexbee/parts/11-store-catalog-cart-checkout.js (plus our cart hook + store-api files)
Build HexBeeHeader (desktop nav + mobile .app-top with pincode chip and shared search), HexBeeCategories (marquee + 3 tiles), HexBeeProductGrid and ProductSheet.
- Data from storeApi.products (variants = sizes); <ProductArt> when no image.
- Card: OFF badge, tag, rating, Add → inline stepper bound to our cart store; fly-to-cart (Web Animations, 750ms) to tab-bar cart on mobile / nav cart on desktop; light haptic.
- ProductSheet: vaul Drawer bottom sheet on mobile (drag to close), right drawer 520px on desktop; variant chips, qty, Add to cart, Buy now (adds + opens checkout at the address section).
Match class names and styles from the reference.
```

### Phase 5: Mobile app shell
```
@reference/hexbee/parts/00-page-markup.html @reference/hexbee/parts/02-base-and-sections.css
MobileAppShell.tsx (≤760px): bottom tab bar (Home, Categories, Search, Cart badge, Account) with safe-area padding and active indicator; sticky green cart bar (up to 3 thumbnails, "N items · ₹total", "You save ₹x") that slides away when a sheet is open; desktop shows the same bar floating bottom-right (340px). Account opens our mobile OTP login.
```

### Phase 6: One-page fast checkout
```
@reference/hexbee/DESIGN_SPEC.md @reference/hexbee/parts/11-store-catalog-cart-checkout.js (plus our order, coupon, pincode and payment API files)
CheckoutSheet.tsx exactly like the reference cart sheet: free-delivery bar, editable items, coupon input + HONEY10 suggestion + auto-remove below min, address form (autocomplete attrs, validation per DESIGN_SPEC §7, pincode serviceability + city autofill, saved-address tag), delivery slots, UPI/Card/COD cards, bill + savings, sticky Pay button with spinner text per method.
On pay: createOrder → Razorpay (UPI/card) or COD; success view with hexagon draw + tick, confetti, order id, 4-step tracking; save address to the customer profile and prefill next time. react-hook-form + zod if available.
```

### Phase 7: Compose page + theme switch
```
@apps/web/src/lib/store-theme.ts @apps/web/src/components/shop/hexbee-home.tsx
Compose hexbee-home.tsx in this order: HexBeeArtDefs, HexBeeHeader, HexBeeHero, Marquee + Categories, Products, Offer (HONEY10), Trust, Footer, MobileAppShell, ProductSheet, CheckoutSheet, PincodeSheet, toast. themeIdForStore returns 'hexbee' for slug hexbee or host hexbee*; set data-store-theme="hexbee" on <html>.
```

## 6. Real media later
```
Move HERO_MEDIA and PRODUCT_PHOTO into store settings (JSON on Store). Add an admin page to upload 12 step media (mp4/jpg/lottie json) + product pack shots (transparent PNG/WebP) to our storage, and pass them to HexBeeHero. Keep the illustration fallback on error.
```
Clips: 3–5s, 16:9, steady. Compress:
```bash
ffmpeg -i in.mov -t 4 -vf "scale=640:-2,fps=24" -an -c:v libx264 -preset veryfast -crf 28 -movflags +faststart out.mp4
```

## 7. Test checklist
```bash
pnpm --filter @gumasta/database db:seed-hexbee
# apps/web/.env → NEXT_PUBLIC_STORE_SLUG=hexbee
pnpm dev:web   # http://localhost:3100
```
- [ ] Side-by-side with `hexbee-store.html` at 1366px and 390px: same colours, fonts, spacing
- [ ] Hero: Honey → Ghee → Oil auto-rotate, drop 1→4, "Ready to ship", step click jumps, hover pauses, ghani bullock goes behind/in front of the mortar
- [ ] Shaded tiles show gradients, shadows and grain (if flat colours → HexBeeArtDefs missing or inside display:none)
- [ ] Product packs: glass highlights, kraft labels, lid ridges
- [ ] Mobile: app header, tab bar, cart bar, sheets drag to close
- [ ] Add → stepper → badge, fly-to-cart; checkout validation, HONEY10 below/above ₹599, COD + Razorpay test order, saved address on 2nd order
- [ ] Reduced motion: no autoplay; Lighthouse mobile ≥ 85
