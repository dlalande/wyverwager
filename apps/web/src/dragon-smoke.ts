import { BOARD_SIZE } from "@wyverwager/game-core";
import type { DragonPose } from "./dragon-wounds.js";

export function createFallenDragonSmoke(pose: DragonPose, sites: readonly (readonly [number, number])[]) {
  const cellPercent = 100 / BOARD_SIZE;
  return sites.map(([column, row], index) => {
    const plume = document.createElement("span");
    plume.className = "fallen-dragon-smoke";
    plume.setAttribute("aria-hidden", "true");
    plume.style.left = (pose.x + (column - .5) * pose.width) * cellPercent + "%";
    plume.style.top = (pose.y + (row - .5) * pose.height) * cellPercent + "%";
    plume.style.setProperty("--smoke-site-delay", -index * .27 + "s");
    plume.append(...Array.from({ length: 4 }, () => document.createElement("i")));
    return plume;
  });
}
