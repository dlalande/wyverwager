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

const sides = ["own", "rival"] as const;
const px = (value: number) => value + "px";

function cameraOffset(viewport: number, artwork: number, center: number, fraction: number) {
  if (artwork <= viewport) return (viewport - artwork) / 2;
  return Math.min(0, Math.max(viewport - artwork, viewport * fraction - center));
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

export function createBattlefieldCamera(orb: HTMLElement) {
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

    const focus = current && current !== "both" ? current : null;
    const scale = focus
      ? Math.min(width * 0.88 / FIELD_WIDTH, height * 0.83 / FIELD_HEIGHT)
      : Math.min(Math.max(width / ART_WIDTH, height / ART_HEIGHT), (height - 50) / FIELD_HEIGHT);
    const centerX = focus ? fieldLeft[focus] + (FIELD_WIDTH + farEdgeShift[focus]) / 2 : ART_WIDTH / 2;
    const centerY = focus ? FIELD_TOP + FIELD_HEIGHT / 2 : ART_HEIGHT / 2 - 42;
    const x = cameraOffset(width, ART_WIDTH * scale, centerX * scale, 0.5);
    const framedY = cameraOffset(height, ART_HEIGHT * scale, centerY * scale, focus ? 0.54 : 0.5);
    const y = focus ? framedY : Math.max(36 - FIELD_TOP * scale,
      Math.min(framedY, height - 14 - (FIELD_TOP + FIELD_HEIGHT) * scale));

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
      if (view === current) return;
      current = view;
      orb.dataset.camera = view;
      frame();
    },
  };
}
