export type ThornwingInjury = "tail" | "chest";

// The seated frontal frames share the same clear space above the lowered wing.
const northTailClip = "polygon(28% 0, 100% 0, 100% 100%, 0 100%, 0 45%, 13% 34%, 21% 28%, 25% 25%, 32% 26%, 34% 16%)";

// Sprite bounds and muzzle positions in cells relative to the footprint center.
export const thornwingDamage = {
  west: {
    chest: { bounds: [-1.951351, -2.659459, 3.124324, 2.810811], mouth: [0.518773, -0.452734] },
    fallen: { bounds: [-0.98, -0.374915, 1.96, 0.749831], mouth: [0, 0] },
    tail: { bounds: [-1.567568, -2.518919, 2.481081, 2.52973], mouth: [-0.043574, -1.789714] },
    motion: {
      "chest-folded": { bounds: [-1.367568, -1.562162, 2.075676, 1.713514] },
      "chest-half-fold": { bounds: [-1.637838, -1.951351, 2.518919, 2.102703] },
      "chest-stroke": { bounds: [-1.967568, -1.567568, 3.351351, 1.718919] },
      "tail-half-fold": { bounds: [-1.551351, -2.47027, 2.47027, 2.481081] },
      "tail-lift": { bounds: [-1.567568, -2.524324, 2.497297, 2.535135] },
      "tail-stroke": { bounds: [-1.556757, -2.47027, 2.475676, 2.481081] },
    },
  },
  north: {
    chest: { bounds: [-2.167568, -2.827027, 3.308108, 3.005405], mouth: [0.071664, -0.850553] },
    fallen: { bounds: [-0.633, -0.646579, 0.98, 1.293158], mouth: [0, 0] },
    tail: { bounds: [-1.583784, -2.210811, 2.410811, 2.367568], mouth: [-0.26919, -1.576041], clipPath: northTailClip },
    motion: {
      "chest-folded": { bounds: [-1.167568, -2.016216, 1.551351, 2.178378] },
      "chest-half-fold": { bounds: [-1.675676, -2.108108, 2.52973, 2.275676] },
      "chest-stroke": { bounds: [-2.221622, -1.956757, 3.643243, 2.124324] },
      "tail-half-fold": { bounds: [-1.583784, -2.210811, 2.405405, 2.362162], clipPath: northTailClip },
      "tail-lift": { bounds: [-1.583784, -2.227027, 2.405405, 2.378378], clipPath: northTailClip },
      "tail-stroke": { bounds: [-1.583784, -2.210811, 2.454054, 2.362162], clipPath: northTailClip },
    },
  },
} as const;
