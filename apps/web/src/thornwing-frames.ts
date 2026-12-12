import { thornwingDamage } from "./thornwing-damage.js";

// Sprite bounds and muzzle coordinates are in cells relative to the footprint center.
export const thornwingFrames = {
  west: {
    ...thornwingDamage.west.motion,
    "half-fold": { bounds: [-1.621622,-2.572973,2.632432,2.664865] },
    // The folded and lift tiles both include a sliver beyond their transparent right gutter.
    folded: { bounds: [-1.702703,-2.767568,2.881081,2.837838], clipPath: "inset(0 15% 0 0)" },
    stroke: { bounds: [-1.902703,-2.87027,3.221622,3] },
    lift: { bounds: [-1.940541,-2.848649,3.167568,2.945946], clipPath: "inset(0 16% 0 0)" },
    "cast-up": { bounds: [-1.654054,-2.767568,2.654054,2.686486] },
    cast: { bounds: [-1.827027,-2.810811,2.945946,2.816216], mouth: [0.054719,-2.308419] },
  },
  north: {
    ...thornwingDamage.north.motion,
    "half-fold": { bounds: [-1.594595,-2.572973,2.162162,2.751351] },
    folded: { bounds: [-1.345946,-3.091892,1.697297,3.324324] },
    stroke: { bounds: [-2.12973,-3.027027,3.254054,3.308108] },
    lift: { bounds: [-2.167568,-3.172973,3.318919,3.367568] },
    "cast-up": { bounds: [-2.32973,-3.486486,3.513514,3.513514] },
    cast: { bounds: [-2.264865,-3.372973,3.389189,3.524324], mouth: [-0.542845,-2.786977] },
  },
} as const;
