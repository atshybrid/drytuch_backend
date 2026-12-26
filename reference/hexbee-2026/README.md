# HexBee storefront, 2026 skin

The live design is the code itself:

- `apps/web/src/components/shop/hexbee/` (pages, checkout sheet, bee journey)
- `apps/web/src/styles/hexbee.css` (all styles, scoped to `html[data-store-theme='hexbee']`)
- `apps/web/public/hexbee/` (pictures and font)

This folder holds what made the pictures, so they can be made again.

| File | Makes |
|------|-------|
| `render/bee.py` | The bee: flying strips (`fly 480 56 38,66,90 6`) and the resting bee (`land 560 72 1`) |
| `render/packs.py` | Hero jar, honey jars, ghee jars, oil bottles, comb |
| `render/meadow.py` | Pink flower (`flower`) and the blurred meadow (`bg`) |
| `render/labels.mjs` | Label artwork (HTML, then a screenshot per label) from the shop logo |
| `render/to-web.mjs` | PNG renders to the WebP files in `apps/web/public/hexbee` |

Run one at a time, headless (Blender 4.5, Cycles, CPU):

```bash
nice -n 10 blender -b --factory-startup -P reference/hexbee-2026/render/bee.py -- <outdir> fly 480 56 38 6
node reference/hexbee-2026/render/to-web.mjs <folder with fly/ and packs/>
```

## Sources and licences

| Item | Source | Licence |
|------|--------|---------|
| Bee, jars, bottles, dipper, comb, flower | Modelled in the scripts here | Own work |
| Meadow light and background | Poly Haven, HDRI "Meadow 2" (polyhaven.com/a/meadow_2) | CC0, commercial use allowed |
| Bricolage Grotesque (`fonts/bricolage-latin.woff2`) | Google Fonts | SIL Open Font License 1.1 |
| Logo on the labels | The shop's own uploaded logo | HexBee |

The pack pictures are illustrations. `pack-image.ts` uses them only while a product has no real uploaded photo
(its image is missing or is an Unsplash stock link). Upload a real photo in admin and it shows instead.
