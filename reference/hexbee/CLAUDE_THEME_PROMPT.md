# Claude / Cursor — HexBee theme fix (copy-paste prompt)

Use this **exactly** when the live site still looks broken (checkout white, Pay button empty, Cart NaN, grid not like reference).

---

## Copy this entire block into Claude (Agent mode)

```
You are fixing HexBee storefront CSS on Gumasta monorepo. Do NOT redesign. Match reference/hexbee/hexbee-store.html + DESIGN_SPEC.md.

GOAL: One theme overlay file + correct wiring. No scattered HexBee rules in globals.css middle.

FILES (source of truth):
- apps/web/src/styles/hexbee-reference.css  ← base reference (already @import top of globals.css)
- apps/web/src/styles/hexbee-theme.css      ← ALL overrides (checkout portal, catalog, coupon, tokens)
- apps/web/src/app/globals.css                ← MUST end with hexbee-theme.css content ONLY (outside @layer). NO duplicate HexBee blocks in the middle of globals.css.

THEME FILE RULES (hexbee-theme.css):
1. First block — tokens on ANY node with theme:
   :where(html[data-store-theme='hexbee'], [data-store-theme='hexbee']) { --hb-gold; --hb-amber; ... }

2. Checkout / portal (classes from reference, NOT Tailwind):
   .hb-overlay + .hb-overlay.on  (dim backdrop z-index 200)
   .sheet + .sheet.open          (drawer z-index 210, transform slide)
   .sheet-body { padding: 16px 18px; }
   .ci .th { position: relative; width/height 58px; overflow hidden; }
   .paybtn { color #FFF6E3; display flex; }
   .sheet .paybtn::after { display: none !important; }  ← reference animation hides Pay text

3. Catalog ONLY under:
   html[data-store-theme='hexbee'] .hexbee-shell .card ...
   Media height 210px desktop, 140px mobile (reference). Grid uses SVG art (.hb-prod-art), not random admin photos.

4. Offer banner ONLY under:
   html[data-store-theme='hexbee'] .hexbee-shell .coupon ...

5. NEVER add unscoped global .card { aspect-ratio } or html .card .media img { object-fit: contain } — that breaks reference.

6. Every var() must have hex fallback: var(--hb-brown, #3A2210)

REACT WIRING (already in repo — verify, do not break):
- apps/web/src/app/layout.tsx: data-store-theme="hexbee" on <html> and <body> when store/host is hexbeefarms / hexbee slug
- apps/web/src/components/shop/hexbee/CheckoutSheet.tsx:
  - createPortal(..., document.body)
  - data-store-theme="hexbee" on .sheet and .hb-overlay
  - Classes: sheet, sheet-head, sheet-body, sheet-foot, hb-overlay, ci-list, ci, th, nm, stepper, co-sec, cp-row, cp-sug, paybtn, pay-sum
- apps/web/src/store/cart.ts: persist name hexbee-cart-v2; normalizeCartItems(); count() never NaN

FORBIDDEN:
- Putting data-store-theme only on .hexbee-shell div (portal drawer is on body)
- Pasting hexbee-fix into @layer tailwind
- ProductImage img with position:absolute without .th { position:relative }
- Leaving .paybtn::after sweep from hexbee-reference.css

VERIFY after build:
1. DevTools <html data-store-theme="hexbee">
2. Checkout .sheet-body computed padding 16px 18px
3. .hb-overlay.on visible when drawer open
4. Pay button shows text "Pay ₹… · UPI"
5. Cart badge number not NaN
6. Grid cards uniform SVG jars (reference style)

Deploy: ./infrastructure/coolify/deploy-remote.sh
User hard refresh + clear localStorage key hexbee-cart-v2 if ghost lines.

Reference: @reference/hexbee/hexbee-store.html @reference/hexbee/DESIGN_SPEC.md @apps/web/src/styles/hexbee-theme.css @apps/web/src/components/shop/hexbee/CheckoutSheet.tsx
```

---

## File layout (exactly ala undali)

| File | Role |
|------|------|
| `hexbee-reference.css` | Ported reference HTML CSS (scoped `html[data-store-theme='hexbee']`) |
| **`hexbee-theme.css`** | **Fix layer** — tokens, portal drawer, catalog, coupon, paybtn fix |
| `globals.css` | Tailwind + other tenants; **last lines = contents of hexbee-theme.css** (sync when theme file changes) |
| `layout.tsx` | SSR `data-store-theme="hexbee"` |
| `CheckoutSheet.tsx` | Portal + `data-store-theme` on sheet |
| `cart-math.ts` | Totals / normaliseLine (no NaN) |
| `ProductImage.tsx` | `.hb-prod-photo` / `.hb-prod-art` — no absolute img without relative parent |

---

## Sync command (after editing hexbee-theme.css only)

```bash
# Remove old tail from globals (from marker line) then re-append:
MARKER='HexBee overlay — source:'
head -n "$(grep -n "$MARKER" apps/web/src/app/globals.css | cut -d: -f1)" apps/web/src/app/globals.css > /tmp/globals-head.css
{ cat /tmp/globals-head.css; echo ""; tail -n +7 apps/web/src/styles/hexbee-theme.css; } > apps/web/src/app/globals.css
```

---

## Admin (not CSS)

- Wrong product photos (watermelon on honey) → HexBee admin → Products
- Uniform grid photos later → upload 1000×1000 pack shots; then optionally enable `src={p.image}` in HexBeeProductGrid
