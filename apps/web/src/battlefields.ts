type Field = {
  left: number;
  top: number;
  width: number;
  height: number;
  farEdgeShift: number;
};

type Canopy = { x: number; y: number; radiusX: number; radiusY: number };

export type BattlefieldLocation = {
  artwork: URL;
  width: number;
  height: number;
  fields: Record<"own" | "rival", Field>;
  mist: { artwork: URL; left: number; top: number; width: number; height: number; canopies: Canopy[] };
};

// Coordinates are in the unzoomed landscape's native pixels.
export const verdantValley: BattlefieldLocation = {
  artwork: new URL("./assets/verdant-valley.webp", import.meta.url),
  width: 1536,
  height: 1024,
  fields: {
    own: { left: 170, top: 435, width: 425, height: 292, farEdgeShift: 22 },
    rival: { left: 892, top: 435, width: 425, height: 292, farEdgeShift: 0 },
  },
  mist: {
    artwork: new URL("./assets/valley-mist.webp", import.meta.url),
    left: 704,
    top: 240,
    width: 832,
    height: 784,
    canopies: [
      { x: 1305, y: 302, radiusX: 49, radiusY: 48 },
      { x: 1420, y: 365, radiusX: 86, radiusY: 64 },
      { x: 1422, y: 524, radiusX: 49, radiusY: 58 },
      { x: 1438, y: 626, radiusX: 87, radiusY: 64 },
    ],
  },
};
