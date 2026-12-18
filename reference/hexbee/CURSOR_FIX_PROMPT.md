# HexBee UI fix: Cursor Composer prompt

Copy these files into the repo first:
```
apps/web/src/components/shop/hexbee/cart-math.ts      ← from this zip
apps/web/src/components/shop/hexbee/ProductImage.tsx  ← from this zip
reference/hexbee/hexbee-fix.css                        ← from this zip
```
Then open Composer (Agent mode), attach the screenshot, and paste:

```
@reference/hexbee/hexbee-fix.css @reference/hexbee/hexbee-store.html @apps/web/src/components/shop/hexbee/cart-math.ts @apps/web/src/components/shop/hexbee/ProductImage.tsx
@apps/web/src/components/shop/hexbee/CheckoutSheet.tsx @apps/web/src/components/shop/hexbee/HexBeeProductGrid.tsx @apps/web/src/app/layout.tsx @apps/web/src/app/globals.css
The live HexBee site (screenshot) is broken vs the reference. Fix all of these, nothing else:

1. Theme scope: set data-store-theme="hexbee" on <html> server-side in app/layout.tsx (not on a wrapper div), so portal-rendered drawers get the theme. If the Drawer/Sheet uses a portal, keep it in <body>.
2. CSS: append hexbee-fix.css to the END of globals.css, outside any @layer. Make CheckoutSheet / ProductSheet use these exact class names: sheet, sheet-head, sheet-body, sheet-foot, ci-list, ci, th, nm, stepper, co-sec, cp-row, field, ph, row2, pays, pay-opt, po, bill, tot, pay-sum, paybtn. Render the dim backdrop with class hb-overlay.
3. NaN qty / "—" totals: replace all cart arithmetic in CheckoutSheet, cart bar and header badge with computeTotals() + normaliseLine() + inr() + payLabel() from cart-math.ts. Stepper shows line.qty. Pay button text = payLabel(method, totals.total). Bill rows: Item total (MRP), Product discount, Coupon, Delivery (FREE or ₹49), To pay, You save.
4. Coupon block: input + Apply button in one .cp-row, plus the HONEY10 suggestion card like the reference (not a lone "Apply HONEY10" button).
5. Product images: use <ProductImage src={product.images?.[0]} alt category tint/> inside .card .media (position:relative; overflow:hidden). Badges .tag (left) and .off (right) are absolutely positioned inside .media, not on the card edge.
6. Offer banner: markup and classes exactly like the reference .coupon section (h3, p, dashed .code button HONEY10).
7. Line items: thumbnail 58px, name + size + price stacked, stepper on the right — the .ci grid in hexbee-fix.css.
Verify at 1366px and 390px against hexbee-store.html; no horizontal scroll, nothing clipped at the drawer edges.
```

## Data issues (admin side, not code)
- **Wild Forest Honey** card shows a **watermelon** photo → wrong image uploaded for that product. Replace it in HexBee Admin → Products.
- **Sesame Cold-Pressed Oil** and some others show an **empty box** → image URL is broken or missing. With `ProductImage` it will now show the HexBee oil bottle until you upload a real photo.
- Use square, light-background pack shots (1000×1000, WebP) for every product so the grid looks uniform.

## Quick self-check in Chrome DevTools
1. Inspect `<html>` → should have `data-store-theme="hexbee"`.
2. Inspect the checkout body → computed `padding: 16px 18px`. If 0, the CSS is inside a Tailwind @layer or the attribute is missing.
3. Console → `document.querySelector('.stepper b').textContent` should be a number, not `NaN`.
