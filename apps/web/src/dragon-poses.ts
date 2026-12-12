import { DRAGON_ROSTER } from "@wyverwager/game-core";
import type { Direction, DragonId, Placement } from "@wyverwager/game-core";
import { elderwyrmSprites } from "./elderwyrm-legacy-sprites.js";
import { thornwingDamage } from "./thornwing-damage.js";
import type { ThornwingInjury } from "./thornwing-damage.js";

type StandingDragon = {
  source: string;
  mouth: readonly [number, number];
  bounds?: readonly [number, number, number, number];
  columnOffset?: number;
  clipPath?: string;
  animated?: boolean;
  smoke?: readonly (readonly [number, number])[];
};

// Cropped sprite bounds in board cells relative to the footprint center.
export const thornwingSprites = {
  west: { bounds: [-2.12973,-2.778378,3.486486,2.859459], mouth: [0.639458,0.298981], animated: true },
  // Center the four paw contacts across the shared edge of the two cells.
  north: { bounds: [-2.210811,-2.67027,3.356757,2.848649], mouth: [0.594138,0.303097], columnOffset: .143, animated: true },
} as const;

export function thornwingBattlePose({ dragon, direction }: Placement, state: ThornwingInjury | "fallen"): StandingDragon | undefined {
  if (dragon !== "thorn" || (direction !== "west" && direction !== "north")) return undefined;
  const art = thornwingDamage[direction][state];
  const [left, top, width, height] = art.bounds;
  const [column, row] = art.mouth;
  return {
    source: new URL(`./assets/thornwing-${direction}-${state}.png`, import.meta.url).href,
    bounds: art.bounds,
    mouth: [(column - left) / width, (row - top) / height],
    columnOffset: direction === "north" ? thornwingSprites.north.columnOffset : undefined,
    clipPath: "clipPath" in art ? art.clipPath : undefined,
    animated: state !== "fallen",
    smoke: "smoke" in art ? art.smoke : undefined,
  };
}

// Muzzle positions, normalized to the trimmed sprite, for spell origins.
const mouths: Record<DragonId, Record<Direction, readonly [number, number]>> = {
  thorn: { east: [.007, .193], south: [.232, .065], west: [.978, .196], north: [.199, .196] },
  elderwyrm: { east: [.023, .231], south: [.337, .083], west: [.980, .254], north: [.293, .386] },
  embercrest: { east: [.007, .204], south: [.490, .085], west: [.957, .156], north: [.472, .547] },
  duskfang: { east: [.023, .387], south: [.534, .075], west: [.960, .331], north: [.551, .457] },
  frostscale: { east: [.014, .235], south: [.331, .134], west: [.978, .152], north: [.425, .512] },
};

export function standingDragon({ dragon, direction, shape }: Placement, playerArt: boolean): StandingDragon | undefined {
  if (DRAGON_ROSTER.find(({ id }) => id === dragon)?.shape !== shape) return undefined;
  if (playerArt && dragon === "thorn" && (direction === "west" || direction === "north")) {
    return {
      source: new URL(`./assets/thornwing-coppercrest-${direction}.png`, import.meta.url).href,
      ...thornwingSprites[direction],
    };
  }
  if (playerArt && dragon === "elderwyrm") {
    return {
      source: new URL(`./assets/elderwyrm-legacy-rig-${direction}.png`, import.meta.url).href,
      ...elderwyrmSprites[direction],
    };
  }
  return {
    source: new URL(`./assets/standing-${dragon}-${direction}.png`, import.meta.url).href,
    mouth: mouths[dragon][direction],
  };
}
