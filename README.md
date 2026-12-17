# Queen’s Blood Classic v1.9.0

<p align="center"><img src="docs/media/banner.svg" alt="Queen's Blood Classic" width="100%"></p>

<p align="center"><strong>Queen’s Blood card strategy with the classic 1997 Final Fantasy VII aesthetic.</strong></p>

<p align="center">
  <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases/latest"><img alt="Latest published release" src="https://img.shields.io/github/v/release/Zaxaerith/ff7-QueensBloodClassic?style=flat-square"></a>
  <a href="LICENSE"><img alt="Code license: GPL-3.0-only" src="https://img.shields.io/badge/code%20license-GPL--3.0--only-506779?style=flat-square"></a>
  <img alt="Web browser" src="https://img.shields.io/badge/platform-Web-287ca3?style=flat-square">
  <img alt="Windows x64" src="https://img.shields.io/badge/Windows-x64-0078D4?style=flat-square">
</p>
<p align="center"><a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases/latest"><strong>Download Windows build</strong></a> · <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases">Release notes</a> · <a href="https://github.com/Zaxaerith/ff7-QueensBloodClassic/issues">Report an issue</a></p>
<p align="center">166 card definitions including tokens · World Tour · Arena Draft · Puzzles · Classic blue windows</p>

The current source describes the v1.9.0 candidate experience; the release badge shows the latest published release.

---

[简体中文](README.zh-CN.md)

An unofficial, open-source single-player card game inspired by Queen’s Blood. Version **1.9.0** provides the expanded Classic candidate experience.

## Features

- Blood Hunter Analytics Dashboard (`player-analytics.ts`): career overview, mode win rates, top signature cards, shareable profile card export, and custom rules checkpoint restore (`match-archive.ts`).
- Arena Draft mode (`arena-draft.ts`): 15-pick 3-choice draft building a 15-card deck for a 7-win / 3-loss run against escalating opponents.
- Custom Match Mutators (`custom-rules.ts`): configure custom opening hand/row modifiers and rule mutators for custom single-player matches.
- Blood Crawl 2.0: a three-act branching Mako map, 30 five-color Materia Relics with Mastering upgrades, Mako Gil Shop, Heat 0–3, Endless Abyss mode, card and relic drafts, Campfires, and Gold Saucer events.
- AI Replay Coach (`replay-coach.ts`): move-by-move win-probability/eval curve, blunder & missed-lethal detection, and counterfactual best-move recommendations inside Replay.
- Daily Blood Trial (seeded daily modifier match with streak tracking) and an Interactive 4-Lesson Tutorial (`tutorial.ts`).
- 40-Trophy Achievement Showcase with a Platinum trophy, retroactive synchronization, live unlock toasts, and 17 Honor Appearances (4 defaults + 13 unlockable card backs, tables, frames, and emblems with pure-CSS FrameUI v3 styles and optional local pixel textures).

- A 3×5 board, 145 numbered card definitions, 21 derived cards, 8 archetype preset decks, Deck Builder rank curve & mechanic analysis, compact `QBC1-` deck share codes, and Card Detail Parent ↔ Generated Token live preview links.
- Three Bot difficulty levels, all 33 World Tour challengers across 9 regions (including the 6 Keepers of the Cruor, with a Region Filter bar), Blood Hunter Rank 1–12 progression, the Shadowblood Queen, and keyboard or gamepad controls.
- Shinra-8 Cruise Tournament (5-round bracket plus Red XIII exhibition match) and Gold Saucer Wonderment Square (6 special-rule challenges and 3 multi-round Survival tiers).
- Live Hover Move Preview (row/total score delta and destruction crosshair warnings), 1997 FF7 classic floating battle numbers, pixel shatter destroy VFX, classic FF7 blue-box pre/post-match banter, and an optional PS1 CRT scanline filter.
- An 11-language interface, FrameUI v3 (1997 FF7 OG classic windows unified with the Rebirth tabletop), and procedural Web Audio PS1-style synth SFX.
- Optional local BGM playback with volume and mute settings; no music files are included.
- Card Carnival includes 22 Classic-candidate puzzles and a Puzzle Workshop with DFS solvability verification and `QBP1-` share codes.
- Optional Career Collection Mode unlocks all 145 numbered cards through World Challengers, Boss, Tournament, Card Carnival, and Gold Saucer.
- Local generation supports 166 cards (145 numbered and 21 derived tokens), with documented substitutes and three procedural PS1-style crystal tokens.

Some complex card interactions remain candidates. #066 Two Face feedback and #134 J-Squad details still need verification against the original game.

## Play in a browser

Install Node.js 22.12 or newer, then run:

```sh
npm ci
npm run dev
```

Open the local address printed by Vite. The normal Web build works without card art and contains no private generated images.

## Generate and import private card art

Provide your own lawfully obtained FF7 Original PC game data. The repository includes local generation routes for 145 numbered cards and 21 derived tokens, but no original game archives, extracted models or textures, or generated private card images. The accepted M9 art collection covers all 166 IDs and remains private. Its artwork uses a documented mix of original game resources, close substitutes, original-resource/fan-made combinations, and fan-original models; none of those images or source assets are included here. Follow the [local generator guide](docs/LOCAL_ART_GENERATOR.md), then import your generated Art Pack in the desktop app or browser. The public generator does not claim to reproduce the private collection refinements.

## Windows desktop

The repository includes the desktop host and build instructions in [desktop/README.md](desktop/README.md). Cloud-built Windows packages are published on the [GitHub Releases page](https://github.com/Zaxaerith/ff7-QueensBloodClassic/releases). The published build has not received independent clean-VM compatibility certification.

## Build and checks

```sh
npm ci
npm run check
npm test
npm run build
```

See [gameplay and current limits](docs/GAMEPLAY.md), [local music setup](docs/LOCAL_AUDIO.md), [Art Pack v1 contract](docs/ART_PACK_CONTRACT.md), and [third-party notices](THIRD_PARTY_NOTICES.md).

## License and project status

Project source is GPL-3.0-only; see [LICENSE](LICENSE). This is an unofficial fan project, not affiliated with or endorsed by Square Enix. Final Fantasy VII and related names and materials belong to their respective owners. GPL covers this repository’s source and does not grant rights to third-party game assets or characters.
