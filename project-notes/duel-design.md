# Duel and presentation decisions

## Core duel

Two wizards use crystal balls and spell scrolls to duel remotely. Hidden placement and area spells make the duel about reading the board and managing mana. Use **opponent**, **your opponent**, **dragon**, **wounded**, and **killed** in the UI. A collective term for the dragons is still open. Use plain dragon terminology where a group name adds little. The code can retain internal identifiers such as `rival` and `firebolt`.

Each side has a 14 × 14 grid and five dragons. A dragon is killed when every cell in its footprint has been hit. The challenger casts first and starts with 10 mana. In the current local duel the opponent starts at 0 and gains 10 after the challenger's first action, so it has 10 for its first turn. Each side gains 10 mana after the other wizard acts, including when that wizard meditates. Meditate costs 0, passes the turn, and grants no immediate mana to its caster. The UI presents the player's mana and both remaining-dragon counts.

| Dragon | Cells | Footprint |
| --- | --- | --- |
| Thornwing | 2 | Straight |
| Embercrest | 3 | Bent |
| Frostscale | 3 | Straight |
| Elderwyrm | 4 | 2 × 2 square |
| Duskfang | 5 | U shape |

The roster has fixed shapes. The placement controls allow movement and rotation in 90° steps. The default artwork orientation should look toward the opponent. The C# layouts supplied footprint references. The new game generates its own randomized placements.

## Spells and battlefield feedback

| Spell | Mana | Footprint and lasting mark on missed ground |
| --- | ---: | --- |
| Lightning Bolt | 5 | One unrevealed cell. A fine ground gouge with an upright fused-glass remnant selected from five variants. |
| Fireball | 20 | One 2 × 2 blast. At the bottom or right edge it extends inward. One blackened center at the meeting point of the four squares, fading through brown into grass. |
| Blood Storm | 35 | One full column with at least one unrevealed cell. A continuous, narrow dark red-brown trench. |
| Ice Strike | 35 | One full row with at least one unrevealed cell. A dense volley of separate, thin ice javelins in the ground, with varied height, tilt, and spacing. |
| Dragon Fury | 60 | Casts immediately when ready. Every surviving caster dragon contributes a random 2 × 2 Fireball-style blast. Overlapping cells take one hit. |
| Meditate | 0 | Passes the turn. |

Fireball scorches its full 2 × 2 footprint, and Blood Storm leaves a continuous trench down the targeted column. Both ground effects extend beneath hit dragons. Other spells apply ground marks to misses and revealed mana bottle cells. Dragon hits show localized physical wounds in the struck cell. A killed dragon reveals its whole fallen pose. Keep the battle damage readable as char, torn wings, and occasional dry bone detail. Spell geometry remains clear through the separate ground effects, wound art, fallen poses, and brief impact animation.

- New duels hide four mana bottles in unoccupied cells on each side once dragon placement ends. Neither dueler sees them before an attack lands. Three bottles award 20 mana each and one awards 50. Once struck, a bottle cell shows the spell's usual ground mark and a small glowing pool with continuous vapor and occasional rising sparks. Reduced motion shows the pool and a stationary glow. The caster receives the mana immediately. The save keeps the random seed so replay restores the bottle locations, ground marks, and effects on revealed cells. Duels saved before the feature keep their original rules. [Issue #1](https://github.com/dlalande/wyverwager/issues/1)

## Placement, fog, and camera

- A fresh visit opens in Eldran Vale’s keep at night under the same title banner used in the duel. He sits on his throne with a grounded staff, a library and a misting marble font beside him, and Verdant Valley and a distant castle visible through the windows. The light flickers softly at each flame, and the tip of the staff glows and fades slowly. **Start** moves the camera toward the table as the circular inlay turns 90° in the tabletop plane and opens. The surrounding wood stays still. The whole crystal assembly rises, including the bronze cradle, wooden pedestal, and brass plate. It hovers while the hatch closes, then lands as the room transitions to daylight. The room uses the same fixed 4:3 safe area as the duel. [Issue #6](https://github.com/dlalande/wyverwager/issues/6)
- Placement starts immediately after the summoning with all five dragons randomized in position and rotation. Both territories stay in view with clear ground on both sides. **Begin Duel** sits beside **Home** during placement. **Home** asks for confirmation in the game before returning to the throne room. Reloading resumes the saved duel until **Start** replaces it with the next one.
- Hovering an unselected dragon highlights its full footprint. Clicking a dragon selects it, reveals a floating **Rotate** control below it, and previews its full shape when moving. Placed dragons show their artwork.
- **Begin Duel** rolls charcoal-gray fog with sparse purple highlights over both territories before the first cast. **Reveal** clears the player's mist and shows their dragons. Attacks reveal the affected cells through feathered, unevenly rounded cutouts while the surrounding fog keeps drifting. Adjacent revealed cells join cleanly. [Issue #14](https://github.com/dlalande/wyverwager/issues/14)
- The opponent grid appears only while a targeted spell is armed. The river corridor stays clearer. Fog moves over a few anchored, varied treetops. Nearby terrain props can move to a free cell during placement when a dragon would overlap them.
- **Zoom** off shows the whole battlefield. Turning it on during the player's opening turn focuses on the opponent's territory. After the opening turn, Zoom defaults to the player's territory and a targeted spell pans to the opponent. Deselecting the spell brings the camera back to the default for that turn. Meditate passes the turn with the camera on the player's side. Dragon Fury waits for the pan to reach the opponent before casting. [Issue #8](https://github.com/dlalande/wyverwager/issues/8)
- The opponent waits for the player's move to finish writing on the brass plate. With Zoom off, the opponent waits one more second after the handwriting finishes. With Zoom on, the camera holds on the opponent's grid until the attack message finishes, then pans back. The opponent waits for the pan to finish. A battle pan lasts 1.4 seconds. Both toggle settings save with the duel and default to off for a new duel.
- When the duel ends, Zoom switches off and the camera returns to the full battlefield. Turning Zoom back on focuses on the territory where the final attack landed. This inspection view saves with the finished duel.

## HUD and art direction

- The current visual direction is **Verdant Enchantment**. Make it look like a wizard peers into a spherical, clear crystal seated in a bronze cradle in a stone keep. The base fills the 4:3 gameplay safe area. The glass rises past the top of the stage and meets the raised bronze tips on both sides. The title sits over the mountains. Terrain near the rim refracts gently beneath a transparent lighting asset. The strongest catchlights are warm window light on the lower left and amber lantern light on the lower right. The upper arc is faint and the center stays clear.
- The corner HUDs render at 90% scale from their outer top corners so the frames, portraits, contents, and names clear the glass. The player's bronze portrait bezel and stat panel are a single ornament with a straight top, a tapered point above the banner spearhead, and a rounded sweep that follows the glass and stays close to the text. The opponent uses the same frame mirrored horizontally. The dragon emblem and **Dragons left** count occupy the matching top row. Both names are centered below their portraits. The player uses **Eldran Vale**, and the opponent gets a randomly chosen wizard name that persists with the duel. The active wizard gets a feathered glow centered on their portrait that can extend past the HUD safe area. The bronze title banner uses angular W runes, with blue light in the dragon eye and gems. The brass plate on the wooden pedestal presents short gameplay messages in warm, glowing handwritten script.
- The wide, shallow status plate fits inside the wood molding. Its aged bronze uses the portrait rims' brighter gold tones behind near-black blue script with shallow engraved edges. Status messages use lowercase spell names. New messages write from left to right, following each wrapped line. The duration is 30 milliseconds per character, with a 1.2-second minimum and a 3.87-second maximum. Reduced-motion mode displays the full message immediately.
- The spell scrolls sit against the glass on the cradle lip. Their emblems line up across the row, and the spell names and centered runes stay clear of the lower parchment roll. Mana cost sits near the upper right, clear of the emblem. Disabled scrolls dim both the parchment and emblem. Detailed effects and costs belong in the delayed tooltip. Clicking a spell dismisses its tooltip until the pointer leaves and returns. The selected scroll keeps a bright gold outline when aiming.
- The dragon emblem, mana bottle, and two dials share one vertical icon column in the player's panel. The dragon emblem breathes faint smoke from an ember-lit nostril. The potion has pink liquid, a soft blue glow, and pale blue vapor from its open neck. Its display fills from 0 to 80 mana, with 40 halfway, and stays full above 80. The count stays exact in electric blue and briefly glows and sparkles when the player's mana increases. Reduced motion keeps the brief glow. On hover or keyboard focus, a blue glow follows each interactive stone dial and its label. [Issue #2](https://github.com/dlalande/wyverwager/issues/2)
- The two stone dials sit under the player's mana, with their labels on the right. **Reveal** uses a crescent-and-stars disc that turns a quarter-turn. **Zoom** uses an angular carving that grows while staying upright. The bronze frame sweeps inward around these shorter rows. Leave clearance above the dragon emblem and below Zoom inside the bronze rim. The stone matches the keep. Blue light marks the enabled states.
- Use continuous, organic terrain sized so two square grids fit across mostly open ground. The projected grids tilt back equally and mirror their sideways lean. Aim for dragons that feel roughly 10–30 feet long against comparable vegetation, ruins, and paths.
