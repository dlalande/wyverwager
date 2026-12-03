import type { BattlefieldLocation } from "./battlefields.js";

type CameraView = "both" | "own" | "rival";

const FAR_EDGE_WIDTH = 0.8;
const FAR_EDGE_INSET = 1 - FAR_EDGE_WIDTH;
const NEAR_EDGE_INSET = 0.07;

// The curved lens leaves less room across the top than across the middle.
// Keep the whole focused field inside this rectangle, including all four corners.
const FOCUS_INSET_X = 0.20;
const FOCUS_TOP = 0.22;
const FOCUS_BOTTOM = 0.87;
const sides = ["own", "rival"] as const;
const px = (value: number) => value + "px";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function cameraOffset(viewport: number, artwork: number, center: number, fraction: number) {
  if (artwork <= viewport) return (viewport - artwork) / 2;
  return clamp(viewport * fraction - center, viewport - artwork, 0);
}

function groundProjection(width: number, height: number, shift: number) {
  // Project a square onto the grass. The far edge is narrower and sits to the right of the near edge.
  const nearDepth = FAR_EDGE_WIDTH / (1 - NEAR_EDGE_INSET);
  const farEdgeLeft = FAR_EDGE_INSET * width + shift;
  const matrix = [
    FAR_EDGE_WIDTH, 0, 0, 0,
    -farEdgeLeft / width, height / width * nearDepth, 0, (nearDepth - 1) / width,
    0, 0, 1, 0,
    farEdgeLeft, 0, 0, 1,
  ];
  return "matrix3d(" + matrix.join(", ") + ")";
}

export function createBattlefieldCamera(orb: HTMLElement, spellDeck: HTMLElement, location: BattlefieldLocation) {
  const scene = orb.querySelector<HTMLElement>(".battlefield-scene")!;
  const { artwork, width: artWidth, height: artHeight, fields, mist } = location;
  scene.style.width = px(artWidth);
  scene.style.height = px(artHeight);
  scene.style.setProperty("--battlefield-art", `url("${artwork.href}")`);

  const opponentMist = scene.querySelector<HTMLElement>(".rival-mist")!;
  opponentMist.style.left = px(mist.left);
  opponentMist.style.top = px(mist.top);
  opponentMist.style.width = px(mist.width);
  opponentMist.style.height = px(mist.height);
  opponentMist.style.setProperty("--battlefield-mist", `url("${mist.artwork.href}")`);
  opponentMist.style.maskImage = [
    "linear-gradient(90deg, transparent 3%, #000 29%)",
    "linear-gradient(transparent, #000 32% 83%, #0009)",
    ...mist.canopies.map(({ x, y, radiusX, radiusY }) =>
      `radial-gradient(ellipse ${radiusX}px ${radiusY}px at ${x - mist.left}px ${y - mist.top}px, #0003, #000 100%)`),
  ].join(", ");
  if (mist.treetops) {
    const drift = opponentMist.querySelector<HTMLElement>(".mist-drift")!;
    drift.style.setProperty("--mist-treetops", `url("${mist.treetops.atlas.href}")`);
    for (const { x, y, width, frame } of mist.treetops.crowns) {
      const crown = document.createElement("span");
      crown.className = "mist-treetop";
      crown.style.left = px(x - mist.left);
      crown.style.top = px(y - mist.top);
      crown.style.width = px(width);
      crown.style.backgroundPosition = frame;
      drift.append(crown);
    }
  }

  for (const side of sides) {
    const territory = scene.querySelector<HTMLElement>(".territory." + side)!;
    const { left, top, width, height, farEdgeShift } = fields[side];
    territory.style.setProperty("--ground-projection", groundProjection(width, height, farEdgeShift));
    territory.style.left = px(left);
    territory.style.top = px(top);
    territory.style.width = px(width);
    territory.style.height = px(height);
  }

  let current: CameraView | undefined;

  function frame() {
    const width = orb.clientWidth;
    const height = orb.clientHeight;
    if (!width || !height) return;

    // The deck is positioned relative to the same cradle as the orb. Keep cells above its top edge.
    const playableHeight = spellDeck.hidden ? height : Math.min(height, spellDeck.offsetTop - 10);
    const focus = current && current !== "both" ? current : null;
    let scale: number;
    let x: number;
    let y: number;
    if (focus) {
      const { left, top: fieldTop, width: groundWidth, height: fieldHeight, farEdgeShift } = fields[focus];
      const fieldWidth = groundWidth + farEdgeShift;
      const top = height * FOCUS_TOP;
      const bottom = Math.min(height * FOCUS_BOTTOM, playableHeight - 14);
      scale = Math.min(width * (1 - 2 * FOCUS_INSET_X) / fieldWidth,
        (bottom - top) / fieldHeight);
      const centerX = left + fieldWidth / 2;
      const centerY = fieldTop + fieldHeight / 2;
      const framedX = cameraOffset(width, artWidth * scale, centerX * scale, 0.5);
      const framedY = cameraOffset(height, artHeight * scale, centerY * scale, (top + bottom) / (2 * height));
      x = clamp(framedX, width * FOCUS_INSET_X - left * scale,
        width * (1 - FOCUS_INSET_X) - (left + fieldWidth) * scale);
      y = clamp(framedY, top - fieldTop * scale, bottom - (fieldTop + fieldHeight) * scale);
    } else {
      scale = Math.max(width / artWidth, height / artHeight);
      x = (width - artWidth * scale) / 2;
      y = (height - artHeight * scale) / 2;
    }

    // The grids and the terrain share a camera so a cell never slides over the art.
    scene.style.transform = "translate(" + px(x) + ", " + px(y) + ") scale(" + scale + ")";
  }

  new ResizeObserver(frame).observe(orb);

  return {
    show(view: CameraView) {
      current = view;
      orb.dataset.camera = view;
      frame();
    },
  };
}
