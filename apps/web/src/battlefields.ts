import type { Cell } from "@wyverwager/game-core";

type Field = {
  left: number;
  top: number;
  width: number;
  height: number;
  farEdgeLean: number;
};

type MistRegion = { x: number; y: number; radiusX: number; radiusY: number };

type TreeArt = { width: number; frame: "left top" | "right top" | "left bottom" | "right bottom" };
type Treetop = TreeArt & { x: number; y: number };

export type BattlefieldLocation = {
  artwork: URL;
  width: number;
  height: number;
  fields: Record<"own" | "rival", Field>;
  fieldTrees?: Record<"own" | "rival", (TreeArt & { cell: Cell })[]>;
  mist: {
    artwork: URL;
    left: number;
    top: number;
    opponentLeft?: number;
    opponentTop?: number;
    width: number;
    height: number;
    canopies: MistRegion[];
    densePatch?: MistRegion;
    riverPath?: [x: number, y: number][];
    treetops?: { atlas: URL; crowns: Treetop[] };
  };
};

// Coordinates use the location's logical reference frame, independent of image resolution.
export const verdantValley: BattlefieldLocation = {
  artwork: new URL("./assets/verdant-valley.webp", import.meta.url),
  width: 1536,
  height: 1024,
  fields: {
    own: { left: 150, top: 479, width: 425, height: 248, farEdgeLean: 89 },
    rival: { left: 892, top: 479, width: 425, height: 248, farEdgeLean: -89 },
  },
  fieldTrees: {
    own: [
      { cell: { row: 3, column: 2 }, width: 52, frame: "right bottom" },
      { cell: { row: 9, column: 11 }, width: 47, frame: "left top" },
    ],
    rival: [
      { cell: { row: 2, column: 8 }, width: 57, frame: "right top" },
      { cell: { row: 8, column: 3 }, width: 51, frame: "left top" },
    ],
  },
  mist: {
    artwork: new URL("./assets/valley-mist.webp", import.meta.url),
    left: 704,
    top: 240,
    opponentLeft: 655,
    opponentTop: 193,
    width: 832,
    height: 784,
    densePatch: { x: 903, y: 524, radiusX: 120, radiusY: 113 },
    riverPath: [
      [838, 350], [832, 390], [764, 420], [744, 450], [780, 505],
      [744, 533], [650, 581], [620, 612], [648, 636], [730, 676],
      [772, 728], [740, 776], [674, 827], [632, 898], [718, 955], [870, 1040],
    ],
    canopies: [
      { x: 1305, y: 302, radiusX: 49, radiusY: 48 },
      { x: 1420, y: 365, radiusX: 86, radiusY: 64 },
      { x: 1422, y: 524, radiusX: 49, radiusY: 58 },
      { x: 1438, y: 626, radiusX: 87, radiusY: 64 },
    ],
    treetops: {
      atlas: new URL("./assets/valley-treetops.webp", import.meta.url),
      crowns: [
        { x: 1118, y: 416, width: 126, frame: "left top" }, // Oak
        { x: 1376, y: 449, width: 110, frame: "right top" }, // Birch
        { x: 1385, y: 524, width: 108, frame: "left bottom" }, // Fir
        { x: 1388, y: 657, width: 127, frame: "right bottom" }, // Alder
      ],
    },
  },
};
