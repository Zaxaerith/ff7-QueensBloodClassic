# Changelog

This file tracks user-facing project state. Internal cleanup and unpublished source preparation do not change the released game.

## v1.8.0 — 2026-12-06

- Added Blood Hunter Analytics Dashboard (`player-analytics.ts`) with career stats, mode win rates, top cards, and a shareable profile card.
- Added custom match rules persistence to `match-archive.ts` for seamless Continue checkpoint restore.
- 新增血之猎人数据分析仪表盘、可分享个人名片与自定义规则断点续战恢复。

## v1.7.0 — 2026-12-05

- Added Arena Draft mode (`arena-draft.ts`): 15-pick 3-choice draft for a 7-win / 3-loss run against escalating opponents.
- Added Custom Match Mutators (`custom-rules.ts`) with 11-locale labels and match-flow integration.
- 新增竞技场 15 轮选秀 7 胜模式与自定义对局规则词缀。

## v1.6.0 — 2026-12-03

- Upgraded Blood Crawl to 2.0 with 30 Materia Relics, Materia Mastering upgrades, Mako Gil Shop, and Endless Abyss mode.
- Added AI Replay Coach (`replay-coach.ts`) with move-by-move eval curve, blunder & missed-lethal detection, and best-move recommendations.
- 升级 Blood Crawl 2.0（30 种魔晶石、精通升级、魔晄商店与无尽深渊模式），并新增 AI 复盘教练。

## v1.5.0 — 2026-12-01

- Added 13 unlockable Honor Appearances (card backs, tables, frames, and emblems) with pure-CSS FrameUI v3 styles, optional 13-texture local pixel pack (`tools/honor-appearance.py`), and 11-locale localization.
- Expanded Achievement Showcase from 30 to 40 trophies with retroactive sync and live unlock toasts.
- Added Daily Blood Trial (seeded daily modifier challenge with streak tracking) and an Interactive 4-Lesson Tutorial.
- 新增 13 项可解锁荣誉外观（纯 CSS 与可选本地像素贴图）、40 项奖杯成就、每日血战试炼与交互式新手教学。

## v1.4.0 — 2026-11-28

- Added Blood Crawl with a three-act branching Mako map, 20 Materia Relics, Heat 0–3, card and relic drafts, Campfires and Gold Saucer events.
- Added 30 trophy achievements with a Platinum trophy, retroactive sync and live unlock toasts.
- 新增 Blood Crawl 肉鸽模式与 30 项奖杯成就展示。

## v1.3.0 — 2026-11-27

- The local FF7 Original Art Pack generator and Windows launcher support 166 cards: 145 numbered and 21 derived tokens, with documented substitutes and three procedural PS1-style crystals.
- Added optional Career Collection Mode to unlock all 145 numbered cards across World Challengers, Boss, Tournament, Card Carnival, and Gold Saucer.
- Added the Card Carnival Puzzle Workshop, DFS solvability verification, and `QBP1-` puzzle share codes.
- 本地卡图生成器和 Windows 启动器支持 166 张卡；新增生涯收藏模式、谜题工坊、DFS 可解性验证及 `QBP1-` 分享码。

## v1.2.0 — 2026-11-27

- Expanded World Tour to all 33 Rebirth world challengers across 9 regions (including the 6 Keepers of the Cruor), added Blood Hunter Rank 1–12 progression, and added the Region Filter bar.
- Added Live Hover Move Preview (row/total score delta & destruction crosshair warnings), 1997 FF7 classic floating battle numbers, pixel shatter destroy VFX, classic FF7 blue-box pre/post-match banter, and an optional PS1 CRT scanline filter.
- Added Deck Builder rank curve & mechanic analysis, compact `QBC1-` deck share code copy/import, and Card Detail Parent ↔ Generated Token live preview links.
- Backported the `.pyc`/`.pyo` license audit filter fix to `desktop/freeze.py`.

## v1.0.0 — 2026-11-26

- Expanded World Tour to 20 challengers across 9 regions, added 8 archetype preset decks, and added Blood Hunter Rank 1–11 progression dossier.
- Added the Shinra-8 Cruise Tournament mode (5-round bracket + Red XIII exhibition match) with dedicated UI and legendary card VFX.
- Expanded Card Carnival to all 22 playable Classic-candidate puzzles (7 Chapter 6 + 15 Chapter 12).
- Added the M12 Shadowblood Queen boss challenge with dedicated bot strategy and tabletop atmosphere.
- Added the M11 Gold Saucer Wonderment Square suite (6 special-rule challenges and 3 multi-round Survival tiers with bonus draw lane and Nightmare round-5 Queen finale).
- Completed FrameUI v3 (1997 FF7 OG classic blue-window silver-bezel system unified with the Rebirth mako-slate tabletop across all four play modes).
- Added procedural Web Audio PS1-style synth SFX (`sfx.ts`), local challenge star / Survival medal tracking (`qbclassic.progress.v1`), and 11-language coverage.
- Preserved open rule-evidence conflicts, special-challenge parameter boundaries, and Card Carnival candidate opening boundaries; this is not a claim of full original-game parity, and default public builds contain no private art, models, or audio.

## v0.8.0-rc.1 — 2026-11-08

- Published the R3 GitHub Source Preview with its Windows x64 portable ZIP and SHA-256 sidecar.
- The release is a pre-release. It does not include private art or original FF7 archives.
- See [R3 release report](docs/R3_RELEASE_REPORT.md) for the frozen source commit, asset hashes, and publication checks.
