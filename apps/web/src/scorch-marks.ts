import { BOARD_SIZE } from "@wyverwager/game-core";
import type { ScorchCast } from "./session.js";
import { visualNoise } from "./visual-noise.js";

type Random = () => number;
const CELL_PIXELS = 64;
const DECAL_PIXELS = 384;
const decals = { char: [0, 0], trench: [1, 0], crack: [0, 1], ice: [1, 1] } as const;
const atlas = new Image();
atlas.src = new URL("./assets/spell-ground-decals.webp", import.meta.url).href;

function stamp(context: CanvasRenderingContext2D, decal: keyof typeof decals,
  x: number, y: number, width: number, height: number) {
  const [column, row] = decals[decal];
  context.drawImage(atlas, column * DECAL_PIXELS, row * DECAL_PIXELS, DECAL_PIXELS, DECAL_PIXELS,
    x, y, width, height);
}

function charGround(context: CanvasRenderingContext2D, size: number, random: Random) {
  context.save();
  context.rotate(random() * Math.PI * 2);
  context.globalAlpha = .89;
  stamp(context, "char", -size / 2, -size / 2, size, size);
  context.restore();
}

function iceShards(context: CanvasRenderingContext2D, columns: number, random: Random) {
  for (let column = 0; column < columns; column++) {
    const count = 1 + Math.floor(random() * 3);
    for (let shard = 0; shard < count; shard++) {
      const x = column + (shard + .22 + random() * .56) / count;
      const y = .46 + random() * .32;
      const height = .46 + random() * .38;
      const width = .25 + random() * .15;
      context.save();
      context.translate(x, y);
      context.rotate((random() - .5) * .73);
      if (random() < .5) context.scale(-1, 1);
      stamp(context, "ice", -width / 2, -height * .90, width, height);
      context.restore();
    }
  }
}

export function createScorchLayer(board: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "scorch-layer";
  canvas.setAttribute("aria-hidden", "true");
  canvas.width = canvas.height = CELL_PIXELS * BOARD_SIZE;
  board.append(canvas);
  const context = canvas.getContext("2d");
  let painted = 0;
  let history: readonly ScorchCast[] = [];
  let artSeed = 0;

  function paint() {
    if (!context || !atlas.naturalWidth) return;
    context.setTransform(CELL_PIXELS, 0, 0, CELL_PIXELS, 0, 0);
    for (const { index, spell, cells, blasts, fallenCells } of history.slice(painted)) {
      let variation = artSeed + index * 101;
      const random = () => visualNoise(variation++);
      for (const cell of fallenCells) {
        context.save();
        context.translate(cell.column + .5, cell.row + .5);
        charGround(context, 1.13, random);
        context.restore();
      }
      for (const area of blasts ?? [cells]) {
        const top = Math.min(...area.map(cell => cell.row));
        const left = Math.min(...area.map(cell => cell.column));
        context.save();
        context.translate(left, top);
        switch (spell) {
          case "firebolt":
            context.translate(.5, .5);
            context.rotate(random() * Math.PI * 2);
            context.globalAlpha = .86;
            stamp(context, "crack", -.47, -.37, .94, .74);
            break;
          case "explode":
          case "dragonFury":
            context.translate(1, 1);
            charGround(context, 2.02, random);
            break;
          case "verticalBlast":
            if (random() < .5) {
              context.translate(1, 0);
              context.scale(-1, 1);
            }
            stamp(context, "trench", .22, 0, .56, area.length);
            break;
          case "horizontalBlast":
            iceShards(context, area.length, random);
            break;
        }
        context.restore();
      }
    }
    painted = history.length;
    context.resetTransform();
  }

  atlas.addEventListener("load", paint, { once: true });
  return (casts: readonly ScorchCast[], seed: number) => {
    if (history !== casts) {
      context?.clearRect(0, 0, canvas.width, canvas.height);
      painted = 0;
      history = casts;
    }
    artSeed = seed;
    paint();
  };
}
