import { BOARD_SIZE } from "@wyverwager/game-core";
import type { ScorchCast } from "./session.js";
import { visualNoise } from "./visual-noise.js";

type Random = () => number;
const CELL_PIXELS = 64;
const DECAL_PIXELS = 384;
const decals = { char: [0, 0], trench: [1, 0], crack: [0, 1], ice: [1, 1] } as const;
const atlas = new Image();
atlas.src = new URL("./assets/spell-ground-decals.webp", import.meta.url).href;

const adjustedDecals: Partial<Record<"char" | "crack", HTMLCanvasElement>> = {};

function adjustDecal(decal: "char" | "crack") {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = DECAL_PIXELS;
  const context = canvas.getContext("2d");
  if (!context) return canvas;
  const [column, row] = decals[decal];
  context.drawImage(atlas, column * DECAL_PIXELS, row * DECAL_PIXELS, DECAL_PIXELS, DECAL_PIXELS,
    0, 0, DECAL_PIXELS, DECAL_PIXELS);
  const image = context.getImageData(0, 0, DECAL_PIXELS, DECAL_PIXELS);
  const pixels = image.data;
  const center = (DECAL_PIXELS - 1) / 2;
  for (let i = 0; i < pixels.length; i += 4) {
    let shade: number;
    if (decal === "char") {
      const x = (i / 4) % DECAL_PIXELS;
      const y = Math.floor(i / 4 / DECAL_PIXELS);
      const radius = Math.hypot(x - center, y - center) / center;
      const edge = Math.min(1, Math.max(0, (radius - .34) / .64));
      const fade = edge * edge * (3 - 2 * edge);
      shade = .50 + fade * .50;
      pixels[i + 3] *= 1 - fade;
    } else {
      // Darken the shadow inside the gouge while keeping the surrounding dirt readable.
      const light = .2126 * pixels[i] + .7152 * pixels[i + 1] + .0722 * pixels[i + 2];
      shade = 1 - .78 * Math.max(0, 1 - light / 107);
    }
    for (let channel = 0; channel < 3; channel++) pixels[i + channel] *= shade;
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

function stamp(context: CanvasRenderingContext2D, decal: keyof typeof decals,
  x: number, y: number, width: number, height: number) {
  if (decal === "char" || decal === "crack") {
    const adjusted = adjustedDecals[decal] ??= adjustDecal(decal);
    context.drawImage(adjusted, x, y, width, height);
    return;
  }
  const [column, row] = decals[decal];
  context.drawImage(atlas, column * DECAL_PIXELS, row * DECAL_PIXELS, DECAL_PIXELS, DECAL_PIXELS,
    x, y, width, height);
}

function charGround(context: CanvasRenderingContext2D, size: number, random: Random) {
  context.save();
  context.rotate(random() * Math.PI * 2);
  stamp(context, "char", -size / 2, -size / 2, size, size);
  context.restore();
}

function lightningScar(context: CanvasRenderingContext2D) {
  context.translate(.5, .5);
  context.rotate(Math.PI / 4);
  stamp(context, "crack", -.57, -.44, 1.14, .88);

  const forks = [
    [[0, -.02], [-.055, -.145], [-.16, -.185], [-.195, -.26], [-.27, -.31]],
    [[.18, -.16], [.225, -.022], [.313, .008], [.354, .085], [.43, .123]],
  ];
  context.lineCap = "round";
  for (const fork of forks) {
    for (let i = 1; i < fork.length; i++) {
      const [startX, startY] = fork[i - 1];
      const [endX, endY] = fork[i];
      const width = .053 - i * .009;
      context.beginPath();
      context.moveTo(startX - .009, startY);
      context.lineTo(endX - .009, endY);
      context.lineWidth = width * 1.28;
      context.strokeStyle = "#9976508c";
      context.stroke();
      context.beginPath();
      context.moveTo(startX, startY);
      context.lineTo(endX, endY);
      context.lineWidth = width;
      context.strokeStyle = "#25170de3";
      context.stroke();
    }
  }
}

function iceShards(context: CanvasRenderingContext2D, columns: number, random: Random) {
  for (let column = 0; column < columns; column++) {
    const count = 3 + Math.floor(random() * 3);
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
            lightningScar(context);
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
