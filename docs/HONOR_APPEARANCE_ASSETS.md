# Honor appearance assets

V15-B2.1 records these three designs as **ACCEPTED**. Paths are relative to the private `local/appearance-pack/` directory. Retain the category-scoped `visualId` and unlock mapping from `src/honor-appearance.ts`.

| Category | `visualId` | Approved design | Relative PNG path | Pixels |
| --- | --- | --- | --- | --- |
| `card-back` | `shinra-inspired` | B · 舰内通行牌 | `card-back/shinra-inspired/card-back.png` | 112 × 160 RGB |
| `table` | `mako` | A · 炉槽导轨 | `table/mako/surface.png` | 352 × 224 RGB |
| `frame` | `shadowblood` | A · 暗金冠角 | `frame/shadowblood/border.png` | 96 × 80 RGBA |

## FrameUI handoff

Resolve each listed path through the private asset loader before applying its image override. Use the existing `data-honor-*` selectors and the CSS in [`site/honor-appearance.css`](../site/honor-appearance.css) as the fallback when an individual private image is absent or fails to load.

| Hook | Rendering with the private PNG | CSS fallback |
| --- | --- | --- |
| `data-honor-card-back="shinra-inspired"` | Set `--honor-back-art` to the image centered at `100% 100%`, `no-repeat`, on `#232527`. Use `--honor-back-edge: #767772` and pixelated scaling for the existing backs and swatch. | Existing `--honor-back-art` and edge paint from the honor stylesheet. |
| `data-honor-table="mako"` | Set `--honor-mako-scene` to the image centered at `100% 100%`, `no-repeat`, on `#0c1c1d`. Pair with `--honor-mako-felt: #1c2b29`, `--honor-mako-tile: #244039`, and `--honor-mako-tile-alt: #29443c` on the existing background hooks. | Existing green scene, felt and tile variables. Keep the existing layout and occupied-tile and move-preview styling. |
| `data-honor-frame="shadowblood"` | Apply to the decorative `.frame-table::before` behind the play surface. Use `border-image: url(…) 24 / clamp(12px, 1.7cqi, 22px) / 0 stretch` with pixelated scaling, a transparent center, a `#92744d` edge and `0 3px #211219, 0 7px 12px #09070bba` shadow. | Existing `--honor-frame-edge` and `--honor-frame-shadow`. Keep the plain border active as the fallback when applying the optional border image. |

## Local runtime

The private development server and Windows host use the same [three-file allowlist](../shared/honor-appearance-assets.json). Start the source preview with `npm run dev:private -- --pack local/art-pack/queen-166`. On Windows, place the optional pack at `local/appearance-pack/` under the source checkout or next to the portable executable. The portable executable also checks the checkout's pack when launched from its `release/<bundle>/` directory.

Both hosts serve the files from memory over their existing loopback origin. The collection and gameplay activate each override only after the image decodes at the expected dimensions. An absent or unreadable file leaves that category's CSS sample active. Runtime discovery uses the fixed directory and leaves local configuration unchanged. Public builds and release archives carry only the path contract and CSS samples.

## Local generation and provenance

Run `python -B tools/honor-appearance.py` from the repository root with the Pillow version in [`tools/requirements-art.txt`](../tools/requirements-art.txt). The tool reads `qb.local.json` by default. `--paths FILE` or `QB_LOCAL_PATHS` selects another local path file. `--source DIRECTORY` selects a game installation or an FF7 data folder for this run. In the path file, `sources.bindings` selects `flevel.lgp` directly and takes precedence over `sources.game`.

The card back and border are original pixel designs. The table layout and surface markings are original. Its selected green-gray colors are sampled at generation time from the `nmkin_1` palette in the user's FF7 Original PC `field/flevel.lgp`. The generator contains the drawing recipes and requested color targets. The original palette stays in the game archive and the three generated PNGs stay in the ignored local pack.
