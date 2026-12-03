type CameraView = "both" | "own" | "rival";

const ART_WIDTH = 1600;
const ART_HEIGHT = 800;
const FAR_EDGE_WIDTH = 0.8;
const FAR_EDGE_INSET = 1 - FAR_EDGE_WIDTH;
const NEAR_EDGE_INSET = 0.07;

// Both boards share the same depth and edge widths. The player's far edge leans farther right.
const FIELD_TOP = 310;
const FIELD_WIDTH = 452;
const FIELD_HEIGHT = 310;
const fieldLeft = { own: 160, rival: 947 } as const;
const farEdgeShift = { own: 32, rival: 0 } as const;

// The curved lens leaves less room across the top than across the middle.
// Keep the whole focused field inside this rectangle, including all four corners.
const FOCUS_INSET_X = 0.17;
const FOCUS_TOP = 0.23;
const FOCUS_BOTTOM = 0.90;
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

export function createBattlefieldCamera(orb: HTMLElement, spellDeck: HTMLElement) {
  const scene = orb.querySelector<HTMLElement>(".battlefield-scene")!;
  scene.style.width = px(ART_WIDTH);
  scene.style.height = px(ART_HEIGHT);
  const labels = sides.map(side => {
    const territory = scene.querySelector<HTMLElement>(".territory." + side)!;
    territory.style.setProperty("--ground-projection", groundProjection(FIELD_WIDTH, FIELD_HEIGHT, farEdgeShift[side]));
    territory.style.left = px(fieldLeft[side]);
    territory.style.top = px(FIELD_TOP);
    territory.style.width = px(FIELD_WIDTH);
    territory.style.height = px(FIELD_HEIGHT);
    return orb.querySelector<HTMLElement>(".territory-title." + side)!;
  });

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
      const left = fieldLeft[focus];
      const fieldWidth = FIELD_WIDTH + farEdgeShift[focus];
      const top = height * FOCUS_TOP;
      const bottom = Math.min(height * FOCUS_BOTTOM, playableHeight - 14);
      scale = Math.min(width * (1 - 2 * FOCUS_INSET_X) / fieldWidth,
        (bottom - top) / FIELD_HEIGHT);
      const centerX = left + fieldWidth / 2;
      const centerY = FIELD_TOP + FIELD_HEIGHT / 2;
      const framedX = cameraOffset(width, ART_WIDTH * scale, centerX * scale, 0.5);
      const framedY = cameraOffset(height, ART_HEIGHT * scale, centerY * scale, (top + bottom) / (2 * height));
      x = clamp(framedX, width * FOCUS_INSET_X - left * scale,
        width * (1 - FOCUS_INSET_X) - (left + fieldWidth) * scale);
      y = clamp(framedY, top - FIELD_TOP * scale, bottom - (FIELD_TOP + FIELD_HEIGHT) * scale);
    } else {
      scale = Math.min(Math.max(width / ART_WIDTH, height / ART_HEIGHT), (playableHeight - 50) / FIELD_HEIGHT);
      x = cameraOffset(width, ART_WIDTH * scale, ART_WIDTH / 2 * scale, 0.5);
      const framedY = cameraOffset(height, ART_HEIGHT * scale, (ART_HEIGHT / 2 - 42) * scale, 0.5);
      y = Math.max(36 - FIELD_TOP * scale, Math.min(framedY, playableHeight - 14 - (FIELD_TOP + FIELD_HEIGHT) * scale));
    }

    // The grids and the terrain share a camera so a cell never slides over the art.
    scene.style.transform = "translate(" + px(x) + ", " + px(y) + ") scale(" + scale + ")";
    for (const [index, side] of sides.entries()) {
      const titleX = fieldLeft[side] + FIELD_WIDTH * (FAR_EDGE_INSET + FAR_EDGE_WIDTH / 2) + farEdgeShift[side];
      labels[index].style.left = px(x + titleX * scale);
      labels[index].style.top = px(y + FIELD_TOP * scale);
    }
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
