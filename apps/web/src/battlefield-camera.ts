import { BOARD_SIZE } from "@wyverwager/game-core";
import type { Cell } from "@wyverwager/game-core";
import type { BattlefieldLocation } from "./battlefields.js";
import { visualNoise } from "./visual-noise.js";

type CameraView = "both" | "own" | "rival";

const FAR_EDGE_WIDTH = 0.8;
const NEAR_EDGE_WIDTH = 0.93;
// Paths are traced through each sprite on a normalized 100 × 100 grid.
const LIGHTNING_MARKS = [
  {
    artwork: new URL("./assets/lightning-glass.webp", import.meta.url), height: .96, aspect: "222 / 512", glow: "#ff9846",
    paths: ["M48 88 45 80 46 73 38 67 40 59 49 52 42 46 36 40 48 32 40 25 36 19 43 11 57 4",
      "M41 69 53 67 63 62 72 56", "M45 55 57 49 70 46 83 43 94 40", "M44 43 31 39 19 37 12 31"],
  },
  {
    artwork: new URL("./assets/lightning-glass-brown.webp", import.meta.url), height: .48, aspect: "480 / 260", glow: "#ffad52",
    paths: ["M44 86 47 74 46 60 53 48 60 40 62 28 62 17 70 13 75 5",
      "M47 74 38 67 26 63 20 66 13 65 8 55 6 45", "M48 76 60 78 67 69 77 66 83 73 91 61 95 49"],
  },
  {
    artwork: new URL("./assets/lightning-glass-red.webp", import.meta.url), height: .72, aspect: "195 / 480", glow: "#ff6e60",
    paths: ["M47 87 49 78 46 69 52 62 46 55 50 48 42 41 47 32 55 26 45 18 53 13 65 5",
      "M47 42 36 37 22 37 10 32 8 29 15 25", "M49 64 61 61 73 59 90 55 94 51 86 49"],
  },
  {
    artwork: new URL("./assets/lightning-glass-blue-root.webp", import.meta.url), height: .48, aspect: "480 / 259", glow: "#629dff",
    paths: ["M43 86 44 74 48 61 49 48 56 43 62 30 63 18 70 14 75 4",
      "M44 76 35 69 26 63 20 68 11 63 8 56 6 45", "M44 81 56 80 65 70 74 66 80 72 87 68 94 48"],
  },
  {
    artwork: new URL("./assets/lightning-glass-purple-root.webp", import.meta.url), height: .96, aspect: "206 / 480", glow: "#b07cff",
    paths: ["M50 87 46 79 48 72 37 66 38 59 55 51 45 46 39 41 50 33 43 25 33 21 36 15 57 4",
      "M41 68 56 67 68 61 74 56", "M48 55 65 48 82 44 95 40", "M45 42 31 39 13 35 11 30"],
  },
];

// The curved lens leaves less room across the top than across the middle.
// Keep the whole focused field inside this rectangle, including all four corners.
const FOCUS_INSET_X = 0.20;
const FOCUS_TOP = 0.22;
const FOCUS_BOTTOM = 0.87;
const sides = ["own", "rival"] as const;
const revealCorners = [[0, 0, -1, -1], [0, 1, -1, 1], [1, 1, 1, 1], [1, 0, 1, -1]] as const;
const revealCellKey = ({ row, column }: Cell) => row + ":" + column;
const px = (value: number) => value + "px";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

function svgElement<K extends keyof SVGElementTagNameMap>(tag: K, attributes: Record<string, string | number>) {
  const element = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, String(value));
  return element;
}

function createLightningRemnant(mark: typeof LIGHTNING_MARKS[number], seed: number) {
  const remnant = document.createElement("div");
  remnant.className = "lightning-remnant";
  remnant.style.aspectRatio = mark.aspect;
  const glass = document.createElement("img");
  glass.src = mark.artwork.href;
  glass.alt = "";
  const charge = svgElement("svg", { class: "lightning-charge", viewBox: "0 0 100 100", preserveAspectRatio: "none" });
  charge.style.maskImage = `url("${mark.artwork.href}")`;
  charge.style.setProperty("--lightning-glow", mark.glow);
  for (const [index, d] of mark.paths.entries()) {
    const bolt = svgElement("path", { d, pathLength: 100, "vector-effect": "non-scaling-stroke" });
    bolt.style.animationDuration = (2.8 + index * .67 + visualNoise(seed + index) * .8) + "s";
    bolt.style.animationDelay = -(index * .77 + visualNoise(seed - index) * 1.4) + "s";
    charge.append(bolt);
  }
  remnant.append(glass, charge);
  return remnant;
}

function createManaEffect(seed: number) {
  const effect = document.createElement("div");
  effect.className = "mana-effect";
  const vapor = document.createElement("span");
  vapor.className = "mana-pool-vapor";
  effect.append(vapor);

  let sample = seed * 37;
  const noise = () => visualNoise(sample++);
  for (const [index, angleBase] of [-20, -7, 6].entries()) {
    const spark = document.createElement("span");
    spark.className = "mana-spark";
    spark.style.animationDuration = (3.2 + noise() * 1.6) + "s";
    spark.style.animationDelay = -(index * 1.05 + noise() * .55) + "s";
    const aim = () => {
      const angle = (angleBase + noise() * 14) * Math.PI / 180;
      const distance = .85 + noise() * .85;
      spark.style.setProperty("--spark-x", (Math.sin(angle) * distance) + "em");
      spark.style.setProperty("--spark-y", (-Math.cos(angle) * distance) + "em");
      spark.style.setProperty("--spark-angle", angle + "rad");
    };
    aim();
    spark.addEventListener("animationiteration", aim);
    effect.append(spark);
  }
  return effect;
}

function cameraOffset(viewport: number, artwork: number, center: number, fraction: number) {
  if (artwork <= viewport) return (viewport - artwork) / 2;
  return clamp(viewport * fraction - center, viewport - artwork, 0);
}

function groundProjection(width: number, height: number, farEdgeLean: number) {
  // The far edge is narrower, with its center offset from the near edge's center.
  const nearDepth = FAR_EDGE_WIDTH / NEAR_EDGE_WIDTH;
  const farEdgeLeft = (NEAR_EDGE_WIDTH - FAR_EDGE_WIDTH) * width / 2 + farEdgeLean;
  const matrix = [
    FAR_EDGE_WIDTH, 0, 0, 0,
    -farEdgeLeft / width, height / width * nearDepth, 0, (nearDepth - 1) / width,
    0, 0, 1, 0,
    farEdgeLeft, 0, 0, 1,
  ];
  return new DOMMatrix(matrix);
}

function createRefractionMap(width: number, height: number) {
  const radius = width / 2;
  const map = document.createElement("canvas");
  map.width = Math.ceil(width / 4);
  map.height = Math.ceil(height / 4);
  const context = map.getContext("2d");
  if (!context) return;

  const image = context.createImageData(map.width, map.height);
  for (let row = 0; row < map.height; row++) {
    const y = (row + .5) / map.height * height - radius;
    for (let column = 0; column < map.width; column++) {
      const x = (column + .5) / map.width * width - radius;
      const distance = Math.hypot(x, y);
      // Sample inward at the edge and taper to neutral before the playable grids.
      const edge = clamp((distance / radius - .85) / .15, 0, 1);
      const bend = 110 * edge ** 2 / Math.max(1, distance);
      const pixel = 4 * (row * map.width + column);
      image.data[pixel] = 128 - x * bend;
      image.data[pixel + 1] = 128 - y * bend;
      image.data[pixel + 3] = 255;
    }
  }
  context.putImageData(image, 0, 0);
  return map.toDataURL();
}

export function createBattlefieldCamera(orb: HTMLElement, spellDeck: HTMLElement, dragonDeck: HTMLElement, location: BattlefieldLocation) {
  const lens = orb.querySelector<HTMLElement>(".orb-lens")!;
  const optics = lens.querySelector<SVGSVGElement>(".crystal-optics")!;
  const refraction = lens.querySelector<SVGFEImageElement>("#crystal-refraction-map")!;
  const scene = orb.querySelector<HTMLElement>(".battlefield-scene")!;
  const { artwork, width: artWidth, height: artHeight, fields, mist } = location;
  scene.style.width = px(artWidth);
  scene.style.height = px(artHeight);
  scene.style.setProperty("--battlefield-art", `url("${artwork.href}")`);

  const shadows = {
    own: scene.querySelector<HTMLElement>(".own-shadow")!,
    rival: scene.querySelector<HTMLElement>(".rival-shadow")!,
  };
  scene.style.setProperty("--battlefield-mist", `url("${mist.artwork.href}")`);
  const riverFade = "linear-gradient(101deg, transparent 4%, #000 31%)";
  const valleyFade = "linear-gradient(transparent, #000 29% 83%, #000c)";
  const opponentMistLeft = mist.opponentLeft ?? mist.left;
  const opponentMistTop = mist.opponentTop ?? mist.top;
  const mistOrigins = {
    own: { x: artWidth - mist.left - mist.width, y: mist.top },
    rival: { x: opponentMistLeft, y: opponentMistTop },
  };
  const playerMist = shadows.own.querySelector<HTMLElement>(".valley-mist")!;
  const opponentMist = shadows.rival.querySelector<HTMLElement>(".valley-mist")!;
  for (const side of sides) {
    const { x, y } = mistOrigins[side];
    const shadow = shadows[side].style;
    shadow.inset = `${px(y)} auto auto ${px(x)}`;
    shadow.width = px(mist.width);
    shadow.height = px(mist.height);
  }
  playerMist.style.maskImage = [riverFade, valleyFade].join(", ");
  const opponentMasks = [
    valleyFade,
    ...mist.canopies.map(({ x, y, radiusX, radiusY }) =>
      `radial-gradient(ellipse ${radiusX}px ${radiusY}px at ${x - opponentMistLeft}px ${y - opponentMistTop}px, #0003, #000 100%)`),
  ];
  if (mist.densePatch) {
    const { x, y, radiusX, radiusY } = mist.densePatch;
    // Add density back to the river fade before applying the valley and canopy masks.
    opponentMist.style.maskComposite = [...opponentMasks.map(() => "intersect"), "add", "intersect"].join(", ");
    opponentMasks.push(`radial-gradient(ellipse ${radiusX}px ${radiusY}px at ${x - mist.left}px ${y - mist.top}px, #000 24%, transparent 100%)`);
  }
  opponentMist.style.maskImage = [...opponentMasks, riverFade].join(", ");
  if (mist.treetops) {
    scene.style.setProperty("--mist-treetops", `url("${mist.treetops.atlas.href}")`);
    for (const { x, y, width, frame } of mist.treetops.crowns) {
      const crown = document.createElement("span");
      crown.className = "mist-treetop";
      crown.style.left = px(x - opponentMistLeft);
      crown.style.top = px(y - opponentMistTop);
      crown.style.width = px(width);
      crown.style.backgroundPosition = frame;
      opponentMist.append(crown);
    }
  }

  const projections = { own: new DOMMatrix(), rival: new DOMMatrix() };
  const lightningLayers = { own: document.createElement("div"), rival: document.createElement("div") };
  const lightningRemnants = { own: new Map<string, HTMLElement>(), rival: new Map<string, HTMLElement>() };
  const manaLayers = { own: document.createElement("div"), rival: document.createElement("div") };
  const manaEffects = { own: new Map<string, HTMLElement>(), rival: new Map<string, HTMLElement>() };
  for (const side of sides) {
    const territory = scene.querySelector<HTMLElement>(".territory." + side)!;
    const { left, top, width, height, farEdgeLean } = fields[side];
    projections[side] = groundProjection(width, height, farEdgeLean);
    territory.style.setProperty("--ground-projection", projections[side].toString());
    territory.style.left = px(left);
    territory.style.top = px(top);
    territory.style.width = px(width);
    territory.style.height = px(height);
    lightningLayers[side].className = "lightning-art-layer";
    lightningLayers[side].setAttribute("aria-hidden", "true");
    territory.prepend(lightningLayers[side]);
    manaLayers[side].className = "mana-effect-layer";
    manaLayers[side].setAttribute("aria-hidden", "true");
    territory.append(manaLayers[side]);
  }

  function groundPoint(side: typeof sides[number], row: number, column: number) {
    const { left, top, width } = fields[side];
    const point = projections[side].transformPoint({ x: column * width / BOARD_SIZE, y: row * width / BOARD_SIZE });
    return { x: left + point.x / point.w, y: top + point.y / point.w };
  }

  const inverseGround = projections.own.inverse();
  function ownBoardPoint(clientX: number, clientY: number) {
    const sceneRect = scene.getBoundingClientRect();
    if (!sceneRect.width || !sceneRect.height) return null;
    const field = fields.own;
    const x = (clientX - sceneRect.left) * artWidth / sceneRect.width - field.left;
    const y = (clientY - sceneRect.top) * artHeight / sceneRect.height - field.top;
    // Invert the planar homography and divide by w before converting to cells.
    const point = inverseGround.transformPoint({ x, y });
    const scale = BOARD_SIZE / (field.width * point.w);
    return { column: point.x * scale, row: point.y * scale };
  }

  const fieldTrees = sides.flatMap(side => (location.fieldTrees?.[side] ?? []).map(tree => {
    const crown = document.createElement("span");
    crown.className = "field-treetop";
    crown.setAttribute("aria-hidden", "true");
    crown.style.width = px(tree.width);
    crown.style.backgroundPosition = tree.frame;
    scene.insertBefore(crown, shadows.own);
    const candidates = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) => ({
      row: Math.floor(index / BOARD_SIZE), column: index % BOARD_SIZE,
    }));
    const distance = ({ row, column }: Cell) => Math.abs(row - tree.cell.row) + Math.abs(column - tree.cell.column);
    candidates.sort((a, b) => distance(a) - distance(b));
    return { side, crown, candidates };
  }));

  const river = mist.riverPath?.length
    ? `d="M${mist.riverPath.map(point => point.join(" ")).join(" L")}" fill="none" stroke="black" stroke-opacity=".53" stroke-width="44" stroke-linejoin="round" stroke-linecap="round"`
    : "";
  function mistMask(side: typeof sides[number], path: string) {
    const { x, y } = mistOrigins[side];
    const maskBounds = `x="${x}" y="${y}" width="${mist.width}" height="${mist.height}"`;
    const padding = 40;
    const filterBounds = `x="${x - padding}" y="${y - padding}" width="${mist.width + 2 * padding}" height="${mist.height + 2 * padding}"`;
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${mist.width}" height="${mist.height}"
      viewBox="${x} ${y} ${mist.width} ${mist.height}">
      <defs>
        <filter id="cell-feather" filterUnits="userSpaceOnUse" ${filterBounds}><feGaussianBlur stdDeviation="4.5"/></filter>
        <filter id="river-feather" filterUnits="userSpaceOnUse" ${filterBounds}><feGaussianBlur stdDeviation="13"/></filter>
        <mask id="mist" maskUnits="userSpaceOnUse" ${maskBounds}>
          <rect ${maskBounds} fill="white"/>
          ${river ? `<path ${river} filter="url(#river-feather)"/><path ${river}/>` : ""}
          ${path ? `<path d="${path}" filter="url(#cell-feather)"/><path d="${path}"/>` : ""}
        </mask>
      </defs>
      <rect ${maskBounds} fill="white" mask="url(#mist)"/>
    </svg>`;
    return "data:image/svg+xml," + encodeURIComponent(svg);
  }
  const maskPoint = ({ x, y }: { x: number; y: number }) => x.toFixed(1) + " " + y.toFixed(1);
  const revealedKeys: Partial<Record<typeof sides[number], string>> = {};

  async function paintMistMask(side: typeof sides[number], key: string, path: string) {
    const vector = new Image();
    vector.src = mistMask(side, path);
    await vector.decode();
    if (revealedKeys[side] !== key) return;

    // Rasterize the feathered mask before handing it to the fog compositor.
    let source = vector.src;
    try {
      const canvas = document.createElement("canvas");
      canvas.width = mist.width;
      canvas.height = mist.height;
      const context = canvas.getContext("2d");
      if (context) {
        context.drawImage(vector, 0, 0);
        const bitmap = new Image();
        bitmap.src = canvas.toDataURL("image/png");
        await bitmap.decode();
        source = bitmap.src;
      }
    } catch {
      // Retain the decoded SVG on browsers that cannot export the canvas.
    }
    if (revealedKeys[side] === key) shadows[side].style.maskImage = `url("${source}")`;
  }

  let current: CameraView | undefined;
  let refractionInitialized = false;

  function frame() {
    const width = orb.clientWidth;
    const height = orb.clientHeight;
    if (!width || !height) return;
    if (!refractionInitialized) {
      refractionInitialized = true;
      const map = createRefractionMap(width, height);
      if (map) {
        refraction.setAttribute("href", map);
        lens.classList.add("refractive");
      }
    }

    // Frame the focused grid in the portion of the lens inside the stage and above the deck.
    const visibleTop = -orb.offsetTop;
    const visibleHeight = height - visibleTop;
    const deck = dragonDeck.hidden ? spellDeck : dragonDeck;
    const playableHeight = deck.hidden ? height : Math.min(height, deck.offsetTop + visibleTop - 10);
    const focus = current && current !== "both" ? current : null;
    let scale: number;
    let x: number;
    let y: number;
    if (focus) {
      const { top: fieldTop, height: fieldHeight } = fields[focus];
      const left = Math.min(groundPoint(focus, 0, 0).x, groundPoint(focus, BOARD_SIZE, 0).x);
      const right = Math.max(groundPoint(focus, 0, BOARD_SIZE).x, groundPoint(focus, BOARD_SIZE, BOARD_SIZE).x);
      const fieldWidth = right - left;
      const top = visibleTop + visibleHeight * FOCUS_TOP;
      const bottom = Math.min(visibleTop + visibleHeight * FOCUS_BOTTOM, playableHeight - 14);
      scale = Math.min(width * (1 - 2 * FOCUS_INSET_X) / fieldWidth,
        (bottom - top) / fieldHeight);
      const centerX = (left + right) / 2;
      const centerY = fieldTop + fieldHeight / 2;
      const framedX = cameraOffset(width, artWidth * scale, centerX * scale, 0.5);
      const framedY = cameraOffset(height, artHeight * scale, centerY * scale, (top + bottom) / (2 * height));
      x = clamp(framedX, width * FOCUS_INSET_X - left * scale,
        width * (1 - FOCUS_INSET_X) - right * scale);
      y = clamp(framedY, top - fieldTop * scale, bottom - (fieldTop + fieldHeight) * scale);
    } else {
      scale = Math.max(width / artWidth, height / artHeight);
      x = (width - artWidth * scale) / 2;
      y = (height - artHeight * scale) / 2;
    }

    // The grids and the terrain share a camera so a cell never slides over the art.
    scene.style.transform = "translate(" + px(x) + ", " + px(y) + ") scale(" + scale + ")";
  }

  const resize = new ResizeObserver(frame);
  for (const element of [orb, spellDeck, dragonDeck]) resize.observe(element);

  return {
    groundPoint,
    ownBoardPoint,
    placeLightning(side: typeof sides[number], strikes: readonly { cell: Cell; cast: number }[], seed: number) {
      const field = fields[side];
      const remnants = lightningRemnants[side];
      const keys = new Set(strikes.map(({ cell, cast }) => cast + ":" + revealCellKey(cell)));
      for (const [key, remnant] of remnants) {
        if (keys.has(key)) continue;
        remnant.remove();
        remnants.delete(key);
      }
      for (const { cell, cast } of strikes) {
        const key = cast + ":" + revealCellKey(cell);
        if (remnants.has(key)) continue;
        const { row, column } = cell;
        const variant = Math.floor(visualNoise(seed + cast * 101) * LIGHTNING_MARKS.length);
        const mark = LIGHTNING_MARKS[variant];
        const base = groundPoint(side, row + .5, column + .5);
        const cellDepth = groundPoint(side, row + 1, column + .5).y - groundPoint(side, row, column + .5).y;
        const sprite = createLightningRemnant(mark, seed + cast * 101);
        sprite.style.left = px(base.x - field.left);
        sprite.style.top = px(base.y - field.top);
        sprite.style.height = px(cellDepth * mark.height);
        lightningLayers[side].append(sprite);
        remnants.set(key, sprite);
      }
    },
    placeManaEffects(side: typeof sides[number], cells: readonly Cell[]) {
      const field = fields[side];
      const effects = manaEffects[side];
      const revealed = new Set(cells.map(revealCellKey));
      for (const [key, effect] of effects) {
        if (revealed.has(key)) continue;
        effect.remove();
        effects.delete(key);
      }
      for (const cell of cells) {
        const key = revealCellKey(cell);
        if (effects.has(key)) continue;
        const { row, column } = cell;
        const base = groundPoint(side, row + .5, column + .5);
        const near = groundPoint(side, row + 1, column + .5);
        const far = groundPoint(side, row, column + .5);
        const effect = createManaEffect(row * BOARD_SIZE + column + (side === "rival" ? BOARD_SIZE ** 2 : 0));
        effect.style.left = px(base.x - field.left);
        effect.style.top = px(base.y - field.top);
        effect.style.fontSize = px(near.y - far.y);
        manaLayers[side].append(effect);
        effects.set(key, effect);
      }
    },
    placeTrees(occupied: Record<typeof sides[number], Cell[]>) {
      const cellId = ({ row, column }: Cell) => row * BOARD_SIZE + column;
      const blocked = { own: new Set(occupied.own.map(cellId)), rival: new Set(occupied.rival.map(cellId)) };
      for (const { side, crown, candidates } of fieldTrees) {
        const spot = candidates.find(cell => !blocked[side].has(cellId(cell)));
        if (!spot) continue;
        blocked[side].add(cellId(spot));
        const point = groundPoint(side, spot.row + .5, spot.column + .5);
        crown.dataset.cell = spot.row + "," + spot.column;
        crown.style.left = px(point.x);
        crown.style.top = px(point.y);
      }
    },
    showMist(side: typeof sides[number], visible: boolean) {
      if (shadows[side].hidden === visible) shadows[side].hidden = !visible;
    },
    revealCells(side: typeof sides[number], cells: Cell[]) {
      const ids = cells.map(revealCellKey);
      const key = ids.join(",");
      if (key === revealedKeys[side]) return;
      revealedKeys[side] = key;
      const revealed = new Set(ids);
      const path: string[] = [];
      for (const { row, column } of cells) {
        const seed = ((side === "own" ? 0 : BOARD_SIZE) + row) * BOARD_SIZE + column;
        for (const [index, [dy, dx, neighborY, neighborX]] of revealCorners.entries()) {
          const corner = groundPoint(side, row + dy, column + dx);
          // Shared edges meet cleanly even when the outside corners are rounded.
          const joined = revealed.has(revealCellKey({ row: row + neighborY, column })) ||
            revealed.has(revealCellKey({ row, column: column + neighborX }));
          const radius = joined ? 0 : .12 + visualNoise(seed * 4 + index) * .24;
          const onVertical = groundPoint(side, row + dy - radius * neighborY, column + dx);
          const onHorizontal = groundPoint(side, row + dy, column + dx - radius * neighborX);
          const [start, end] = index % 2 ? [onHorizontal, onVertical] : [onVertical, onHorizontal];
          path.push(`${index ? "L" : "M"}${maskPoint(start)}Q${maskPoint(corner)} ${maskPoint(end)}`);
        }
        path.push("Z");
      }
      void paintMistMask(side, key, path.join("")).catch(() => {
        if (revealedKeys[side] === key) delete revealedKeys[side];
      });
    },
    show(view: CameraView) {
      if (current === view) return;
      current = view;
      orb.dataset.camera = view;
      frame();
    },
    async waitForPan() {
      // A resize or a zoom toggle can replace the transition while it is running.
      while (true) {
        const pan = scene.getAnimations().find(animation =>
          animation instanceof CSSTransition && animation.transitionProperty === "transform");
        if (!pan) return;
        await pan.finished.catch(() => {});
        if (pan.playState === "finished") return;
      }
    },
  };
}
