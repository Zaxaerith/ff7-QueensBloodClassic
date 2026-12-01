# Honor appearance assets

All 13 unlockable honor appearance designs are **ACCEPTED**. Paths are relative to the private `local/appearance-pack/` directory. Retain the category-scoped `visualId` and unlock mapping from `src/honor-appearance.ts`.

| Key | Category | `visualId` | Approved design | Relative PNG path | Pixels |
| --- | --- | --- | --- | --- | --- |
| `card-back-shinra-inspired` | `card-back` | `shinra-inspired` | 舰内通行牌 | `card-back/shinra-inspired/card-back.png` | 112 × 160 RGB |
| `card-back-midgar` | `card-back` | `midgar` | 八炉环城 (Option A) | `card-back/midgar/card-back.png` | 112 × 160 RGB |
| `card-back-junon` | `card-back` | `junon` | 港防徽记 (Option A) | `card-back/junon/card-back.png` | 112 × 160 RGB |
| `card-back-gold-saucer` | `card-back` | `gold-saucer` | 星章代币 (Option B) | `card-back/gold-saucer/card-back.png` | 112 × 160 RGB |
| `table-mako` | `table` | `mako` | 炉槽导轨 (Option A) | `table/mako/surface.png` | 352 × 224 RGB |
| `table-gold-saucer` | `table` | `gold-saucer` | Wonder Square (Option B) | `table/gold-saucer/surface.png` | 352 × 224 RGB |
| `table-cosmo-canyon` | `table` | `cosmo-canyon` | 布根哈根天文仪 (Option A) | `table/cosmo-canyon/surface.png` | 352 × 224 RGB |
| `frame-shadowblood` | `frame` | `shadowblood` | 暗金冠角 (Option A) | `frame/shadowblood/border.png` | 96 × 80 RGBA |
| `frame-northern-crater` | `frame` | `northern-crater` | 结晶岩壁 (Option A) | `frame/northern-crater/border.png` | 96 × 80 RGBA |
| `frame-platinum` | `frame` | `platinum` | 银桂冠 (Option A) | `frame/platinum/border.png` | 96 × 80 RGBA |
| `emblem-shinra-champion` | `emblem` | `shinra-champion` | 冠军印章 (Option B) | `emblem/shinra-champion/emblem.png` | 64 × 64 RGBA |
| `emblem-shadowblood` | `emblem` | `shadowblood` | 黑红珐琅王冠 (Option A) | `emblem/shadowblood/emblem.png` | 64 × 64 RGBA |
| `emblem-platinum` | `emblem` | `platinum` | 银桂冠奖杯 (Option A) | `emblem/platinum/emblem.png` | 64 × 64 RGBA |

## FrameUI handoff

Resolve each listed path through the private asset loader before applying its image override. Use the existing `data-honor-*` selectors and the pure-CSS styles in [`site/honor-appearance.css`](../site/honor-appearance.css) as the fallback when an individual private image is absent or fails to load.

Each decoded image sets `--honor-png-<key>` and `data-honor-png-<key>` on `:root` (for example `--honor-png-card-back-shinra-inspired` and `data-honor-png-card-back-shinra-inspired`).

- **Card backs**: `--honor-png-card-back-<visualId>` overrides `--honor-back-art` at `100% 100%` with `image-rendering: pixelated`.
- **Tables**: `--honor-png-table-<visualId>` overrides `--honor-table-scene` at `100% 100%` with `image-rendering: pixelated`, paired with matching felt and tile colors.
- **Frames**: `--honor-png-frame-<visualId>` applies `border-image: url(…) 24 / clamp(12px, 1.7cqi, 22px) / 0 stretch` on `.frame-table::before` with `image-rendering: pixelated`.
- **Emblems**: `--honor-png-emblem-<visualId>` overrides the emblem `.honor-swatch` background at `84% 84%` with `image-rendering: pixelated`.

## Local runtime

The private development server and Windows host use the same [13-file allowlist](../shared/honor-appearance-assets.json). Start the source preview with `npm run dev:private -- --pack local/art-pack/queen-166`. On Windows, place the optional pack at `local/appearance-pack/` under the source checkout or next to the portable executable. The portable executable also checks the checkout's pack when launched from its `release/<bundle>/` directory.

Both hosts serve the files from memory over their existing loopback origin. The collection and gameplay activate each override only after the image decodes at the expected dimensions. An absent or unreadable file leaves that item's pure-CSS sample active. Runtime discovery uses the fixed directory and leaves local configuration unchanged. Public builds and release archives carry only the path contract and CSS samples.

## Local generation and provenance

Run `python -B tools/honor-appearance.py` from the repository root with the Pillow version in [`tools/requirements-art.txt`](../tools/requirements-art.txt). The tool reads `qb.local.json` by default. `--paths FILE` or `QB_LOCAL_PATHS` selects another local path file. `--source DIRECTORY` selects a game installation or an FF7 data folder for this run. In the path file, `sources.bindings` selects `flevel.lgp` directly and takes precedence over `sources.game`.

All 13 textures are original pixel designs. Their selected palettes are sampled at generation time from `field/flevel.lgp` (`nmkin_1`, `md1stin`, `mds7`, `ujunon1`, `games_1`, `cos_top`, `las0_1`) and `menu/menu_us.lgp` (`btl_win_l.tex`) in the user's FF7 Original PC installation. The generator contains the drawing recipes and requested color targets. Original archives stay untouched and the 13 generated PNGs stay in the ignored `local/appearance-pack/` directory.
