export type ThornwingInjury = "tail" | "chest";

// The seated frontal frames share the same clear space above the lowered wing.
const northTailClip = "polygon(28% 0, 100% 0, 100% 100%, 0 100%, 0 45%, 13% 34%, 21% 28%, 25% 25%, 32% 26%, 34% 16%)";

// Sprite bounds and muzzle positions in cells relative to the footprint center.
export const thornwingDamage = {
  west: {
    chest: { bounds: [-1.951351, -2.654054, 3.113514, 2.794595], mouth: [0.124874, -1.719431] },
    fallen: { bounds: [-0.98, -0.374355, 1.96, 0.74871], mouth: [0, 0] },
    tail: { bounds: [-1.567568, -2.518919, 2.481081, 2.52973], mouth: [-0.043574, -1.789714] },
    motion: {
      "chest-folded": { bounds: [-1.351351, -2.610811, 2.281081, 2.751351] },
      "chest-half-fold": { bounds: [-1.735135, -2.475676, 2.583784, 2.605405] },
      "chest-stroke": { bounds: [-1.627027, -1.897297, 2.718919, 1.978378] },
      "tail-half-fold": { bounds: [-1.551351, -2.47027, 2.47027, 2.481081] },
      "tail-lift": { bounds: [-1.567568, -2.524324, 2.497297, 2.535135] },
      "tail-stroke": { bounds: [-1.556757, -2.47027, 2.475676, 2.481081] },
    },
  },
  north: {
    chest: { bounds: [-2.172973, -2.827027, 3.313514, 3.010811], mouth: [-0.233738, -1.828594] },
    fallen: { bounds: [-0.633, -0.645909, 0.98, 1.291818], mouth: [0, 0] },
    tail: { bounds: [-1.583784, -2.210811, 2.410811, 2.367568], mouth: [-0.26919, -1.576041], clipPath: northTailClip },
    motion: {
      "chest-folded": { bounds: [-1.291892, -2.816216, 1.605405, 2.989189] },
      "chest-half-fold": { bounds: [-1.854054, -2.8, 2.702703, 2.978378] },
      "chest-stroke": { bounds: [-2.432432, -2.778378, 3.859459, 2.951351] },
      "tail-half-fold": { bounds: [-1.583784, -2.210811, 2.405405, 2.362162], clipPath: northTailClip },
      "tail-lift": { bounds: [-1.583784, -2.227027, 2.405405, 2.378378], clipPath: northTailClip },
      "tail-stroke": { bounds: [-1.583784, -2.210811, 2.454054, 2.362162], clipPath: northTailClip },
    },
  },
} as const;
