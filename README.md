# Wyverwager

A browser-first wizard duel. Place your dragons, cast spells into enemy fog, and use Meditate to pass your turn for free. Mana replenishes after the rival acts. The first playable version pits you against a local computer opponent.

[Project notes](project-notes/README.md) preserve design decisions, implementation context, artwork prompts, and worldbuilding. Track actionable work in [GitHub Issues](https://github.com/dlalande/wyverwager/issues).

## Run locally

Use Node.js 24 or newer. The build requires no dependency installation.

- `npm run dev` serves the source app at `http://127.0.0.1:5173`. Refresh after editing.
- `npm run build` writes the static site to `dist/`.
- `npm run preview` serves the built site at `http://127.0.0.1:4173`. Visit once while connected to install the offline cache, then the built app can reopen offline. Deployments need HTTPS for service workers.
- To playtest on a device on the same local network, set `WYVERWAGER_LAN_ADDRESS` when starting the preview. For example, run `WYVERWAGER_LAN_ADDRESS=192.168.1.88 npm run preview` if that is your machine's LAN address. The preview listens on both loopback and the specified address.
- `npm test` runs the Node regression tests. `npm run test:browser` serves the browser regression page. See the [bug log](project-notes/bug-log.md#running-the-checks) for coverage and run instructions.

The current playtest uses a 14 × 14 board and five dragons for each wizard. Select **Start** in the throne room to summon the crystal ball and place your dragons. The game saves the current duel in the browser so you can resume on refresh. Confirming **Forfeit** from the opponent HUD clears the save and takes you back to the throne room.

During placement, Thornwing and Embercrest toggle between Right and Down. The other dragons rotate through all four directions. Elderwyrm bends across three cells, Embercrest occupies three in a straight line, Duskfang fills a 2 × 2 square, and Frostscale occupies five cells in a U.

`packages/game-core` owns the rules and player-specific views. `apps/web` owns presentation, local saves, and the computer opponent.

## Battlefield art

Each duel location is defined in `apps/web/src/battlefields.ts`. Use one continuous landscape plate for the sky, distant landmarks, playable ground, and near foreground. Compose for the crystal ball’s round crop and keep landmarks away from its extreme corners.

- Reserve two continuous areas of ground for the 14 × 14 grids. Rocks, worn paths, and sparse low vegetation can sit inside the footprints. Keep rivers, cliffs, and buildings outside them.
- Set each field’s position and depth in the location’s logical reference frame. Higher-resolution artwork can use the same frame. Use the same apparent cell scale on both sides unless their distance from the camera calls for different scales. Judge the size of trees and buildings against the dragon sprites in placement view.
- Paint local vegetation into the terrain. Use the separate mist texture and canopy openings to reveal selected trees already in the painting. Anchor optional treetops to the terrain and use cell-based trees for vegetation that can step aside during placement.
- Check the full view and both focused views. Confirm every cell is reachable and the spell scrolls clear both grids in landscape layouts.
