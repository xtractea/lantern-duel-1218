# 🏮 Lantern Tide Duel

[![make.fun · best-card-game-20261218-0000](https://make.fun/badge/best-card-game-20261218-0000.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![rank](https://make.fun/badge/best-card-game-20261218-0000/xtractea/lantern-duel-1218/rank.svg)](https://make.fun/bounty/best-card-game-20261218-0000/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)
[![reward](https://make.fun/badge/best-card-game-20261218-0000/xtractea/lantern-duel-1218/reward.svg)](https://make.fun/bounty/best-card-game-20261218-0000?utm_source=github&utm_medium=readme&utm_campaign=best-card-game-20261218-0000)

Two keepers. One harbour. Whoever's light still burns at dawn wins.

An original browser card battler: you and Keeper Nyx each defend a lantern
heart of 24 across three harbour lanes. Spend oil that grows every round to
light creatures and cast spells, then strike with the lanterns that are ready.

## How to play

- **Oil** 🛢️ grows by 1 each round (max 7) and refills — bank a big turn or
  curve out cheap lanterns.
- **Lanes**: creatures sit in West Pier, the Channel, or East Pier. A creature
  wakes the round after it is lit, unless it has **Swift** 💨.
- **Guards** 🛡️ must be struck before anything behind them.
- **Elements counter for +2**: ▲ Ember melts ◆ Gale, ◆ Gale erodes ■ Stone,
  ■ Stone dams ● Tide, ● Tide douses ▲ Ember. Colour and shape both tell them
  apart.
- **Resonance** ✨: two same-element lanterns on your side strike for +1.
- **Nyx telegraphs**: her intent line above her lanes tells you what she is
  planning, so every loss is one you could have read. Pick 🌙 Calm Night or
  ⛈️ Storm Night on the title screen.
- Mouse, or keys **1–7** to pick a card, **Space** to end the turn, **R** to
  restart, **Esc** to cancel a selection.

Bring Nyx from 24 to 0 before she snuffs you out. Deck-out fatigue means the
tide always settles the duel eventually.

## Run it

Static files, no build step, no network: serve `game/` with any static server
and open `index.html`. Source is split by job under `game/src/` —
`cards.js` (the pool and element cycle), `engine.js` (rules and combat),
`ai.js` (Nyx's readable plan), `render.js` (table, input, sound).

Hand-in for make.fun: `MAKEFUN_OUTPUT_DIR=/tmp/lantern-out node main.ts`
copies `game/` and `screenshots/` out and writes `dossier.json`.

Screenshot poses are built into the game itself: `?shot=battle`, `?shot=title`,
`?shot=win`, and `?shot=loss` (with `&seed=N`) arrange real engine states, so
every screenshot in `screenshots/` is the game's own code rendering.
