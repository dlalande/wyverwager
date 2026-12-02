# Wyverwager

A browser-first wizard duel. Place your dragons, cast Firebolt into enemy fog, and use Meditate to pass your turn for free. Mana replenishes after the rival acts. The first playable version pits you against a local computer opponent.

## Run locally

Use Node.js 24 or newer. The build requires no dependency installation.

- `npm run dev` serves the source app at `http://127.0.0.1:5173`. Refresh after editing.
- `npm run build` writes the static site to `dist/`.
- `npm run preview` serves the built site at `http://127.0.0.1:4173`. Visit once while connected to install the offline cache, then the built app can reopen offline. Deployments need HTTPS for service workers.

The current playtest uses a 14 × 14 board for each wizard and five dragons per fleet. The game saves one local duel per rules version in the browser. Use **New duel** to replace the current version’s save.

During placement, rotate any footprint in 90° steps. Either three-cell dragon can use a straight or bent footprint.

`packages/game-core` owns the rules and player-specific views. `apps/web` owns presentation, local saves, and the computer opponent.
