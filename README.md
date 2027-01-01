# Moonhouse Curling

[![make.fun · best-curling-game-20261228-2125](https://make.fun/badge/best-curling-game-20261228-2125.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![rank](https://make.fun/badge/best-curling-game-20261228-2125/MAIOAO/moonhouse-curling/rank.svg)](https://make.fun/bounty/best-curling-game-20261228-2125/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)
[![reward](https://make.fun/badge/best-curling-game-20261228-2125/MAIOAO/moonhouse-curling/reward.svg)](https://make.fun/bounty/best-curling-game-20261228-2125?utm_source=github&utm_medium=readme&utm_campaign=best-curling-game-20261228-2125)

Entered in [Make the best curling game](https://make.fun/bounty/best-curling-game-20261228-2125) on make.fun.

A floodlit curling club under the moon: animated crowd tiers, ice that
changes every end, a live commentary ticker, and a championship bracket
with three named rivals between you and the trophy. Static files only:
open `game/index.html` through any static server and play offline.

## Modes

- **Championship** — quarter-final vs Pippa Frost (Club), semi-final vs
  Marcus Vale (Pro), final vs The Ember Skip (Champion). Bracket screen,
  trophy screen, and a career record (wins, losses, trophies) kept in
  `localStorage`.
- **Quick match** — one four-end match at Club, Pro or Champion AI. The
  rival guards a lead, peels your guard, freezes to buried stones,
  raises its own guard, hunts doubles, and plays the scoreboard in the
  last ends.

## How to play

- Aim with the mouse; Q/E sets the curl. The dotted preview is the
  unswept path on this end's ice (fast, true or heavy).
- Hold mouse or Space to charge the weight, release to deliver.
- Hold again while the stone slides to sweep: farther, straighter,
  frost flying. The final stone of an end drops into slow motion.
- Shot calls **1–6**: draw, guard, take-out, freeze (touch their shot
  stone), raise (promote your guard), double (drive one rival stone
  into another). Called shots are graded in the live stats panel.
- **V** replays your last shot. P pause, H help, M mute, R restart.

Big take-outs shake the sheet, the crowd rises for a stone on the
button, and the ticker calls every shot as it happens.

`main.ts` (Node 22.18+) copies `game/` and `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`.
