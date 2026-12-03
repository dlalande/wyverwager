import { BOARD_SIZE } from "@wyverwager/game-core";
import type { Cell } from "@wyverwager/game-core";
import { visualNoise } from "./visual-noise.js";

const CELL_PIXELS = 32;
const MARGIN = CELL_PIXELS;
const FIELD_PIXELS = BOARD_SIZE * CELL_PIXELS;
const SIZE = FIELD_PIXELS + 2 * MARGIN;

function featheredMask(width: number, height: number, feather: number) {
  const mask = document.createElement("canvas");
  mask.width = width + 2 * feather;
  mask.height = height + 2 * feather;
  const context = mask.getContext("2d");
  if (!context) return mask;
  const pixels = context.createImageData(mask.width, mask.height);

  for (let y = 0; y < mask.height; y++) {
    const dy = Math.max(0, feather - y, y - feather - height + 1);
    for (let x = 0; x < mask.width; x++) {
      const dx = Math.max(0, feather - x, x - feather - width + 1);
      const t = Math.min(1, Math.hypot(dx, dy) / feather);
      pixels.data[(y * mask.width + x) * 4 + 3] = Math.round(255 * (1 - t * t * (3 - 2 * t)));
    }
  }
  context.putImageData(pixels, 0, 0);
  return mask;
}

function wisp(context: CanvasRenderingContext2D, x: number, y: number, width: number, height: number, tilt: number, color: string) {
  context.save();
  context.translate(x * SIZE, y * SIZE);
  context.rotate(tilt);
  context.scale(width * SIZE, height * SIZE);
  const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
  gradient.addColorStop(0, color);
  gradient.addColorStop(1, "transparent");
  context.fillStyle = gradient;
  context.fillRect(-1, -1, 2, 2);
  context.restore();
}

function paintDensity(context: CanvasRenderingContext2D, seed: number) {
  const densities = Array.from({ length: BOARD_SIZE ** 2 }, (_, cell) => 42 + 112 * visualNoise(seed + cell));
  const axis = Array.from({ length: SIZE }, (_, pixel) => {
    const cell = Math.max(0, Math.min(BOARD_SIZE - 1, (pixel - MARGIN) / CELL_PIXELS - .5));
    const near = Math.floor(cell);
    const t = cell - near;
    return { near, far: Math.min(near + 1, BOARD_SIZE - 1), blend: t * t * (3 - 2 * t) };
  });
  const pixels = context.createImageData(SIZE, SIZE);

  // Each cell has its own density. Interpolation lets neighboring patches mingle.
  for (let y = 0; y < SIZE; y++) {
    const row = axis[y];
    for (let x = 0; x < SIZE; x++) {
      const column = axis[x];
      const north = densities[row.near * BOARD_SIZE + column.near] * (1 - column.blend) +
        densities[row.near * BOARD_SIZE + column.far] * column.blend;
      const south = densities[row.far * BOARD_SIZE + column.near] * (1 - column.blend) +
        densities[row.far * BOARD_SIZE + column.far] * column.blend;
      const offset = (y * SIZE + x) * 4;
      pixels.data[offset] = 23;
      pixels.data[offset + 1] = 37;
      pixels.data[offset + 2] = 48;
      pixels.data[offset + 3] = north * (1 - row.blend) + south * row.blend;
    }
  }
  context.putImageData(pixels, 0, 0);
}

function paintVeil(context: CanvasRenderingContext2D, edge: HTMLCanvasElement, seed: number) {
  paintDensity(context, seed);
  wisp(context, .29, .24, .47, .15, .36, "#a8baba53");
  wisp(context, .72, .37, .40, .13, -.30, "#12233256");
  wisp(context, .50, .54, .58, .115, .18, "#bac8c14c");
  wisp(context, .32, .68, .30, .17, -.30, "#1d323a58");
  wisp(context, .60, .81, .48, .13, .28, "#a5b4b752");

  // A broad, low-contrast glow keeps the grid legible inside the veil.
  for (let line = 1; line < BOARD_SIZE; line++) {
    const at = MARGIN + line * CELL_PIXELS;
    const across = context.createLinearGradient(at - 3, 0, at + 3, 0);
    const down = context.createLinearGradient(0, at - 3, 0, at + 3);
    for (const gradient of [across, down]) {
      gradient.addColorStop(0, "transparent");
      gradient.addColorStop(.5, "#e8e7c622");
      gradient.addColorStop(1, "transparent");
    }
    context.fillStyle = across;
    context.fillRect(at - 3, 0, 6, SIZE);
    context.fillStyle = down;
    context.fillRect(0, at - 3, SIZE, 6);
  }

  context.globalCompositeOperation = "destination-in";
  context.drawImage(edge, (SIZE - edge.width) / 2, (SIZE - edge.height) / 2);
  context.globalCompositeOperation = "source-over";
}

export function createTerritoryMist() {
  const canvas = document.createElement("canvas");
  canvas.className = "territory-mist";
  canvas.setAttribute("aria-hidden", "true");
  const veil = document.createElement("canvas");
  canvas.width = canvas.height = veil.width = veil.height = SIZE;
  const context = canvas.getContext("2d");
  const veilContext = veil.getContext("2d");
  const edge = featheredMask(FIELD_PIXELS - 16, FIELD_PIXELS - 16, 27);
  const cutoutFade = 7;
  const cutout = featheredMask(CELL_PIXELS, CELL_PIXELS, cutoutFade);
  let veilSeed: number | undefined;

  return {
    canvas,
    reveal(cells: Cell[], seed: number) {
      if (!context || !veilContext) return;
      if (seed !== veilSeed) {
        paintVeil(veilContext, edge, seed);
        veilSeed = seed;
      }
      context.clearRect(0, 0, SIZE, SIZE);
      context.drawImage(veil, 0, 0);
      context.globalCompositeOperation = "destination-out";
      for (const { row, column } of cells) {
        context.drawImage(cutout, MARGIN + column * CELL_PIXELS - cutoutFade,
          MARGIN + row * CELL_PIXELS - cutoutFade);
      }
      context.globalCompositeOperation = "source-over";
    },
  };
}
