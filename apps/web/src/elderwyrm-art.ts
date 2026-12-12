import type { Cell, Placement } from "@wyverwager/game-core";

export const ELDERWYRM_HEAD = 1;
export const ELDERWYRM_COIL = 2;
export const ELDERWYRM_TAIL = 4;
const FALLEN = ELDERWYRM_HEAD | ELDERWYRM_COIL | ELDERWYRM_TAIL;

export const elderwyrmRightBounds = [-1.3621621621621622, -2.1297297297297297, 2.4054054054054053, 2.8702702702702703] as const;
export const elderwyrmPortrait = new URL("./assets/elderwyrm-right-motion.png", import.meta.url).href;

export function elderwyrmWoundMask(cells: readonly Cell[], hits: readonly Cell[]) {
  return cells.reduce((mask, { row, column }, index) =>
    hits.some(hit => hit.row === row && hit.column === column) ? mask | (1 << index) : mask, 0);
}

export function elderwyrmPose({ dragon, direction, shape }: Placement, wounds = 0) {
  if (dragon !== "elderwyrm" || direction !== "west" || shape !== "bent") return;
  if (wounds === FALLEN) {
    return {
      source: new URL("./assets/elderwyrm-right-fallen.png", import.meta.url).href,
      bounds: [-1.1135135135135135, -0.9837837837837838, 1.972972972972973, 1.7243243243243243],
      mouth: [0, 0],
      smoke: [[.25317, .06479], [.21891, .57327], [.67146, .7061], [.76928, .42366]],
    } as const;
  }
  return {
    source: wounds
      ? new URL(`./assets/elderwyrm-right-wounded-${wounds}.png`, import.meta.url).href
      : new URL("./assets/elderwyrm-right.png", import.meta.url).href,
    bounds: elderwyrmRightBounds,
    mouth: wounds & ELDERWYRM_HEAD ? [.889613, .610092] as const : [.799681, .234619] as const,
  };
}
