# Moonhouse Curling

A floodlit, four-end curling match against a rival skip who guards,
freezes and takes out. Static files only: open `game/index.html` through
any static server and play offline.

- Aim with the mouse; Q/E sets the curl.
- Hold mouse or Space to charge the weight, release to deliver.
- Hold again while the stone slides to sweep: farther, straighter.
- 1/2/3 call draw, guard or take-out weight. P pause, H help, M mute.

`main.ts` (Node 22.18+) copies `game/` and `screenshots/` to
`$MAKEFUN_OUTPUT_DIR` (or `/output`) and writes `dossier.json`.
