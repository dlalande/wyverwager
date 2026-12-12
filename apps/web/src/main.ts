import {
  applyMove, ATTACK_SPELLS, BOARD_SIZE, DRAGON_ROSTER, footprint, getPlayerView, isBoardCell,
  MANA_PER_OPPONENT_MOVE, placementIssue, spellFootprint,
} from "@wyverwager/game-core";
import type {
  AttackSpell, BattleEvent, Cell, Direction, DragonId, DragonShape, Move, Placement, Player, PlayerView, TargetedSpell,
} from "@wyverwager/game-core";
import { BOARD_CELLS, cellKey, computerMove, DIRECTIONS } from "./computer.js";
import { clearSavedSession, loadSession, recordScorchCast, saveSession, startPlacementSession, startSession } from "./session.js";
import type { ScorchCast } from "./session.js";
import { createBattlefieldCamera } from "./battlefield-camera.js";
import { verdantValley } from "./battlefields.js";
import { createDragonWounds } from "./dragon-wounds.js";
import type { DragonPose } from "./dragon-wounds.js";
import { createFallenDragonSmoke } from "./dragon-smoke.js";
import { createScorchLayer } from "./scorch-marks.js";
import { createSpellCasting } from "./spell-casting.js";
import { standingDragon, thornwingBattlePose } from "./dragon-poses.js";
import { createThornwingMotion } from "./thornwing-motion.js";
import { createElderwyrmMotion } from "./elderwyrm-motion.js";
import { elderwyrmPortrait, elderwyrmPose, elderwyrmWoundMask } from "./elderwyrm-art.js";
import { dragonAt } from "./dragon-hit-test.js";

function element<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error("Missing element: " + id);
  return node as T;
}

const ownBoard = element("own-board");
const rivalBoard = element("rival-board");
const orb = element("orb");
const orbCradle = orb.parentElement!;
const spellDeck = element("battle-controls");
const dragonDeck = element("dragon-deck");
const battlefieldCamera = createBattlefieldCamera(orb, spellDeck, dragonDeck, verdantValley);
const keepViewport = element("keep-viewport");
const keepStage = element("keep-stage");
const spellCasting = createSpellCasting(element("cast-effects"), element("player-dueler"), element("rival-dueler"));
const throneRoom = element("throne-room");
const startDuel = element<HTMLButtonElement>("throne-start");
const gameInterface = element("game-interface");
const forfeit = element<HTMLButtonElement>("forfeit");
const confirmHome = element<HTMLDialogElement>("confirm-home");
const begin = element<HTMLButtonElement>("begin");
const rotate = element<HTMLButtonElement>("rotate");
const dragonCards = element("dragon-cards");
const rotateCard = element<HTMLButtonElement>("rotate-card");
const statusMessage = element("message");
const revealTerritory = element<HTMLButtonElement>("reveal-territory");
const battleZoom = element<HTMLButtonElement>("battle-zoom");
const manaValue = element("mana-value");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
const thornwingMotion = createThornwingMotion(reducedMotion);
const elderwyrmMotion = createElderwyrmMotion(reducedMotion);
const OVERVIEW_STATUS_READ_MS = 1000;
const PLACEMENT_OVERVIEW_MS = 2000;
const DEFAULT_PLACEMENT_DIRECTION: Direction = "west";
const STRAIGHT_PLACEMENT_DIRECTIONS: Direction[] = ["west", "north"];
const placementPrompt = "Choose a dragon card, then select where to summon it.";
const arrows: Partial<Record<string, Cell>> = {
  ArrowUp: { row: -1, column: 0 },
  ArrowDown: { row: 1, column: 0 },
  ArrowLeft: { row: 0, column: -1 },
  ArrowRight: { row: 0, column: 1 },
};

let session = loadSession() ?? startSession();
let view = getPlayerView(session.state, "challenger");
let mistArriving = false;
let selected: DragonId | null = null;
let unplacedDirection: Direction = DEFAULT_PLACEMENT_DIRECTION;
const summoningDragons = new Set<DragonId>();
let armed: TargetedSpell | null = null;
let castingEvent: BattleEvent | null = null;
let hoverCell: Cell | null = null;
let opponentTimer: number | undefined;
let animationTimer: number | undefined;
let placementFocusTimer: number | undefined;
let placementFocused = false;
let animatedEvent: BattleEvent | null = null;
let writingPlayerAttack: PlayerView | null = null;

function save() {
  if (!saveSession(session)) console.warn("Local save unavailable.");
}

function cellName(cell: Cell) {
  return String.fromCharCode(65 + cell.column) + (cell.row + 1);
}

function selectedPlacement() {
  return view.placements.find(placement => placement.dragon === selected);
}

function placementAt(origin: Cell): Placement | undefined {
  const placed = selectedPlacement();
  if (placed) return { ...placed, origin };
  const dragon = DRAGON_ROSTER.find(({ id }) => id === selected);
  if (dragon) return { dragon: dragon.id, shape: dragon.shape, direction: unplacedDirection, origin };
}

function dragonName(id: DragonId) {
  return DRAGON_ROSTER.find(dragon => dragon.id === id)?.name;
}

function setMessage(message: string) {
  for (const { name } of Object.values(ATTACK_SPELLS)) {
    message = message.replaceAll(name, name.toLowerCase());
  }
  if (statusMessage.textContent === message) return statusMessage.getAnimations()[0]?.finished.catch(() => {});
  for (const animation of statusMessage.getAnimations()) animation.cancel();
  statusMessage.textContent = message;
  if (reducedMotion.matches) return;

  const range = document.createRange();
  range.selectNodeContents(statusMessage);
  const lines = Array.from(range.getClientRects());
  const bounds = statusMessage.getBoundingClientRect();
  if (!lines.length || !bounds.width || !bounds.height) return;

  // Follow the actual wrapped lines without reflowing or re-announcing the text as it is written.
  const x = (position: number) => 100 * (position - bounds.left) / bounds.width;
  const y = (position: number) => 100 * (position - bounds.top) / bounds.height;
  const splits = [-25, ...lines.slice(1).map((line, index) => y((lines[index].bottom + line.top) / 2)), 125];
  const totalWidth = lines.reduce((width, line) => width + line.width, 0);
  if (!totalWidth) return;

  let written = 0;
  const keyframes = lines.flatMap((line, index) => {
    const top = splits[index];
    const bottom = splits[index + 1];
    const frame = (edge: number) => ({
      offset: written / totalWidth,
      clipPath: `polygon(-8% -25%, 108% -25%, 108% ${top}%, ${edge}% ${top}%, ${edge}% ${bottom}%, -8% ${bottom}%)`,
    });
    const start = frame(x(line.left) - 5);
    written += line.width;
    return [start, frame(x(line.right) + 5)];
  });
  const duration = Math.min(3867, Math.max(1200, message.length * 30));
  const writing = statusMessage.animate(keyframes, { duration });
  return writing.finished.catch(() => {});
}

reducedMotion.addEventListener("change", ({ matches }) => {
  if (matches) for (const animation of statusMessage.getAnimations()) animation.finish();
});

function describe(event: BattleEvent | null) {
  if (!event) return "Your opponent has placed their dragons.";
  const who = event.player === "challenger" ? "You" : "Your opponent";
  if (event.type === "meditate") return who + " meditated and passed the turn.";
  const cast = who + " cast " + ATTACK_SPELLS[event.spell].name;
  const hit = event.revealed.some(({ impact }) => impact === "hit");
  if (!event.revealed.length) return cast + " and revealed no new cells.";
  const outcomes: string[] = [];
  if (event.kills) outcomes.push(event.kills === 1 ? "vanquished a dragon" : "vanquished " + event.kills + " dragons");
  else if (hit) outcomes.push("struck a dragon");
  if (event.manaGained) outcomes.push("released " + event.manaGained + " mana");
  return cast + " and " + (outcomes.join(" and ") || "missed") + ".";
}

function highlightManaGain() {
  for (const animation of manaValue.getAnimations()) animation.cancel();
  const sparkles = document.createElement("span");
  sparkles.className = "mana-gain-sparkles";
  sparkles.setAttribute("aria-hidden", "true");
  manaValue.after(sparkles);
  const restingStyle = getComputedStyle(manaValue);
  const glow = manaValue.animate([
    { textShadow: "0 0 .14em #fff, 0 0 .38em #8fddff, 0 0 .65em #5aabff", color: "#f6fdff" },
    { textShadow: restingStyle.textShadow, color: restingStyle.color },
  ], { duration: 950, easing: "ease-out" });
  const clearSparkles = () => sparkles.remove();
  void glow.finished.then(clearSparkles, clearSparkles);
}

function commit(player: Player, move: Move, result = applyMove(session.state, player, move)) {
  if (!result.ok) {
    setMessage(result.reason);
    return false;
  }
  recordScorchCast(session.scorchCasts, result.state, session.turns.length);
  session = { ...session, state: result.state, turns: [...session.turns, { player, move }] };
  if (session.state.phase === "finished") session.viewOptions.zoomEnabled = false;
  const previousMana = view.mana;
  view = getPlayerView(session.state, "challenger");
  if (view.mana > previousMana) highlightManaGain();
  save();
  return true;
}

function scheduleOpponent(messageWritten?: Promise<unknown>) {
  window.clearTimeout(opponentTimer);
  if (view.phase !== "battle" || view.turn !== "rival") return;
  const pendingTurn = view;
  if (messageWritten && view.lastEvent?.type === "attack" && view.lastEvent.player === "challenger") {
    writingPlayerAttack = pendingTurn;
  }
  const statusReady = messageWritten?.then(() => {
    if (view !== pendingTurn) return;
    if (writingPlayerAttack === pendingTurn) {
      writingPlayerAttack = null;
      render();
    }
    if (!session.viewOptions.zoomEnabled && !reducedMotion.matches) {
      return new Promise<void>(resolve => window.setTimeout(resolve, OVERVIEW_STATUS_READ_MS));
    }
  });
  opponentTimer = window.setTimeout(async () => {
    await statusReady;
    if (view !== pendingTurn) return;
    await battlefieldCamera.waitForPan();
    if (view !== pendingTurn) return;
    if (await castMove("rival", computerMove(getPlayerView(session.state, "rival")))) {
      setMessage(describe(view.lastEvent));
      animateLastEvent();
      render();
    }
  }, reducedMotion.matches ? 160 : 900);
}

function animateLastEvent() {
  window.clearTimeout(animationTimer);
  animatedEvent = view.lastEvent;
  animationTimer = window.setTimeout(() => {
    animatedEvent = null;
    render();
  }, reducedMotion.matches ? 160 : 680);
}

function rivalFacingDirection(shape: DragonShape): Direction {
  // Direction describes how the body extends from the head. The U faces its opening.
  return shape === "u" ? "south" : "west";
}

function rotationFromRival(shape: DragonShape, direction: Direction) {
  const base = DIRECTIONS.indexOf(rivalFacingDirection(shape));
  return (DIRECTIONS.indexOf(direction) - base + DIRECTIONS.length) % DIRECTIONS.length;
}

function placementRotations(shape: DragonShape) {
  return shape === "straight" ? STRAIGHT_PLACEMENT_DIRECTIONS : DIRECTIONS;
}

function selectDragon(id: DragonId) {
  if (selected !== id) unplacedDirection = DEFAULT_PLACEMENT_DIRECTION;
  selected = id;
  hoverCell = null;
  setMessage(dragonName(id) + " selected.");
  render();
}

function changePlacement(placement: Placement, action: string) {
  if (summoningDragons.has(placement.dragon)) return;
  const firstPlacement = !view.placements.some(({ dragon }) => dragon === placement.dragon);
  if (commit("challenger", { type: "place", placement })) {
    hoverCell = null;
    setMessage(dragonName(placement.dragon) + (firstPlacement ? " summoned." : action));
    if (firstPlacement && !reducedMotion.matches) summonDragon(placement.dragon);
  }
  render();
}

async function castMove(player: Player, move: Move) {
  if (castingEvent) return false;
  const result = applyMove(session.state, player, move);
  const event = result.ok ? result.state.lastEvent : null;
  if (!event || reducedMotion.matches) return commit(player, move, result);

  const before = view;
  castingEvent = event;
  armed = null;
  hoverCell = null;
  render();
  if (player === "challenger" && event.type === "attack") await battlefieldCamera.waitForPan();
  if (view !== before) return false;

  const trajectories = event.type === "attack" && player === "challenger" ? await playerTrajectories(event) : [];
  if (view !== before) return false;
  await spellCasting.play(event, trajectories);
  if (view !== before) return false;
  castingDragonArt.replaceChildren();
  castingEvent = null;
  return commit(player, move, result);
}

async function playMove(move: Move) {
  if (!await castMove("challenger", move)) return;
  armed = null;
  hoverCell = null;
  const messageWritten = setMessage(describe(view.lastEvent));
  animateLastEvent();
  scheduleOpponent(messageWritten);
  render();
}

function chooseCell(side: Player, cell: Cell) {
  if (view.phase === "placement" && session.placementStarted && side === "challenger") {
    const index = cellKey(cell);
    const occupant = view.placements.find(placement => footprint(placement).some(part => cellKey(part) === index));
    const placement = selectedPlacement();
    if (occupant && (!selected || placement && (occupant.dragon !== selected || cellKey(placement.origin) === index))) {
      selectDragon(occupant.dragon);
    } else {
      const candidate = placementAt(cell);
      if (candidate) changePlacement(candidate, " moved.");
    }
  } else if (view.phase === "battle" && view.turn === "challenger" && side === "rival" && armed) {
    playMove({ type: armed, target: cell });
  }
}

function createBoard(board: HTMLElement, side: Player) {
  let cursor = 0;
  const canPreview = () => side === "challenger"
    ? view.phase === "placement" && session.placementStarted : armed !== null;
  board.style.setProperty("--board-size", String(BOARD_SIZE));
  const buttons = BOARD_CELLS.map((cell, index) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cell";
    const mark = document.createElement("span");
    mark.className = "cell-mark";
    mark.setAttribute("aria-hidden", "true");
    button.append(mark);
    button.addEventListener("click", () => chooseCell(side, cell));
    button.addEventListener("pointerenter", event => {
      if (event.pointerType === "mouse" && canPreview()) {
        hoverCell = cell;
        renderBoards();
      }
    });
    button.addEventListener("focus", () => {
      cursor = index;
      if (canPreview()) hoverCell = cell;
      renderBoards();
    });
    return button;
  });
  board.replaceChildren(...buttons);
  board.addEventListener("pointerleave", () => {
    if (canPreview()) {
      hoverCell = null;
      renderBoards();
    }
  });
  board.addEventListener("focusout", event => {
    if (canPreview() && !board.contains(event.relatedTarget as Node | null)) {
      hoverCell = null;
      renderBoards();
    }
  });
  board.addEventListener("keydown", event => {
    const offset = arrows[event.key];
    if (!offset) return;
    const { row, column } = BOARD_CELLS[cursor];
    const next = { row: row + offset.row, column: column + offset.column };
    event.preventDefault();
    if (isBoardCell(next)) buttons[cellKey(next)].focus({ preventScroll: true });
  });
  return { buttons, current: () => cursor };
}

const own = createBoard(ownBoard, "challenger");
const rival = createBoard(rivalBoard, "rival");

function addBoardArt(board: HTMLElement, className: string) {
  const layer = document.createElement("div");
  layer.className = className;
  layer.setAttribute("aria-hidden", "true");
  board.append(layer);
  return layer;
}

const paintOwnScorches = createScorchLayer(ownBoard);
const paintRivalScorches = createScorchLayer(rivalBoard);

function battleArtSeed() {
  return view.placements.reduce((seed, placement) => {
    const key = cellKey(placement.origin) + 1 + BOARD_SIZE ** 2 * DIRECTIONS.indexOf(placement.direction);
    return Math.imul(seed ^ key, 16777619);
  }, 2166136261);
}

function lightningStrikes(casts: readonly ScorchCast[]) {
  return casts.filter(({ spell }) => spell === "firebolt")
    .flatMap(({ groundCells, index }) => groundCells.map(cell => ({ cell, cast: index })));
}

function positionRotateButton() {
  const placement = selectedPlacement();
  if (rotate.hidden || !placement) return;

  const cells = footprint(placement).map(cell => own.buttons[cellKey(cell)].getBoundingClientRect());
  const field = orbCradle.getBoundingClientRect();
  const scale = field.width / orbCradle.clientWidth;
  if (!scale) return;
  const center = (Math.min(...cells.map(cell => cell.left)) + Math.max(...cells.map(cell => cell.right))) / 2;
  rotate.style.left = (center - field.left) / scale + "px";
  rotate.style.top = (Math.max(...cells.map(cell => cell.bottom)) - field.top) / scale + 5 + "px";
}

function fitKeepStage() {
  if (!keepViewport.clientWidth || !keepViewport.clientHeight) return;
  const scale = Math.min(keepViewport.clientWidth / keepStage.offsetWidth, keepViewport.clientHeight / keepStage.offsetHeight);
  keepStage.style.setProperty("--stage-scale", String(scale));
  positionRotateButton();
}

fitKeepStage();
new ResizeObserver(fitKeepStage).observe(keepViewport);
new ResizeObserver(positionRotateButton).observe(orb);
orb.addEventListener("transitionend", event => {
  if (event.target === orb.querySelector(".battlefield-scene")) positionRotateButton();
});

type DragonSprite = { source: string; west?: string } | { views: Record<Direction, string> };
const dragonArt: Record<DragonId, Partial<Record<DragonShape, DragonSprite>>> = {
  thorn: {
    straight: {
      views: {
        east: "thornwing-side",
        south: "thornwing-away",
        west: "thornwing-side",
        north: "thornwing-toward",
      },
    },
  },
  elderwyrm: {
    bent: { source: "elderwyrm-bent", west: "elderwyrm-bent-right" },
    straight: { source: "elderwyrm-straight" },
  },
  embercrest: {
    straight: { source: "embercrest-straight" },
    bent: { source: "embercrest-bent", west: "embercrest-bent-right" },
  },
  duskfang: { square: { source: "duskfang", west: "duskfang-right" } },
  frostscale: { u: { source: "frostscale-v2" } },
};
const ownDragonArt = addBoardArt(ownBoard, "dragon-art-layer");
const rivalDragonArt = addBoardArt(rivalBoard, "dragon-art-layer");
const castingDragonArt = addBoardArt(ownBoard, "dragon-art-layer casting-dragon-art");
let paintedBattlefield: PlayerView | undefined;
let paintedOwnMist = false;

orb.addEventListener("click", event => {
  if (!event.detail || view.phase !== "placement" || !session.placementStarted) return;
  const point = battlefieldCamera.ownBoardPoint(event.clientX, event.clientY);
  if (!point) return;
  const dragon = dragonAt(ownDragonArt, point, BOARD_SIZE);
  if (!dragon) return;
  event.stopPropagation();
  selectDragon(dragon as DragonId);
}, { capture: true });

function dragonSpriteSource(art: DragonSprite, direction: Direction) {
  const filename = "source" in art ? (direction === "west" ? art.west ?? art.source : art.source) : art.views[direction];
  return new URL("./assets/" + filename + ".webp", import.meta.url).href;
}

const cardViews = DRAGON_ROSTER.map(dragon => {
  const card = document.createElement("button");
  card.type = "button";
  card.className = "dragon-card " + dragon.id;
  card.value = dragon.id;
  card.setAttribute("aria-label", dragon.name);
  const portrait = document.createElement("img");
  portrait.className = "dragon-card-portrait";
  portrait.alt = "";
  portrait.draggable = false;
  portrait.src = dragon.id === "thorn"
    ? new URL("./assets/thornwing-coppercrest-portrait.png", import.meta.url).href
    : dragon.id === "elderwyrm"
    ? elderwyrmPortrait
    : dragonSpriteSource(dragonArt[dragon.id][dragon.shape]!, rivalFacingDirection(dragon.shape));
  portrait.toggleAttribute("data-mirrored", dragon.id === "embercrest");
  const name = document.createElement("strong");
  name.textContent = dragon.name;
  const shape = document.createElement("span");
  shape.className = "dragon-card-shape";
  shape.setAttribute("aria-hidden", "true");
  const placed = document.createElement("span");
  placed.className = "dragon-card-placed";
  placed.setAttribute("aria-hidden", "true");
  placed.textContent = "✓";
  card.append(portrait, name, shape, placed);
  card.addEventListener("click", event => {
    selectDragon(dragon.id);
    if (event.detail === 0) own.buttons[own.current()].focus({ preventScroll: true });
  });
  dragonCards.append(card);
  let orientation: Direction | undefined;
  return { id: dragon.id, portrait, update(isPlaced: boolean, isSelected: boolean, direction: Direction) {
    card.setAttribute("aria-pressed", String(isSelected));
    card.setAttribute("aria-label", dragon.name + ", " + dragon.length + "-cell " + dragon.shape + (isPlaced ? ", placed" : ""));
    card.toggleAttribute("data-placed", isPlaced);
    if (orientation === direction) return;
    orientation = direction;
    if (dragon.id === "frostscale") {
      const angle = DIRECTIONS.indexOf(direction) * 90;
      portrait.style.rotate = angle + "deg";
      portrait.toggleAttribute("data-quarter-turn", angle % 180 !== 0);
    }
    const cells = footprint({ dragon: dragon.id, shape: dragon.shape, origin: { row: 0, column: 0 }, direction });
    const row = Math.min(...cells.map(cell => cell.row));
    const column = Math.min(...cells.map(cell => cell.column));
    shape.replaceChildren(...cells.map((cell, index) => {
      const tile = document.createElement("i");
      tile.style.gridArea = (1 + cell.row - row) + " / " + (1 + cell.column - column);
      tile.classList.toggle("dragon-card-head", index === 0);
      return tile;
    }));
  } };
});

function summonDragon(id: DragonId) {
  const portrait = cardViews.find(card => card.id === id)!.portrait;
  const flight = portrait.cloneNode() as HTMLImageElement;
  flight.className = "dragon-card-flight";
  flight.setAttribute("aria-hidden", "true");
  summoningDragons.add(id);
  keepStage.append(flight);

  const start = performance.now();
  function fly(now: number) {
    // Recompute the landing point so it follows the board during zoom or resize.
    const sprite = ownDragonArt.querySelector<HTMLElement>(`[data-dragon="${id}"]`);
    if (!flight.isConnected) return;
    if (!sprite) {
      flight.remove();
      summoningDragons.delete(id);
      render();
      return;
    }
    const progress = Math.min(1, (now - start) / 760);
    const path = 1 - (1 - progress) ** 2;
    const stage = keepStage.getBoundingClientRect();
    const scale = stage.width / keepStage.offsetWidth;
    const from = portrait.getBoundingClientRect();
    const to = sprite.getBoundingClientRect();
    flight.style.left = ((from.left + from.width / 2) * (1 - path) + (to.left + to.width / 2) * path - stage.left) / scale + "px";
    flight.style.top = ((from.top + from.height / 2) * (1 - path) + (to.top + to.height / 2) * path - stage.top) / scale -
      Math.sin(Math.PI * progress) * 72 + "px";
    flight.style.opacity = String(Math.min(1, (1 - progress) * 7));
    flight.style.scale = String(1 + Math.sin(Math.PI * progress) * .5);
    if (progress < 1) {
      requestAnimationFrame(fly);
      return;
    }
    flight.remove();
    summoningDragons.delete(id);
    sprite.removeAttribute("data-summoning");
    sprite.classList.add("summoned-dragon");
    render();
  }
  requestAnimationFrame(fly);
}

async function playerTrajectories(event: Extract<BattleEvent, { type: "attack" }>) {
  const wounded = new Set(view.incoming.filter(({ impact }) => impact === "hit" || impact === "kill")
    .map(({ cell }) => cellKey(cell)));
  const living = view.placements.filter(dragon => footprint(dragon).some(cell => !wounded.has(cellKey(cell))));
  if (!living.length) return [];
  const casters = event.spell === "dragonFury" ? living : [living[Math.floor(Math.random() * living.length)]];
  const casterArt = session.viewOptions.territoryRevealed ? ownDragonArt : castingDragonArt;
  if (casterArt === castingDragonArt) renderDragonArt(casterArt, casters, view.incoming, battleArtSeed());
  const center = (cells: Cell[]) => {
    const points = cells.map(({ row, column }) => battlefieldCamera.groundPoint("rival", row + .5, column + .5));
    return {
      x: points.reduce((sum, point) => sum + point.x, 0) / points.length,
      y: points.reduce((sum, point) => sum + point.y, 0) / points.length,
    };
  };
  const span = event.spell === "verticalBlast" || event.spell === "horizontalBlast"
    ? { first: center(event.cells.slice(0, 1)), last: center(event.cells.slice(-1)) } : undefined;
  return Promise.all(casters.map(async ({ dragon, origin }, index) => {
    const sprite = casterArt.querySelector<HTMLImageElement>(`[data-dragon="${dragon}"]`);
    const thornwing = sprite?.classList.contains("thornwing-sprite") ?? false;
    const elderwyrm = sprite?.classList.contains("elderwyrm-sprite") ?? false;
    if (sprite && thornwing) await thornwingMotion.prepare(sprite);
    if (sprite && elderwyrm) await elderwyrmMotion.prepare(sprite);
    const reared = sprite ? elderwyrmMotion.muzzle(sprite) ?? thornwingMotion.muzzle(sprite) : undefined;
    const row = reared?.row ?? (sprite?.dataset.mouthY === undefined ? origin.row + .18 : Number(sprite.dataset.mouthY));
    const column = reared?.column ?? (sprite?.dataset.mouthX === undefined ? origin.column + .5 : Number(sprite.dataset.mouthX));
    return {
      from: battlefieldCamera.groundPoint("own", row, column),
      to: center(event.blasts?.[index] ?? event.cells),
      span,
      mouthLightning: (thornwing || elderwyrm) && event.spell === "firebolt",
      castMotion: sprite && elderwyrm ? (delay: number, color: string) => elderwyrmMotion.cast(sprite, delay, color)
        : sprite && thornwing ? (delay: number) => thornwingMotion.cast(sprite, delay) : undefined,
    };
  }));
}

function renderDragonArt(layer: HTMLElement, placements: Placement[], reveals: PlayerView["incoming"], seed: number, concealed = false) {
  const cellPercent = 100 / BOARD_SIZE;
  let thornwingShadow: HTMLElement | undefined;
  const impacts = new Map(reveals.map(({ cell, impact }) => [cellKey(cell), impact]));
  const event = animatedEvent;
  const attacking = event?.type === "attack" && (event.player === "rival" ? layer === ownDragonArt : layer === rivalDragonArt);
  const freshWounds = new Set(attacking ? event.revealed
    .filter(({ impact }) => impact === "hit" || impact === "kill").map(({ cell }) => cellKey(cell)) : []);
  const backToFront = placements.map(placement => {
    const cells = footprint(placement);
    return { placement, cells, frontRow: Math.max(...cells.map(cell => cell.row)) };
  }).sort((a, b) => a.frontRow - b.frontRow);
  const artwork = backToFront.flatMap<Node>(({ placement, cells }) => {
    const wounds = cells.filter(cell => {
      const impact = impacts.get(cellKey(cell));
      return impact === "hit" || impact === "kill";
    });
    if (concealed && !wounds.length) return [];
    const fallen = wounds.length === cells.length;
    const defaultShape = DRAGON_ROSTER.find(dragon => dragon.id === placement.dragon)?.shape;
    const fallenSuffix = defaultShape === placement.shape ? "-fallen" : "-fallen-" + placement.shape;
    const art: DragonSprite | undefined = fallen ? { source: placement.dragon + fallenSuffix }
      : dragonArt[placement.dragon][placement.shape];
    if (!art) return [];
    const damage = !wounds.length ? undefined : fallen ? "fallen"
      : cellKey(wounds[0]) === cellKey(cells[0]) ? "chest" : "tail";
    const damaged = layer !== rivalDragonArt && damage ? thornwingBattlePose(placement, damage) : undefined;
    const basiliskMask = elderwyrmWoundMask(cells, wounds);
    const basilisk = layer !== rivalDragonArt ? elderwyrmPose(placement, basiliskMask) : undefined;
    const standing: ReturnType<typeof standingDragon> = basilisk ?? damaged ?? (fallen ? undefined : standingDragon(placement, layer !== rivalDragonArt));

    const rows = cells.map(cell => cell.row);
    const columns = cells.map(cell => cell.column);
    const top = Math.min(...rows);
    const left = Math.min(...columns);
    const width = Math.max(...columns) - left + 1;
    const height = Math.max(...rows) - top + 1;
    const sprite = document.createElement("img");
    const west = placement.direction === "west";
    const alternate = "source" in art && west ? art.west : undefined;
    sprite.src = standing?.source ?? dragonSpriteSource(art, placement.direction);
    sprite.alt = "";
    sprite.dataset.dragon = placement.dragon;
    sprite.toggleAttribute("data-summoning", layer === ownDragonArt && summoningDragons.has(placement.dragon));
    sprite.classList.toggle("fallen-dragon", fallen);
    sprite.classList.toggle("fallen-coppercrest", fallen && placement.dragon === "thorn" && Boolean(damaged));
    const flinching = wounds.some(cell => freshWounds.has(cellKey(cell)));
    sprite.classList.toggle("living-dragon", !fallen && layer === ownDragonArt);
    if (!fallen) sprite.style.setProperty("--dragon-idle-offset", -(DRAGON_ROSTER.findIndex(({ id }) => id === placement.dragon) * .81) + "s");
    sprite.classList.toggle("dragon-wound-flinch", flinching);
    const mirror = !standing && placement.shape === "straight" && west;
    const angle = !standing && "source" in art && !alternate && !mirror ? DIRECTIONS.indexOf(placement.direction) * 90 : 0;
    const quarterTurn = angle % 180 !== 0;
    // Angled views rise above the head and body cells while their feet stay grounded.
    const rise = standing ? .85 : "views" in art ? .55 : 0;
    const centerColumn = left + width / 2 + (standing?.columnOffset ?? 0);
    const pose: DragonPose = {
      x: centerColumn,
      y: top + (height - rise) / 2,
      width: quarterTurn ? height : width,
      height: quarterTurn ? width : height + rise,
      angle,
      mirror,
    };
    if (standing?.bounds) {
      const [x, y, spriteWidth, spriteHeight] = standing.bounds;
      pose.x = centerColumn + x + spriteWidth / 2;
      pose.y = top + height / 2 + y + spriteHeight / 2;
      pose.width = spriteWidth;
      pose.height = spriteHeight;
    }
    sprite.style.left = pose.x * cellPercent + "%";
    sprite.style.top = pose.y * cellPercent + "%";
    sprite.style.width = pose.width * cellPercent + "%";
    sprite.style.height = pose.height * cellPercent + "%";
    if (standing?.clipPath) sprite.style.setProperty("--thornwing-body-clip", standing.clipPath);
    if (standing && !fallen) {
      const [mouthX, mouthY] = standing.mouth;
      sprite.dataset.mouthX = String(pose.x + (mouthX - .5) * pose.width);
      sprite.dataset.mouthY = String(pose.y + (mouthY - .5) * pose.height);
    }
    if (angle) sprite.style.rotate = angle + "deg";
    if (mirror) sprite.style.scale = "-1 1";

    const paintedWound = Boolean(damaged || basilisk);
    const woundLayer = wounds.length && !fallen && (concealed || !paintedWound)
      ? createDragonWounds(placement.dragon, sprite, pose, wounds, seed, {
        revealSprite: concealed,
        paintedWound,
      })
      : undefined;
    if (basilisk && !fallen && !concealed) {
      sprite.classList.add("elderwyrm-sprite");
      const effects = elderwyrmMotion.register(sprite, { row: top + height / 2, column: centerColumn }, basiliskMask);
      return [sprite, ...effects];
    }
    if (!fallen && standing?.animated && (placement.direction === "west" || placement.direction === "north")) {
      sprite.classList.add("thornwing-sprite");
      const center = { row: top + height / 2, column: centerColumn };
      thornwingMotion.register(sprite, placement.direction, center, damaged && damage !== "fallen" ? damage : undefined, woundLayer);
      if (layer === ownDragonArt && !concealed) {
        thornwingShadow = document.createElement("span");
        thornwingShadow.className = "thornwing-ground-shadow";
        thornwingShadow.dataset.direction = placement.direction;
        thornwingShadow.setAttribute("aria-hidden", "true");
        thornwingShadow.style.left = center.column * cellPercent + "%";
        thornwingShadow.style.top = center.row * cellPercent + "%";
        thornwingShadow.style.width = thornwingShadow.style.height = 4 * cellPercent + "%";
      }
    }
    if (!woundLayer) {
      const smoke = fallen && standing?.smoke ? createFallenDragonSmoke(pose, standing.smoke) : [];
      return [sprite, ...smoke];
    }
    woundLayer.classList.toggle("dragon-wound-flinch", flinching);
    return concealed ? [woundLayer] : [sprite, woundLayer];
  });
  if (thornwingShadow) artwork.unshift(thornwingShadow);
  layer.replaceChildren(...artwork);
}

function renderBattlefieldArt(ownMist: boolean) {
  const battlefieldChanged = paintedBattlefield !== view;
  if (!battlefieldChanged && paintedOwnMist === ownMist) return;
  const seed = battleArtSeed();
  renderDragonArt(ownDragonArt, view.placements, view.incoming, seed, ownMist);
  thornwingMotion.watch(view.phase === "battle" && !ownMist
    ? ownDragonArt.querySelector<HTMLImageElement>("img.thornwing-sprite") ?? undefined : undefined);
  elderwyrmMotion.watch(view.phase === "battle" && !ownMist
    ? ownDragonArt.querySelector<HTMLImageElement>("img.elderwyrm-sprite") ?? undefined : undefined);
  paintedOwnMist = ownMist;
  if (!battlefieldChanged) return;
  paintedBattlefield = view;
  // The local renderer has both boards. Its opponent art is clipped to public attack results.
  const opponentPlacements = Object.values(session.state.sides.rival.placements);
  battlefieldCamera.placeTrees({ own: view.placements.flatMap(footprint), rival: opponentPlacements.flatMap(footprint) });
  battlefieldCamera.revealCells("own", view.incoming.map(({ cell }) => cell));
  battlefieldCamera.revealCells("rival", view.outgoing.map(({ cell }) => cell));
  battlefieldCamera.placeLightning("own", lightningStrikes(session.scorchCasts.rival), seed);
  battlefieldCamera.placeLightning("rival", lightningStrikes(session.scorchCasts.challenger), seed ^ 0x3729);
  paintOwnScorches(session.scorchCasts.rival, seed);
  paintRivalScorches(session.scorchCasts.challenger, seed ^ 0x3729);
  battlefieldCamera.placeManaEffects("own", view.incoming.filter(({ impact }) => impact === "mana").map(({ cell }) => cell));
  battlefieldCamera.placeManaEffects("rival", view.outgoing.filter(({ impact }) => impact === "mana").map(({ cell }) => cell));
  renderDragonArt(rivalDragonArt, opponentPlacements, view.outgoing, seed ^ 0x3729, true);
}

type SpellChoice = AttackSpell | "meditate";
const spellDetails: Record<SpellChoice, { rune: string; description: string }> = {
  meditate: { rune: "ᛟ", description: "Pass your turn without attacking or spending mana. You gain " +
    MANA_PER_OPPONENT_MOVE + " mana after your opponent acts." },
  firebolt: { rune: "ᛋ", description: "Strike one unrevealed cell of your choice in your opponent’s territory." },
  explode: { rune: "ᚲ", description: "Blast a 2 × 2 area around the chosen cell. If you target the bottom or right edge, the blast extends inward to stay on the board." },
  verticalBlast: { rune: "ᚺ", description: "Strike a column in your opponent’s territory that still has an unrevealed cell." },
  horizontalBlast: { rune: "ᛁ", description: "Strike a row in your opponent’s territory that still has an unrevealed cell." },
  dragonFury: { rune: "ᛞ", description: "Cast immediately. Each of your surviving dragons blasts a random 2 × 2 area in your opponent’s territory." },
};
const spellButtons = (Object.keys(spellDetails) as SpellChoice[]).map(spell => {
  const details = spellDetails[spell];
  const { name, cost } = spell === "meditate" ? { name: "Meditate", cost: 0 } : ATTACK_SPELLS[spell];
  const manaCost = cost + " mana";
  const slot = document.createElement("div");
  slot.className = "spell-slot";
  const button = document.createElement("button");
  button.type = "button";
  button.id = spell;
  button.className = "spell";
  button.setAttribute("aria-label", name + ", " + manaCost);

  const mana = document.createElement("span");
  mana.className = "spell-mana";
  mana.textContent = spell === "meditate" ? "+" + MANA_PER_OPPONENT_MOVE : String(cost);
  mana.setAttribute("aria-hidden", "true");
  const icon = document.createElement("span");
  icon.className = "spell-icon";
  icon.setAttribute("aria-hidden", "true");
  const rune = document.createElement("span");
  rune.className = "spell-rune";
  rune.textContent = details.rune;
  rune.setAttribute("aria-hidden", "true");
  const label = document.createElement("strong");
  label.className = "spell-name";
  const [firstWord, ...remainingWords] = name.split(" ");
  label.textContent = firstWord;
  if (remainingWords.length) label.append(document.createElement("br"), remainingWords.join(" "));
  button.append(mana, icon, label, rune);
  button.addEventListener("click", event => {
    if (event.detail > 0) slot.dataset.tooltipClicked = "true";
    else slot.dataset.tooltipDismissed = "true";
    if (spell === "meditate") playMove({ type: spell });
    else selectSpell(spell);
  });

  const tooltip = document.createElement("span");
  tooltip.className = "spell-tooltip";
  tooltip.id = spell + "-tooltip";
  tooltip.setAttribute("role", "tooltip");
  const tooltipCost = document.createElement("strong");
  tooltipCost.textContent = manaCost;
  tooltip.append(tooltipCost, document.createElement("br"), details.description);
  button.setAttribute("aria-describedby", tooltip.id);
  slot.append(button, tooltip);
  spellDeck.append(slot);

  const resetTooltip = () => { delete slot.dataset.tooltipDismissed; };
  slot.addEventListener("pointerenter", () => {
    delete slot.dataset.tooltipClicked;
    resetTooltip();
  });
  slot.addEventListener("focusin", resetTooltip);
  return { spell, button, cost };
});

document.addEventListener("keydown", event => {
  if (event.key !== "Escape" || spellDeck.hidden) return;
  for (const slot of spellDeck.querySelectorAll<HTMLElement>(".spell-slot:hover, .spell-slot:has(:focus-visible)")) {
    slot.dataset.tooltipDismissed = "true";
  }
});

function selectSpell(spell: AttackSpell) {
  if (spell === "dragonFury") {
    void playMove({ type: spell, seed: crypto.getRandomValues(new Uint32Array(1))[0] });
    return;
  }
  armed = armed === spell ? null : spell;
  hoverCell = null;
  setMessage(armed === "firebolt" ? "Select an unrevealed cell."
    : armed ? "Select a cell to cast " + ATTACK_SPELLS[armed].name + "." : describe(view.lastEvent));
  render();
  if (armed) rival.buttons.find(button => !button.hasAttribute("aria-disabled"))?.focus({ preventScroll: true });
}

function renderBoards() {
  const placing = view.phase === "placement" && session.placementStarted;
  const targeting = armed !== null && !castingEvent && view.phase === "battle" && view.turn === "challenger";
  ownBoard.classList.toggle("show-grid", placing);
  rivalBoard.classList.toggle("show-grid", targeting);
  ownBoard.classList.toggle("active-board", placing);
  rivalBoard.classList.toggle("active-board", targeting);
  const occupied = new Map(view.placements.flatMap(placement =>
    footprint(placement).map((cell, index) => [cellKey(cell), { ...placement, head: index === 0 }] as const),
  ));
  const incoming = new Map(view.incoming.map(({ cell, impact }) => [cellKey(cell), impact]));
  const outgoing = new Map(view.outgoing.map(({ cell, impact }) => [cellKey(cell), impact]));
  const targetKey = armed === "verticalBlast" ? ({ column }: Cell) => column
    : armed === "horizontalBlast" ? ({ row }: Cell) => row : cellKey;
  const openTargets = targeting && armed !== "explode"
    ? new Set(BOARD_CELLS.filter(cell => !outgoing.has(cellKey(cell))).map(targetKey))
    : null;
  const placement = placing ? selectedPlacement() : undefined;
  const hovered = placing && hoverCell ? occupied.get(cellKey(hoverCell)) : undefined;
  const hoverDragon = (!selected || placement) && hovered?.dragon !== selected ? hovered?.dragon : undefined;
  const isOrigin = placement && hoverCell && cellKey(hoverCell) === cellKey(placement.origin);
  const candidate = placing && hoverCell && !isOrigin && !hoverDragon ? placementAt(hoverCell) : undefined;
  const ghost = new Set(candidate ? footprint(candidate).filter(isBoardCell).map(cellKey) : []);
  const invalid = candidate && placementIssue(view.placements, candidate);
  const aim = new Set(targeting && armed && hoverCell && (!openTargets || openTargets.has(targetKey(hoverCell)))
    ? spellFootprint(armed, hoverCell).map(cellKey) : []);
  const flash = animatedEvent?.type === "attack" ? animatedEvent : null;
  const flashing = new Set(flash?.cells.map(cellKey));
  const burning = new Set<number>();
  if (flash?.kills) {
    const lastKills = new Set(flash.revealed.filter(({ impact }) => impact === "kill").map(({ cell }) => cellKey(cell)));
    const victim = flash.player === "challenger" ? "rival" : "challenger";
    for (const dragon of Object.values(session.state.sides[victim].placements)) {
      const cells = footprint(dragon).map(cellKey);
      if (cells.some(key => lastKills.has(key))) cells.forEach(key => burning.add(key));
    }
  }

  for (const [index, cell] of BOARD_CELLS.entries()) {
    const dragon = occupied.get(index);
    const hasArt = dragon && dragonArt[dragon.dragon][dragon.shape];
    const ownHit = incoming.get(index);
    const rivalHit = outgoing.get(index);
    const effect = burning.has(index) ? "burst kill-burst" : flashing.has(index) ? "burst " + flash?.spell : "";
    const a = own.buttons[index];
    const b = rival.buttons[index];
    a.disabled = !placing;
    b.disabled = !targeting;
    a.tabIndex = placing && own.current() === index ? 0 : -1;
    b.tabIndex = targeting && rival.current() === index ? 0 : -1;
    a.className = [
      "cell", dragon ? "occupied " + dragon.dragon : "", hasArt ? "dragon-art-cell" : "",
      dragon && dragon.dragon === placement?.dragon ? "selected-dragon" : "",
      dragon && dragon.dragon === hoverDragon ? "hovered-dragon" : "",
      dragon?.head && !hasArt ? "dragon-head " + DIRECTIONS[rotationFromRival(dragon.shape, dragon.direction)] : "",
      ownHit ?? "", ghost.has(index) ? (invalid ? "invalid-ghost" : "ghost") : "",
      flash?.player === "rival" ? effect : "",
    ].filter(Boolean).join(" ");
    b.className = ["cell", rivalHit ?? "", aim.has(index) ? "target-preview" : "",
      flash?.player === "challenger" ? effect : ""]
      .filter(Boolean).join(" ");
    a.setAttribute("aria-label", [cellName(cell), dragon && dragonName(dragon.dragon), ownHit === "mana" ? "mana released" : ownHit].filter(Boolean).join(", "));
    b.setAttribute("aria-label", [cellName(cell), rivalHit === "mana" ? "mana released" : rivalHit ?? "unrevealed"].join(", "));
    if (openTargets && !openTargets.has(targetKey(cell))) b.setAttribute("aria-disabled", "true");
    else b.removeAttribute("aria-disabled");
  }
}

function render() {
  const { territoryRevealed, zoomEnabled } = session.viewOptions;
  const placing = view.phase === "placement";
  const finished = view.phase === "finished";
  const yourTurn = view.phase === "battle" && view.turn === "challenger";
  const rivalTurn = view.phase === "battle" && view.turn === "rival";
  const placement = placing ? selectedPlacement() : undefined;
  keepStage.toggleAttribute("data-placement", placing);
  element("game-layout").dataset.phase = placing ? "placement" : "battle";
  const canBegin = placing && view.placements.length === DRAGON_ROSTER.length && summoningDragons.size === 0;
  begin.hidden = !placing;
  begin.disabled = !canBegin;
  dragonDeck.hidden = !placing;
  spellDeck.hidden = placing;
  element("duel-view-controls").hidden = placing;
  revealTerritory.setAttribute("aria-checked", String(territoryRevealed));
  battleZoom.setAttribute("aria-checked", String(zoomEnabled));
  const ownMist = !placing && !territoryRevealed;
  battlefieldCamera.showMist("own", ownMist);
  battlefieldCamera.showMist("rival", !placing);
  let camera: "both" | "own" | "rival" = "both";
  if (placing && placementFocused) camera = "own";
  else if (zoomEnabled && finished) camera = view.winner === "challenger" ? "rival" : "own";
  else if (zoomEnabled && view.phase === "battle" && !(castingEvent?.type === "attack" && castingEvent.player === "challenger")) {
    const openingTurn = view.turn === "challenger" && view.lastEvent === null;
    const playerAttack = writingPlayerAttack === view ||
      (animatedEvent?.type === "attack" && animatedEvent.player === "challenger");
    camera = openingTurn || armed || playerAttack ? "rival" : "own";
  }
  battlefieldCamera.show(camera);
  element("player-dueler").classList.toggle("dueler--active", yourTurn);
  element("rival-dueler").classList.toggle("dueler--active", rivalTurn);
  const turnStatus = element("turn-status");
  const turnAnnouncement = yourTurn && !mistArriving ? "Your turn." : rivalTurn ? "Your opponent’s turn." : "";
  if (turnStatus.textContent !== turnAnnouncement) turnStatus.textContent = turnAnnouncement;
  if (finished) setMessage((view.winner === "challenger" ? "Victory. " : "Defeat. ") + describe(view.lastEvent));
  element("own-count").textContent = placing ? view.placements.length + "/" + DRAGON_ROSTER.length
    : String(DRAGON_ROSTER.length - view.ownLosses);
  element("own-count-label").textContent = placing ? "Placed" : "Dragons left";
  element("rival-name").textContent = session.opponentName;
  element("rival-count").textContent = placing ? DRAGON_ROSTER.length + "/" + DRAGON_ROSTER.length
    : String(DRAGON_ROSTER.length - view.rivalLosses);
  element("rival-count-label").textContent = placing ? "Placed" : "Dragons left";

  if (placing) {
    for (const card of cardViews) {
      const onBoard = view.placements.find(({ dragon }) => dragon === card.id);
      const active = card.id === selected;
      card.update(!!onBoard, active, onBoard?.direction ?? (active ? unplacedDirection : DEFAULT_PLACEMENT_DIRECTION));
    }
  }
  rotateCard.hidden = !placing || !selected || !!placement;
  if (!rotateCard.hidden) rotateCard.setAttribute("aria-label", "Rotate " + dragonName(selected!));
  rotate.hidden = !placement || summoningDragons.has(placement.dragon);
  if (placement) rotate.setAttribute("aria-label", "Rotate " + dragonName(placement.dragon));
  positionRotateButton();
  forfeit.disabled = mistArriving;
  revealTerritory.disabled = mistArriving || !!castingEvent;
  battleZoom.disabled = mistArriving || !!castingEvent;
  for (const { spell, button, cost } of spellButtons) {
    button.disabled = !yourTurn || mistArriving || !!castingEvent || (zoomEnabled && animatedEvent?.player === "rival") || view.mana < cost;
    if (spell !== "meditate" && spell !== "dragonFury") button.setAttribute("aria-pressed", String(armed === spell));
  }
  manaValue.textContent = String(view.mana);
  const potion = element("mana-potion");
  const fill = Math.min(1, Math.max(0, view.mana / 80));
  potion.style.setProperty("--mana-fill", String(fill));
  potion.style.setProperty("--mana-surface-width", String(Math.sin(Math.PI * (.12 + fill * .74))));
  potion.toggleAttribute("data-empty", fill === 0);
  potion.toggleAttribute("data-full", fill === 1);
  renderBattlefieldArt(ownMist);
  renderBoards();
}

function showHome() {
  window.clearTimeout(placementFocusTimer);
  placementFocused = false;
  summoningDragons.clear();
  for (const flight of keepStage.querySelectorAll(".dragon-card-flight")) flight.remove();
  keepStage.setAttribute("data-home", "");
  gameInterface.inert = true;
  throneRoom.hidden = false;
  startDuel.focus({ preventScroll: true });
}

function focusPlacementAfterOverview() {
  placementFocusTimer = window.setTimeout(() => {
    if (view.phase !== "placement") return;
    placementFocused = true;
    render();
  }, PLACEMENT_OVERVIEW_MS);
}

startDuel.addEventListener("click", async () => {
  if (startDuel.disabled) return;
  startDuel.disabled = true;
  session = startPlacementSession(session);
  view = getPlayerView(session.state, "challenger");
  save();
  keepStage.removeAttribute("data-home");
  render();
  if (!reducedMotion.matches) {
    keepStage.setAttribute("data-summoning", "");
    throneRoom.classList.add("is-summoning");
    await Promise.allSettled(throneRoom.getAnimations().map(animation => animation.finished));
  }
  throneRoom.hidden = true;
  throneRoom.classList.remove("is-summoning");
  keepStage.removeAttribute("data-summoning");
  startDuel.disabled = false;
  gameInterface.inert = false;
  setMessage(placementPrompt);
  focusPlacementAfterOverview();
  dragonCards.querySelector("button")?.focus({ preventScroll: true });
});
rotateCard.addEventListener("click", () => {
  if (view.phase !== "placement" || !selected || selectedPlacement()) return;
  const dragon = DRAGON_ROSTER.find(({ id }) => id === selected);
  if (!dragon) return;
  const directions = placementRotations(dragon.shape);
  unplacedDirection = directions[(directions.indexOf(unplacedDirection) + 1) % directions.length];
  render();
});
rotate.addEventListener("click", () => {
  const placement = selectedPlacement();
  if (!placement) return;

  const directions = placementRotations(placement.shape);
  const current = directions.indexOf(placement.direction);
  for (const direction of [...directions.slice(current + 1), ...directions.slice(0, Math.max(0, current))]) {
    const candidate = { ...placement, direction };
    if (placementIssue(view.placements, candidate)) continue;
    changePlacement(candidate, " rotated.");
    return;
  }
  setMessage("Move " + dragonName(placement.dragon) + " to give it room to rotate.");
});
begin.addEventListener("click", async () => {
  if (!commit("challenger", { type: "ready" })) return;
  selected = null;
  hoverCell = null;
  mistArriving = !reducedMotion.matches;
  orb.classList.toggle("mist-arriving", mistArriving);
  render();
  if (mistArriving) {
    const mist = [...orb.querySelectorAll<HTMLElement>(".territory-shadow")];
    await Promise.allSettled(mist.flatMap(layer => layer.getAnimations()
      .filter(animation => animation instanceof CSSAnimation && animation.animationName === "territory-mist-arrival")
      .map(animation => animation.finished)));
    mistArriving = false;
    orb.classList.remove("mist-arriving");
    render();
  }
  setMessage("All dragons are in place. You cast first.");
  element("firebolt").focus({ preventScroll: true });
});
revealTerritory.addEventListener("click", () => {
  session.viewOptions.territoryRevealed = !session.viewOptions.territoryRevealed;
  save();
  render();
});
battleZoom.addEventListener("click", () => {
  session.viewOptions.zoomEnabled = !session.viewOptions.zoomEnabled;
  save();
  render();
});
forfeit.addEventListener("click", () => {
  confirmHome.returnValue = "";
  confirmHome.showModal();
});
confirmHome.addEventListener("close", () => {
  if (confirmHome.returnValue !== "ok") return;
  window.clearTimeout(opponentTimer);
  window.clearTimeout(animationTimer);
  for (const animation of manaValue.getAnimations()) animation.cancel();
  if (!clearSavedSession()) console.warn("Could not clear the saved duel.");
  // Replace the view so callbacks awaiting a turn or pan cannot act on the discarded duel.
  session = startSession();
  view = getPlayerView(session.state, "challenger");
  selected = null;
  hoverCell = null;
  armed = null;
  castingEvent = null;
  spellCasting.clear();
  thornwingMotion.clear();
  elderwyrmMotion.clear();
  castingDragonArt.replaceChildren();
  animatedEvent = null;
  writingPlayerAttack = null;
  showHome();
});

if (session.placementStarted) {
  gameInterface.inert = false;
  save();
  render();
  if (view.phase === "placement") focusPlacementAfterOverview();
  const initialMessageWritten = setMessage(view.phase === "placement" ? placementPrompt :
    view.phase === "finished" ? (view.winner === "challenger" ? "Victory. " : "Defeat. ") + describe(view.lastEvent)
      : describe(view.lastEvent));
  scheduleOpponent(initialMessageWritten);
} else {
  showHome();
}
orb.classList.add("camera-motion");

if (document.querySelector('meta[name="offline-build"]') && "serviceWorker" in navigator) {
  navigator.serviceWorker.register(new URL("./sw.js", document.baseURI)).catch(() => {
    console.warn("Offline installation could not be completed in this browser.");
  });
}
