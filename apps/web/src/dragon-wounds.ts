import { BOARD_SIZE, DRAGON_ROSTER } from "@wyverwager/game-core";
import type { Cell, DragonId } from "@wyverwager/game-core";
import { visualNoise } from "./visual-noise.js";

export type DragonPose = { x: number; y: number; width: number; height: number; angle: number; mirror: boolean };
const CELL_PIXELS = 48;
const BOARD_PIXELS = BOARD_SIZE * CELL_PIXELS;
const atlas = new Image();
atlas.src = new URL("./assets/dragon-wounds.webp", import.meta.url).href;

function boardCanvas() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = BOARD_PIXELS;
  return canvas;
}

function woundCenter(mask: CanvasRenderingContext2D, left: number, top: number) {
  const { data } = mask.getImageData(left, top, CELL_PIXELS, CELL_PIXELS);
  let weight = 0;
  let x = 0;
  let y = 0;
  for (let i = 0; i < CELL_PIXELS ** 2; i++) {
    const alpha = data[i * 4 + 3];
    if (alpha < 128) continue;
    weight += alpha;
    x += (i % CELL_PIXELS) * alpha;
    y += Math.floor(i / CELL_PIXELS) * alpha;
  }
  if (!weight) return null;
  x /= weight;
  y /= weight;

  // A thin tail or forked wing can leave empty space at the centroid.
  let nearest = Infinity;
  let point = { x, y };
  for (let i = 0; i < CELL_PIXELS ** 2; i++) {
    if (data[i * 4 + 3] < 128) continue;
    const px = i % CELL_PIXELS;
    const py = Math.floor(i / CELL_PIXELS);
    const distance = (px - x) ** 2 + (py - y) ** 2;
    if (distance >= nearest) continue;
    nearest = distance;
    point = { x: px, y: py };
  }
  return point;
}

export function createDragonWounds(
  dragon: DragonId, sprite: HTMLImageElement, pose: DragonPose, cells: Cell[], seed: number,
  { revealSprite = false, paintedWound = false } = {},
) {
  const canvas = boardCanvas();
  canvas.className = "dragon-wounds";
  canvas.hidden = true;

  function paint() {
    const maskCanvas = boardCanvas();
    const mask = maskCanvas.getContext("2d", { willReadFrequently: true });
    const wounds = canvas.getContext("2d");
    if (!mask || !wounds) return;

    const width = pose.width * CELL_PIXELS;
    const height = pose.height * CELL_PIXELS;
    mask.translate(pose.x * CELL_PIXELS, pose.y * CELL_PIXELS);
    mask.rotate(pose.angle * Math.PI / 180);
    if (pose.mirror) mask.scale(-1, 1);
    mask.drawImage(sprite, -width / 2, -height / 2, width, height);

    const tile = atlas.naturalWidth / DRAGON_ROSTER.length;
    const species = DRAGON_ROSTER.findIndex(({ id }) => id === dragon);
    for (const { row, column } of paintedWound ? [] : cells) {
      const left = column * CELL_PIXELS;
      const top = row * CELL_PIXELS;
      const point = woundCenter(mask, left, top);
      if (!point) continue;
      const key = seed ^ (row * BOARD_SIZE + column + 0x3f25);
      const variant = Math.floor(visualNoise(key) * 2);
      const size = CELL_PIXELS * (.68 + .18 * visualNoise(key + 2));

      wounds.save();
      wounds.beginPath();
      wounds.rect(left, top, CELL_PIXELS, CELL_PIXELS);
      wounds.clip();
      wounds.translate(left + point.x + .5, top + point.y + .5);
      wounds.rotate(pose.angle * Math.PI / 180 + (visualNoise(key + 1) - .5) * 1.4);
      if (pose.mirror) wounds.scale(-1, 1);
      wounds.drawImage(atlas, species * tile, variant * tile, tile, tile,
        -size / 2, -size / 2, size, size);
      wounds.restore();
      canvas.hidden = false;
    }

    // Keep injury pixels on this dragon's actual silhouette, including bent and mirrored poses.
    wounds.globalCompositeOperation = "destination-in";
    wounds.drawImage(maskCanvas, 0, 0);
    if (revealSprite) {
      wounds.globalCompositeOperation = "destination-over";
      wounds.beginPath();
      for (const { row, column } of cells) wounds.rect(column * CELL_PIXELS, row * CELL_PIXELS, CELL_PIXELS, CELL_PIXELS);
      wounds.clip();
      wounds.drawImage(maskCanvas, 0, 0);
      canvas.hidden = false;
    }
  }

  const atlasReady = paintedWound || (atlas.complete && atlas.naturalWidth);
  if (sprite.complete && sprite.naturalWidth && atlasReady) paint();
  else Promise.all(paintedWound ? [sprite.decode()] : [sprite.decode(), atlas.decode()]).then(() => {
    if (canvas.isConnected) paint();
  }).catch(() => {});
  return canvas;
}
