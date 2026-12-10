# Implementation and playtest notes

## Architecture

TypeScript was chosen for the fast browser feedback loop. Revisit porting when there is a concrete native target. The current stack uses plain TypeScript, DOM, CSS, Canvas, and WebP. The build uses Node's TypeScript stripping and requires no package install. Start with [the project run commands](../README.md).

| Location | Responsibility |
| --- | --- |
| [Game core](../packages/game-core/src/index.ts) | Board geometry, placement, spells, mana, immutable move resolution, battle events, and player views |
| [Web entry point](../apps/web/src/main.ts) | Duel flow, placement interactions, spell targeting, and HUD |
| [Session](../apps/web/src/session.ts) | Browser-local save, version-aware move replay, saved view options, and reconstructed scorch history |
| [Computer player](../apps/web/src/computer.ts) | Random setup, dragon placement helpers, and opponent decisions |
| [Battlefields](../apps/web/src/battlefields.ts) and [camera](../apps/web/src/battlefield-camera.ts) | Location art, ground projection, camera framing, fog masks, anchored props, and upright spell remnant placement |
| [Scorch marks](../apps/web/src/scorch-marks.ts) and [dragon wounds](../apps/web/src/dragon-wounds.ts) | Renderer for missed ground and localized dragon damage |
| [Build script](../scripts/web.mjs) and [service worker](../apps/web/sw.js) | Versioned static and offline build |

The save stores the ordered moves, rules version, placement flag, view options, and the chosen opponent name. Replay rebuilds rules state and visual history. Older saves get a name when loaded and preserve it on the next save. The placement save can contain zero to five player dragons. Card selection and portrait flights are transient, while each successful summon is saved as an ordinary placement move. Keep seeds deterministic for effects that must look the same upon refresh. New save fields should default safely for existing saves. Legacy saves can have flexible three-cell footprints, so retain the supported legacy sprites and replay behavior when changing assets or placement.

Offline single-player is a project requirement. Optional cross-device saves and authoritative online multiplayer are future directions. Keep game rules independent of browser APIs and transport. A future server should apply the same rules and send player-specific views that protect hidden opponent placements. The current local renderer has access to both sides to build art, so it is a local implementation rather than an online trust boundary. Multiplayer waiting rooms, reconnect behavior, server stack, and persistence choices remain open.

## Layout and visual verification

- The gameplay and HUD share a fixed 1200 × 900 logical stage. Within it, the crystal ball, live battlefield, scrolls, and base scale together by 1.154 from the top center. The base reaches the safe-area edges and the status plate remains in view. The glass itself has a 470 px radius and rises 12 px above the unscaled stage at its crest. A shaped foreground clip puts the raised shoulders and lower lip in front of the glass while leaving the rest of the cradle behind it. The focused camera frames the visible lens above the scrolls, and the floating rotation control is positioned relative to the cradle. Wider aspect ratios reveal more of the keep backdrop. Check 4:3 and 16:9 in landscape. Phones and tablets can require landscape. A 4K display scales the logical scene, and Apple TV is a possible future target.
- The camera generates a radial displacement map once at the logical lens size. The SVG filter samples the live battlefield and mist inward at the edge, with distortion starting at 85% of the lens radius so the playable grids remain aligned with their hit targets.
- The glass uses the approved reflection artwork exported with true transparency over the live scene, plus separate contact shadows. Check it with Zoom off and on to verify that the reflections stay registered to the cradle while the battlefield moves.
- Verdant Valley uses a 1536 × 1024 logical landscape frame with a 3072 × 2048 runtime image. Terrain, grids, effects, tree props, and fog use the same camera. Ground overlays use the board projection, while upright Lightning Bolt sprites anchor at projected cell centers.
- Each territory keeps its fog layer and drift animation mounted. An attack rasterizes a standalone alpha mask with feathered cuts and the river opening within the fog bank’s bounds. The game keeps the current mask installed until the replacement bitmap has decoded. Safari can leave an inline SVG mask stale after its path changes. [WebKit bug 327381](https://bugs.webkit.org/show_bug.cgi?id=327381)
- For camera or board changes, check all 196 cells per grid at focused zoom. Check that selecting a spell preserves the crystal rim, target-cell reachability, focus without page scrolling, and the status plate. Check the opponent waits for the camera to settle.
- For rendering changes, inspect a mixed cast with misses, wounds, and a kill on both sides. Check overlapping area footprints, fog cutouts, art at default and focused scale, and reload of an older duel. Verify the reduced motion path if changing animation.
- Build before calling an iteration complete. Use the existing local preview when possible and avoid overwriting David's active test save.
- The local preview reads built assets from disk on each request, so a refresh picks up a rebuilt game. Restart the preview when scripts/web.mjs changes, including when it adds a new image format.
- When a local preview tab requests a removed build's artwork after a rebuild, the preview serves the corresponding image from the current build. Deployed service worker updates let open duels finish with their current cached build before replacing it.
## Cast sequencing

`castMove` prepares the move once, including the exact Dragon Fury blast groups. The UI locks targeting and view toggles while the pre-impact animation plays. The prepared result is then committed and saved, and the existing impact and handwriting timing takes over. Reduced motion applies the result directly. Leaving a duel cancels the animations and discards the pending result. The opponent's visual event never receives dragon positions.
