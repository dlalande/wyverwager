import { BOARD_SIZE } from "@wyverwager/game-core";
import type { Cell } from "@wyverwager/game-core";
import type { BattlefieldLocation } from "./battlefields.js";
import { visualNoise } from "./visual-noise.js";

type CameraView = "both" | "own" | "rival";

const FAR_EDGE_WIDTH = 0.8;
const NEAR_EDGE_WIDTH = 0.93;
const LIGHTNING_MARKS = [
  { artwork: new URL("./assets/lightning-glass.webp", import.meta.url), height: .96 },
  { artwork: new URL("./assets/lightning-glass-brown.webp", import.meta.url), height: .48 },
  { artwork: new URL("./assets/lightning-glass-red.webp", import.meta.url), height: .72 },
  { artwork: new URL("./assets/lightning-glass-blue-root.webp", import.meta.url), height: .48 },
  { artwork: new URL("./assets/lightning-glass-purple-root.webp", import.meta.url), height: .96 },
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

export function createBattlefieldCamera(orb: HTMLElement, spellDeck: HTMLElement, location: BattlefieldLocation) {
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
  const playerMist = shadows.own.querySelector<HTMLElement>(".valley-mist")!;
  const opponentMist = shadows.rival.querySelector<HTMLElement>(".valley-mist")!;
  for (const veil of [playerMist, opponentMist]) {
    veil.style.width = px(mist.width);
    veil.style.height = px(mist.height);
  }
  playerMist.style.left = px(artWidth - mist.left - mist.width);
  playerMist.style.top = px(mist.top);
  playerMist.style.maskImage = [riverFade, valleyFade].join(", ");
  opponentMist.style.left = px(opponentMistLeft);
  opponentMist.style.top = px(opponentMistTop);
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

  // Keep the mask attached throughout the duel so a reveal never waits on a new image decode.
  const maskBounds = { x: 0, y: 0, width: artWidth, height: artHeight };
  for (const [id, stdDeviation] of [["mist-cell-feather", 4.5], ["mist-river-feather", 13]] as const) {
    const feather = svgElement("filter", { id, filterUnits: "userSpaceOnUse", ...maskBounds });
    feather.append(svgElement("feGaussianBlur", { stdDeviation }));
    optics.append(feather);
  }
  const revealPaths = {} as Record<typeof sides[number], SVGPathElement>;
  for (const side of sides) {
    const id = side + "-mist-reveal";
    const mask = svgElement("mask", { id, maskUnits: "userSpaceOnUse", ...maskBounds });
    mask.append(svgElement("rect", { ...maskBounds, fill: "white" }));
    if (mist.riverPath?.length) {
      const d = "M" + mist.riverPath.map(point => point.join(" ")).join(" L");
      const river = { d, fill: "none", stroke: "black", "stroke-opacity": .53, "stroke-width": 44,
        "stroke-linejoin": "round", "stroke-linecap": "round" };
      mask.append(svgElement("path", { ...river, filter: "url(#mist-river-feather)" }), svgElement("path", river));
    }
    const path = svgElement("path", { id: id + "-cells", fill: "black" });
    mask.append(svgElement("use", { href: "#" + path.id, filter: "url(#mist-cell-feather)" }), path);
    optics.append(mask);
    shadows[side].style.maskImage = `url("#${id}")`;
    revealPaths[side] = path;
  }
  const revealedKeys: Partial<Record<typeof sides[number], string>> = {};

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
    const playableHeight = spellDeck.hidden ? height : Math.min(height, spellDeck.offsetTop + visibleTop - 10);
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

  new ResizeObserver(frame).observe(orb);

  return {
    placeLightning(side: typeof sides[number], strikes: readonly { cell: Cell; cast: number }[], seed: number) {
      const field = fields[side];
      lightningLayers[side].replaceChildren(...strikes.map(({ cell: { row, column }, cast }) => {
        const variant = Math.floor(visualNoise(seed + cast * 101) * LIGHTNING_MARKS.length);
        const { artwork, height } = LIGHTNING_MARKS[variant];
        const base = groundPoint(side, row + .5, column + .5);
        const cellDepth = groundPoint(side, row + 1, column + .5).y - groundPoint(side, row, column + .5).y;
        const sprite = document.createElement("img");
        sprite.src = artwork.href;
        sprite.alt = "";
        sprite.style.left = px(base.x - field.left);
        sprite.style.top = px(base.y - field.top);
        sprite.style.height = px(cellDepth * height);
        return sprite;
      }));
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
    showOwnMist(visible: boolean) {
      if (shadows.own.hidden === visible) shadows.own.hidden = !visible;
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
          path.push(`${index ? "L" : "M"}${start.x} ${start.y}Q${corner.x} ${corner.y} ${end.x} ${end.y}`);
        }
        path.push("Z");
      }
      revealPaths[side].setAttribute("d", path.join(""));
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
