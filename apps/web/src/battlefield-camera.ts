type CameraView = "both" | "own" | "rival";

const ART_WIDTH = 1600;
const ART_HEIGHT = 800;
const FAR_EDGE_WIDTH = 0.8;
const FAR_EDGE_INSET = 1 - FAR_EDGE_WIDTH;
const NEAR_EDGE_INSET = 0.07;

// Bounds of the open grass in the source artwork, in image pixels.
const fields = {
  own: { left: 140, top: 305, width: 520, height: 330 },
  rival: { left: 925, top: 305, width: 520, height: 330 },
} as const;

const sides = ["own", "rival"] as const;
const px = (value: number) => value + "px";

function cameraOffset(viewport: number, artwork: number, center: number, fraction: number) {
  if (artwork <= viewport) return (viewport - artwork) / 2;
  return Math.min(0, Math.max(viewport - artwork, viewport * fraction - center));
}

function groundProjection(width: number, height: number) {
  // Project a square onto the grass. The far edge is narrower and sits to the right of the near edge.
  const nearDepth = FAR_EDGE_WIDTH / (1 - NEAR_EDGE_INSET);
  const matrix = [
    FAR_EDGE_WIDTH, 0, 0, 0,
    -FAR_EDGE_INSET, height / width * nearDepth, 0, (nearDepth - 1) / width,
    0, 0, 1, 0,
    FAR_EDGE_INSET * width, 0, 0, 1,
  ];
  return "matrix3d(" + matrix.join(", ") + ")";
}

export function createBattlefieldCamera(orb: HTMLElement) {
  const scene = orb.querySelector<HTMLElement>(".battlefield-scene")!;
  scene.style.width = px(ART_WIDTH);
  scene.style.height = px(ART_HEIGHT);

  const labels = sides.map(side => {
    const { left, top, width, height } = fields[side];
    const territory = scene.querySelector<HTMLElement>(".territory." + side)!;
    territory.style.left = px(left);
    territory.style.top = px(top);
    territory.style.width = px(width);
    territory.style.height = px(height);
    territory.style.setProperty("--ground-projection", groundProjection(width, height));
    return orb.querySelector<HTMLElement>(".territory-title." + side)!;
  });

  let current: CameraView | undefined;

  function frame() {
    const width = orb.clientWidth;
    const height = orb.clientHeight;
    if (!width || !height) return;

    const field = current && current !== "both" ? fields[current] : null;
    const scale = field
      ? Math.min(width * 0.88 / field.width, height * 0.83 / field.height)
      : Math.min(Math.max(width / ART_WIDTH, height / ART_HEIGHT), (height - 44) / fields.own.height);
    const x = cameraOffset(width, ART_WIDTH * scale,
      (field ? field.left + field.width / 2 : ART_WIDTH / 2) * scale, 0.5);
    const y = cameraOffset(height, ART_HEIGHT * scale,
      (field ? field.top + field.height / 2 : ART_HEIGHT / 2 + 20) * scale, field ? 0.54 : 0.5);

    // The grids and the terrain share a camera so a cell never slides over the art.
    scene.style.transform = "translate(" + px(x) + ", " + px(y) + ") scale(" + scale + ")";
    for (const [index, side] of sides.entries()) {
      const field = fields[side];
      labels[index].style.left = px(x + (field.left + field.width * (FAR_EDGE_INSET + FAR_EDGE_WIDTH / 2)) * scale);
      labels[index].style.top = px(y + field.top * scale);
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
