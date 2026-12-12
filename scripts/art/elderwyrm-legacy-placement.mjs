import { readFileSync } from "node:fs";
import { elderwyrm } from "./elderwyrm-legacy-rig.mjs";
import { BOARD_SIZE, footprint } from "../../packages/game-core/src/index.ts";
import assert from "node:assert/strict";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");

const constants = read("../../apps/web/src/battlefield-camera.ts");
const battlefield = read("../../apps/web/src/battlefields.ts");
const ownField = battlefield.match(/own: \{ left: [\d.]+, top: [\d.]+, width: ([\d.]+), height: ([\d.]+), farEdgeLean: ([\d.]+) \}/);
assert.ok(ownField, "Expected Verdant Valley's player field");
const [width, height, lean] = ownField.slice(1).map(Number);
const edge = name => Number(constants.match(new RegExp("const " + name + " = ([\\d.]+);"))?.[1]);
assert.ok(edge("FAR_EDGE_WIDTH") && edge("NEAR_EDGE_WIDTH"), "Expected gameplay projection widths");
export const projection = { width, height, lean, far: edge("FAR_EDGE_WIDTH"), near: edge("NEAR_EDGE_WIDTH"), size: BOARD_SIZE };

const boardCell = ([x, , z]) => ({ row: Math.floor(z + 7), column: Math.floor(x + 7) });
export const registeredPoses = ["west", "north", "east", "south"].map((direction, i) => {
  const rig = elderwyrm(i);
  const origin = boardCell(rig.chest);
  const cells = footprint({ dragon: "elderwyrm", shape: "bent", direction, origin });
  assert.deepEqual(rig.cells.map(boardCell), cells);
  assert.deepEqual(boardCell(rig.bend), cells[1]);
  const [rearLeft, frontLeft, rearRight, frontRight] = rig.legs;
  for (const [left, right, cell] of [[rearLeft, rearRight, cells[2]], [frontLeft, frontRight, cells[0]]]) {
    assert.ok(Math.abs(left.hip[0] + right.hip[0] - left.girdle[0] * 2) < 1e-9);
    assert.ok(Math.abs(left.hip[2] + right.hip[2] - left.girdle[2] * 2) < 1e-9);
    for (const leg of [left, right]) {
      for (const contact of [leg.paw, ...leg.toes]) assert.deepEqual(boardCell(contact), cell);
    }
  }
  assert.deepEqual(rig.headFacing, [1, 0, 0]);
  return { direction, rig };
});
