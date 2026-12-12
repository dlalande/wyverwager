import { northTailOutline, thornwingDamage } from "./thornwing-damage.js";
import { thornwingSprites } from "./dragon-poses.js";
import { woundedHeads } from "./thornwing-wounded-heads.js";

type Bounds = readonly [number, number, number, number];
type Pair = readonly [number, number];
type HeadRegion = { bounds: Bounds; size: Pair; points: readonly Pair[]; outer?: string };
type HeadPose = { bounds: Bounds; nostril: Pair };
const standingOutline = "0 0, 100% 0, 100% 100%, 0 100%, 0 0";
// End the head replacement above the shoulder and follow the neck's left edge.
const verticalHead: HeadRegion = {
  bounds: thornwingSprites.north.bounds, size: [420, 356],
  points: [
    [145, -8], [221, -8], [223, 57], [245, 81], [254, 107], [239, 123],
    [220, 129], [224, 146], [195, 147], [189, 137], [183, 127], [177, 116],
    [172, 102], [168, 88], [159, 65], [151, 42],
  ],
};
const woundedRegions = {
  west: {
    tail: {
      bounds: thornwingDamage.west.tail.bounds, size: [412, 420],
      points: [[144, -6], [222, -6], [228, 58], [265, 90], [278, 129], [254, 143],
        [249, 175], [255, 201], [216, 202], [199, 171], [187, 147], [174, 119], [159, 75]],
    },
    chest: {
      bounds: thornwingDamage.west.chest.bounds, size: [420, 378],
      points: [[229, 179], [246, 157], [283, 154], [321, 185], [348, 238], [350, 313],
        [325, 322], [294, 292], [271, 253], [265, 226], [246, 216], [230, 219]],
    },
  },
  north: {
    tail: {
      bounds: thornwingDamage.north.tail.bounds, size: [420, 412], outer: northTailOutline,
      points: [[124, 0], [202, 0], [207, 55], [236, 89], [247, 122], [223, 133],
        [221, 165], [227, 181], [191, 181], [182, 153], [170, 135], [151, 103], [144, 61]],
    },
    chest: {
      bounds: thornwingDamage.north.chest.bounds, size: [420, 381],
      points: [[180, 153], [194, 125], [219, 119], [248, 134], [282, 158], [303, 202],
        [310, 260], [286, 275], [260, 242], [239, 211], [222, 179], [206, 184], [191, 203]],
    },
  },
} satisfies Record<string, Record<string, HeadRegion>>;

function headClip(region: HeadRegion, [x, y, width, height]: Bounds, cutout = false) {
  const [headX, headY, restWidth, restHeight] = region.bounds;
  const [artWidth, artHeight] = region.size;
  const points = region.points.map(([column, row]) => {
    const horizontal = (headX + column / artWidth * restWidth - x) / width;
    const vertical = (headY + row / artHeight * restHeight - y) / height;
    return `${horizontal * 100}% ${vertical * 100}%`;
  });
  const body = cutout ? `evenodd, ${region.outer ?? standingOutline}, ` : "";
  return `polygon(${body}${points.join(", ")}${cutout ? ", " + points[0] : ""})`;
}

const cutout = (region: HeadRegion) => headClip(region, region.bounds, true);

export const thornwingHeadCutouts = {
  west: { healthy: undefined, tail: cutout(woundedRegions.west.tail), chest: cutout(woundedRegions.west.chest) },
  north: { healthy: cutout(verticalHead), tail: cutout(woundedRegions.north.tail), chest: cutout(woundedRegions.north.chest) },
};

function isolatedHead(region: HeadRegion, { bounds, nostril }: HeadPose) {
  return { bounds, nostril, headOnly: true, clipPath: headClip(region, bounds) };
}

function woundedFrames(direction: "west" | "north") {
  const region = woundedRegions[direction];
  const poses = woundedHeads[direction];
  return {
    "tail-lift": isolatedHead(region.tail, poses.tail.lift),
    "tail-look-near": isolatedHead(region.tail, poses.tail.near),
    "tail-look-far": isolatedHead(region.tail, poses.tail.far),
    "chest-lift": isolatedHead(region.chest, poses.chest.lift),
    "chest-look-near": isolatedHead(region.chest, poses.chest.near),
    "chest-look-far": isolatedHead(region.chest, poses.chest.far),
  };
}

function verticalHeadFrame(bounds: Bounds, nostril: Pair) {
  return isolatedHead(verticalHead, { bounds, nostril });
}

// Sprite bounds and muzzle coordinates are in cells relative to the footprint center.
export const thornwingFrames = {
  west: {
    ...thornwingDamage.west.motion,
    ...woundedFrames("west"),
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
    ...woundedFrames("north"),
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
