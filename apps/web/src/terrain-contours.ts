import { BOARD_SIZE } from "@wyverwager/game-core";
import type { Player } from "@wyverwager/game-core";

// Cross-sections of the painted terrain, sampled left to right in tile heights.
// Negative offsets lift the grid over ridges; positive offsets cross the low ground.
const contours = {
  challenger: {
    overview: [-0.32, -0.64, -0.38, 0.16, 0.34, 0.47, 0.28, 0.11],
    closeup: [-0.45, -0.7, -0.48, 0.03, 0.48, 0.55, 0.27, 0.15],
  },
  rival: {
    overview: [0.1, 0.37, 0.46, 0.32, -0.02, -0.35, -0.51, -0.3],
    closeup: [0.14, 0.37, 0.49, 0.39, -0.09, -0.4, -0.55, -0.29],
  },
} as const;

function elevation(profile: readonly number[], edge: number) {
  const position = edge / BOARD_SIZE * (profile.length - 1);
  const left = Math.floor(position);
  return profile[left] + (profile[Math.ceil(position)] - profile[left]) * (position - left);
}

export function terrainStyles(side: Player, column: number) {
  return Object.entries(contours[side]).map(([view, profile]) => {
    const left = elevation(profile, column);
    const right = elevation(profile, column + 1);
    // Adjacent cells share the same edge height. Their horizontal positions stay fixed.
    return { view, offset: (left + right) * 50 + "%", slope: Math.atan(right - left) + "rad" };
  });
}
