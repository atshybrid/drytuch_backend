# HexBee — exact design spec

Source of truth: `reference/hexbee/hexbee-store.html`. Split copies in `reference/hexbee/parts/` (same code, smaller files for Composer).
Composer must match these values exactly. Don't round, rename or "simplify".

## 1. Colour tokens
| Token | Value | Use |
|---|---|---|
| `--hb-gold` | `#F4A916` | primary accent, Add buttons, flow line, nodes |
| `--hb-amber` | `#D97A06` | eyebrow text, hover, shine text |
| `--hb-honey` | `#FFC83D` | hero orb |
| `--hb-brown` | `#3A2210` | ink, primary buttons, active tab |
| `--hb-brown-2` | `#6B3F1D` | secondary ink, Telugu line |
| `--hb-cream` | `#FFF6E3` | page background |
| `--hb-cream-2` | `#FDEBC4` | progress track, icon tiles |
| `--hb-leaf` | `#4E7A2A` | stepper, cart bar, "Ready to ship", OFF badge |
| `--hb-white` | `#FFFDF8` | cards, sheets |
| `--hb-muted` | `#8A6A4B` | secondary text |
| `--hb-line` | `rgba(58,34,16,.1)` | borders |
| `--hb-ok` / `--hb-err` | `#2F8F46` / `#C8371D` | validation, savings |
| `--radius` | `22px` | cards |
| `--shadow` | `0 18px 40px -18px rgba(58,34,16,.45)` | floating elements |

Story backgrounds (hero `.hx-bg`, cross-fade .9s): honey `radial(#FFE29A → #FFF6E3 62%)`, ghee `radial(#FFF0B8 → #FFF8EA)`, oil `radial(#E2EFB8 → #FAF6E4)`, all at `120% 90% at 80% 10%`.

## 2. Typography
- Display: **Fraunces** 500/700/800. Hero title `clamp(2.2rem,4.6vw,3.7rem)`, line-height 1.02, letter-spacing -.02em; mobile 1.95rem.
- Body/UI: **Manrope** 400–800. Base 16px; buttons 800 weight.
- Telugu: **Noto Sans Telugu** 500/700, only on `.te` elements.
- Shine word (`.shine`): gradient `#D97A06 → #FFE08A → #D97A06`, 220% size, 3.5s linear loop.

## 3. Layout and breakpoints
- Container `.wrap`: max 1200px, 16px side padding.
- Breakpoints: **≤1000px** product grid 3 cols · **≤900px** hero single column · **≤760px = mobile app mode** (app header, bottom tab bar, bottom sheets, 2-col grid).
- Product grid: 4 cols / 20px gap desktop, 2 cols / 12px gap mobile.
- Sheets: desktop right drawer 460px (PDP 520px); mobile bottom sheet max 92dvh, radius 26px, drag-down > 110px closes.

## 4. Hero process flow
**Structure:** tabs → (copy | product card) → flow strip (max 1000px, 4 step cards, 24px gap; mobile 8px).

**Timeline per story** (one rAF loop; total 9.6s):
| Constant | Value | Meaning |
|---|---|---|
| `STEP` | 2.2s | time per step 1–3 |
| `TRAVEL` | 0.7s | drop moves to next node during the last 0.7s of a step (ease-in-out quad) |
| `LAST` | 1.5s | step 4 active, then "Ready to ship" |
| `HOLD` | 2.3s | product card ready state, then next story |

**Flow line:** cubic curve through each card's top-centre, control points at 40% / 60% of the gap, lifted 24px (mobile 12px). Background path dashed `5 7`, `rgba(58,34,16,.25)`, 3px, dash-offset loops −12 per second. Progress path `#F4A916` 4px. Nodes r=14 (mobile 10): idle white/grey, active brown with gold stroke, done gold. Drop r=7 (mobile 5), gold with 6px glow.

**Step card states:** idle opacity .74 · active opacity 1, translateY(−6px), 3px gold ring · done opacity .95. Entry stagger 0/.08/.16/.24s, 0.55s.

**Product card:** 280px, art 180px tall, floats (6s). On story change pops (0.8s spring). Ready badge springs in at `STEP*3+LAST`. Add button pulses twice.

**Pause rules:** hover on flow (hover devices only), hero off-screen (IntersectionObserver .2), tab hidden. Reduced motion: no autoplay, all steps done.

**Stories:**
| Story | Product | Steps |
|---|---|---|
| 🍯 Raw Honey | Wild Forest Honey 500 g (id 1, v 1) | Wild flowers · Back to the hive · Capped combs · Cold-spun & jarred |
| 🧈 A2 Bilona Ghee | A2 Bilona Cow Ghee 500 ml (id 3, v 1) | Free grazing · Hand-milked · Bilona churned · Slow-cooked |
| 🫒 Cold-pressed Oil | Wood-pressed Groundnut Oil 1 L (id 5, v 0) | Hand harvested · Sun-dried · Wooden ghani · Bottled unrefined |

## 5. Illustration system
- Tiles: `viewBox 0 0 160 110`, `preserveAspectRatio xMidYMid slice`, card aspect 16/9.
- Every tile = background (`outdoor()` or `indoor()`) → objects with `shadow()` → `fin` (vignette `#gVig` + grain `#fGrain` at 14%).
- All colours come from the shared library in `parts/art-defs.svg` (`#gHoney`, `#gGlass`, `#gClay`, `#gIron`, `#gCowBody`, `#pComb`, …). It must be rendered **once** in the page, not inside `display:none`.
- Product packs (`parts/10-product-art.js`): honey jar, ghee jar, oil bottle, `viewBox 0 0 100 120`, used in grid, PDP, cart, hero card.
- Real media overrides any tile: `HERO_MEDIA[story][step] = {video|img|lottie}`. Video plays only on the active step. Error falls back to the illustration.

## 6. Motion catalogue (do not change)
| Element | Animation |
|---|---|
| Hero drip | scaleY 1 → 1.55, 4s, delays 0 / 1.2 / 2.1 / .6s |
| Bees | wing flap .09s; flight paths 14s / 18s / 16s |
| Sunflower / trees | sway ±3°, 3.2s |
| Honey frame | rises 28px → 0, 2.6s loop |
| Jar / bottle fill | scaleY .08 → 1, 3s; cap drops at 72–82% |
| Cow | head graze 0 → 16°, 4.5s; tail 2.6s; ear flick 3.2s; walking legs ±16°, .8s |
| Bilona | rope ends alternate .6s; rod twist .35s; makkhan pops at 30–50% of 3s |
| Fire | flames scaleY 1 → 1.35, .35s alternate; embers rise 24px, 1.8s |
| Ghani | bullock on ellipse R 56 × 12 at 1.2 rad/s, scale .12–.17, z-swap behind/in front of mortar |
| Card hover | lift 6px, image scale 1.08 + rotate −4°, shine sweep .8s |
| Fly to cart | 750ms arc, cubic-bezier(.5,0,.3,1), target = tab-bar cart (mobile) / nav cart (desktop) |
| Sheets | 450ms cubic-bezier(.2,.9,.2,1) |

## 7. Commerce rules
- Free delivery ≥ ₹599, else ₹49. Coupon HONEY10 = 10% off, min ₹599, auto-removed below min.
- Validation: mobile `^[6-9]\d{9}$`, pincode 6 digits, address ≥ 8 chars, name ≥ 2.
- Pincode: `50[0-2]` → Hyderabad next-day; `5[0-3]` → 2–3 days; other 1–8 → 3–5 days.
- Payment: UPI (default, "FASTEST"), Card, COD. Address saved after first order and prefilled next time.
