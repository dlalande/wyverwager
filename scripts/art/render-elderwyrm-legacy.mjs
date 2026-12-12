import assert from "node:assert/strict";
import { writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { projection, registeredPoses } from "./elderwyrm-legacy-placement.mjs";

const pixelsPerCell = 148;
const supersampling = 2;
const samplesPerCell = pixelsPerCell * supersampling;
const depth = projection.far / projection.near;
const farLeft = (projection.near - projection.far) * projection.width / 2 + projection.lean;
const step = projection.width / projection.size;
const center = projection.size / 2;
const factor = projection.height / projection.width * depth;
const perspective = (depth - 1) / projection.width;
const round = value => Number(value.toFixed(6));

function toScreen(x, height, y) {
  const localX = (x + center) * step;
  const localY = (y + center) * step;
  const w = 1 + perspective * localY;
  return [
    (projection.far * localX - farLeft / projection.width * localY + farLeft) / w,
    factor * localY / w - height * 29,
  ];
}

function toBoard(x, height, y) {
  const [screenX, screenY] = toScreen(x, height, y);
  // Undo just the ground transform. The gameplay board reapplies it to the art,
  // so paws remain at their true board coordinates and the torso retains height.
  const gridY = screenY / (factor - perspective * screenY);
  const gridX = (screenX * (1 + perspective * gridY) + farLeft / projection.width * gridY - farLeft) / projection.far;
  return [gridX / step - center, gridY / step - center];
}

const [screenCenterX, screenCenterY] = toScreen(0, 0, 0);
const toPortrait = (x, height, y) => {
  const [screenX, screenY] = toScreen(x, height, y);
  return [(screenX - screenCenterX) / step, (screenY - screenCenterY) / step];
};

const normalize = values => {
  const length = Math.hypot(...values);
  return values.map(value => value / (length || 1));
};
const sun = normalize([-.53, .84, .44]);
const reflectedLight = normalize([.40, .23, .85]);
const highlight = normalize([sun[0] + .08, sun[1] + .68, sun[2] + .92]);
const dot = (x, y, z, other) => x * other[0] + y * other[1] + z * other[2];

function rasterize(rig, project) {
  const vertices = rig.vertices;
  const points = [];
  let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
  for (let offset = 0; offset < vertices.length; offset += 9) {
    const [x, y, z, nx, ny, nz, red, green, blue] = vertices.subarray(offset, offset + 9);
    const [px, py] = project(x, y, z);
    left = Math.min(left, px);
    top = Math.min(top, py);
    right = Math.max(right, px);
    bottom = Math.max(bottom, py);
    const light = .72 + Math.max(0, dot(nx, ny, nz, sun)) * .53
      + Math.max(0, dot(nx, ny, nz, reflectedLight)) * .09;
    const gloss = Math.max(0, dot(nx, ny, nz, highlight)) ** 18 * .13;
    points.push([px, py, z * .21 + y * .25,
      (red * light + gloss) * 255, (green * light + gloss * .85) * 255, (blue * light + gloss * .61) * 255]);
  }

  const x0 = Math.floor(left * pixelsPerCell) - 2;
  const y0 = Math.floor(top * pixelsPerCell) - 2;
  const width = Math.ceil(right * pixelsPerCell) + 2 - x0;
  const height = Math.ceil(bottom * pixelsPerCell) + 2 - y0;
  const bounds = [x0, y0, width, height].map(n => round(n / pixelsPerCell));
  const rasterWidth = width * supersampling;
  const rasterHeight = height * supersampling;
  const rgba = new Uint8ClampedArray(rasterWidth * rasterHeight * 4);
  const zBuffer = new Float32Array(rasterWidth * rasterHeight).fill(-Infinity);
  for (const p of points) {
    p[0] = p[0] * samplesPerCell - x0 * supersampling;
    p[1] = p[1] * samplesPerCell - y0 * supersampling;
  }
  for (let i = 0; i < points.length; i += 3) {
    const [a, b, c] = points.slice(i, i + 3);
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-8) continue;
    const xMin = Math.max(0, Math.floor(Math.min(a[0], b[0], c[0])));
    const xMax = Math.min(rasterWidth - 1, Math.floor(Math.max(a[0], b[0], c[0])));
    const yMin = Math.max(0, Math.floor(Math.min(a[1], b[1], c[1])));
    const yMax = Math.min(rasterHeight - 1, Math.floor(Math.max(a[1], b[1], c[1])));
    for (let y = yMin; y <= yMax; y++) {
      for (let x = xMin; x <= xMax; x++) {
        const u = ((x + .5 - a[0]) * (c[1] - a[1]) - (y + .5 - a[1]) * (c[0] - a[0])) / area;
        const v = ((b[0] - a[0]) * (y + .5 - a[1]) - (b[1] - a[1]) * (x + .5 - a[0])) / area;
        const w = 1 - u - v;
        if (u < 0 || v < 0 || w < 0) continue;
        const z = w * a[2] + u * b[2] + v * c[2];
        const pixel = y * rasterWidth + x;
        if (z <= zBuffer[pixel]) continue;
        zBuffer[pixel] = z;
        for (let channel = 0; channel < 3; channel++) {
          rgba[pixel * 4 + channel] = w * a[3 + channel] + u * b[3 + channel] + v * c[3 + channel];
        }
        rgba[pixel * 4 + 3] = 255;
      }
    }
  }

  const stride = width * 4 + 1;
  const rows = Buffer.alloc(stride * height);
  let opaque = 0;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let count = 0;
    const sum = [0, 0, 0];
    for (let sy = 0; sy < supersampling; sy++) for (let sx = 0; sx < supersampling; sx++) {
      const src = ((y * supersampling + sy) * rasterWidth + x * supersampling + sx) * 4;
      if (rgba[src + 3] === 0) continue;
      count++;
      for (let channel = 0; channel < 3; channel++) sum[channel] += rgba[src + channel];
    }
    if (!count) continue;
    const dest = y * stride + 1 + x * 4;
    for (let channel = 0; channel < 3; channel++) rows[dest + channel] = Math.round(sum[channel] / count);
    rows[dest + 3] = Math.round(count * 255 / supersampling ** 2);
    opaque += count === supersampling ** 2 ? 1 : 0;
  }
  assert.ok(opaque > 0 && opaque < width * height, "Sprite must contain opaque art and transparent padding");
  const [mx, my] = project(...rig.mouth);
  const mouth = [(mx * pixelsPerCell - x0) / width, (my * pixelsPerCell - y0) / height].map(round);
  assert.ok(mouth.every(value => value >= 0 && value <= 1), "Muzzle anchor must be within the sprite");
  return { bounds, mouth, png: encodePng(width, height, rows) };
}

function chunk(type, data) {
  const typeBytes = Buffer.from(type);
  let crc = 0xffffffff;
  for (const byte of Buffer.concat([typeBytes, data])) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit++) crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  const start = Buffer.alloc(4);
  const end = Buffer.alloc(4);
  start.writeUInt32BE(data.length);
  end.writeUInt32BE((crc ^ 0xffffffff) >>> 0);
  return Buffer.concat([start, typeBytes, data, end]);
}

function encodePng(width, height, rows) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header),
    chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]);
}

const assets = new URL("../../apps/web/src/assets/", import.meta.url);
const placements = registeredPoses.map(({ direction, rig }) => {
  const { bounds, mouth, png } = rasterize(rig, toBoard);
  writeFileSync(new URL(`elderwyrm-legacy-rig-${direction}.png`, assets), png);
  return `  ${direction}: { bounds: ${JSON.stringify(bounds)}, mouth: ${JSON.stringify(mouth)} },`;
});
writeFileSync(new URL("elderwyrm-legacy-rig-portrait.png", assets),
  rasterize(registeredPoses[0].rig, toPortrait).png);
writeFileSync(new URL("../../apps/web/src/elderwyrm-legacy-sprites.ts", import.meta.url),
  "// Generated by scripts/art/render-elderwyrm-legacy.mjs. Bounds are board cells relative to the footprint center.\n" +
  "export const elderwyrmSprites = {\n" + placements.join("\n") + "\n} as const;\n");
console.log("Rendered four registered Elderwyrm sprites and the card portrait.");
