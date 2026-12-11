import { DRAGON_ROSTER } from "@wyverwager/game-core";
import type { Direction, DragonId, Placement } from "@wyverwager/game-core";
import { embercrestSprites } from "./embercrest-sprites.js";

type StandingDragon = {
  source: string;
  mouth: readonly [number, number];
  bounds?: readonly [number, number, number, number];
};

// Muzzle positions, normalized to the trimmed sprite, for spell origins.
const mouths: Record<DragonId, Record<Direction, readonly [number, number]>> = {
  thorn: { east: [.007, .193], south: [.232, .065], west: [.978, .196], north: [.199, .196] },
  ember: { east: [.023, .231], south: [.337, .083], west: [.980, .254], north: [.293, .386] },
  frost: { east: [.007, .204], south: [.490, .085], west: [.957, .156], north: [.472, .547] },
  elder: { east: [.023, .387], south: [.534, .075], west: [.960, .331], north: [.551, .457] },
  dusk: { east: [.014, .235], south: [.331, .134], west: [.978, .152], north: [.425, .512] },
};

export function standingDragon({ dragon, direction, shape }: Placement, playerArt: boolean): StandingDragon | undefined {
  if (DRAGON_ROSTER.find(({ id }) => id === dragon)?.shape !== shape) return undefined;
  if (playerArt && dragon === "ember") {
    return {
      source: new URL(`./assets/embercrest-rig-${direction}.png`, import.meta.url).href,
      ...embercrestSprites[direction],
    };
  }
  return {
    source: new URL(`./assets/standing-${dragon}-${direction}.png`, import.meta.url).href,
    mouth: mouths[dragon][direction],
  };
}
