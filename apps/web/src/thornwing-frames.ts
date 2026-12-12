import { thornwingDamage } from "./thornwing-damage.js";
import { thornwingSprites } from "./dragon-poses.js";

type Bounds = readonly [number, number, number, number];
const [headX, headY, restWidth, restHeight] = thornwingSprites.north.bounds;
// Outline the head and upper neck on the standing sprite, keeping the wing roots outside.
const verticalHead = [
  [145, -8], [221, -8], [223, 57], [245, 81], [254, 107], [239, 123],
  [220, 129], [225, 152], [231, 174], [195, 176], [185, 153], [174, 137],
  [167, 111], [168, 88], [159, 65], [151, 42],
];

function verticalHeadClip([x, y, width, height]: Bounds, cutout = false) {
  const points = verticalHead.map(([column, row]) => {
    const horizontal = (headX + column / 420 * restWidth - x) / width;
    const vertical = (headY + row / 356 * restHeight - y) / height;
    return `${horizontal * 100}% ${vertical * 100}%`;
  });
  const body = cutout ? "evenodd, 0 0, 100% 0, 100% 100%, 0 100%, 0 0, " : "";
  return `polygon(${body}${points.join(", ")}${cutout ? ", " + points[0] : ""})`;
}

export const verticalHeadCutout = verticalHeadClip(thornwingSprites.north.bounds, true);

function verticalHeadFrame(bounds: Bounds, nostril: readonly [number, number]) {
  return { bounds, nostril, headOnly: true, clipPath: verticalHeadClip(bounds) };
}

// Sprite bounds and muzzle coordinates are in cells relative to the footprint center.
export const thornwingFrames = {
  west: {
    ...thornwingDamage.west.motion,
    "folded": { bounds: [-1.594595, -2.567568, 2.140541, 2.637838] },
    "half-fold": { bounds: [-1.767568, -2.562162, 2.756757, 2.637838] },
    lift: { bounds: [-2.124324, -2.816216, 3.4, 2.875676], nostril: [-0.079993, -2.260471] },
    "look-far": { bounds: [-2.118919, -2.805405, 3.4, 2.87027], nostril: [-0.03603, -2.151044] },
    "look-near": { bounds: [-2.118919, -2.816216, 3.4, 2.875676], nostril: [-0.199613, -2.233091] },
    stroke: { bounds: [-2.086486, -2.572973, 3.486486, 2.648649] },
    "cast-up": { bounds: [-1.654054,-2.767568,2.654054,2.686486] },
    cast: { bounds: [-1.827027,-2.810811,2.945946,2.816216], mouth: [0.069601,-2.266642] },
  },
  north: {
    ...thornwingDamage.north.motion,
    "half-fold": { bounds: [-1.594595,-2.572973,2.162162,2.751351] },
    folded: { bounds: [-1.345946,-3.091892,1.697297,3.324324] },
    stroke: { bounds: [-2.12973,-3.027027,3.254054,3.308108] },
    lift: verticalHeadFrame([-2.043243, -2.540541, 3.113514, 2.713514], [-0.373271, -1.996719]),
    "look-far": verticalHeadFrame([-2.048649, -2.567568, 3.118919, 2.740541], [-0.324755, -1.933583]),
    "look-near": verticalHeadFrame([-2.037838, -2.540541, 3.102703, 2.713514], [-0.388953, -1.82015]),
    "cast-up": { bounds: [-2.32973,-3.486486,3.513514,3.513514] },
    cast: { bounds: [-2.264865,-3.372973,3.389189,3.524324], mouth: [-0.526647,-2.755377] },
  },
} as const;
