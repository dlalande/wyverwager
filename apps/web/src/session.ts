import { applyMove, createDuel, DRAGON_ROSTER, footprint, isBoardCell, placementIssue, RULES_VERSION } from "@wyverwager/game-core";
import type { AttackSpell, Cell, Duel, Move, Placement, Player } from "@wyverwager/game-core";
import { cellKey, computerSetup, DIRECTIONS, randomPlacements } from "./computer.js";

const SAVE_KEY_PREFIX = "wyverwager.local-duel.v";
const SAVE_VERSIONS = [RULES_VERSION, 5, 4];
const OPPONENT_NAMES = [
  "Aelric Thorn", "Maelis Ashwind", "Thessara Voss", "Orwyn Hollowmere",
  "Ilyra Moonveil", "Brennan Frostmere", "Serath Emberfall", "Veyra Duskmantle",
  "Rovan Blackbriar", "Calistra Wren", "Theron Mistwood", "Ysara Flint",
];
type Turn = { player: Player; move: Move };
export type ScorchCast = { index: number; spell: AttackSpell; cells: Cell[]; blasts?: Cell[][]; groundCells: Cell[] };
type ScorchCasts = Record<Player, ScorchCast[]>;
type ViewOptions = { territoryRevealed: boolean; zoomEnabled: boolean };
export type Session = {
  state: Duel;
  turns: Turn[];
  placementStarted: boolean;
  scorchCasts: ScorchCasts;
  viewOptions: ViewOptions;
  opponentName: string;
};

function chooseOpponentName() {
  return OPPONENT_NAMES[Math.floor(Math.random() * OPPONENT_NAMES.length)];
}

function createScorchCasts(): ScorchCasts {
  return { challenger: [], rival: [] };
}

export function recordScorchCast(scorchCasts: ScorchCasts, state: Duel, cast: number) {
  const event = state.lastEvent;
  if (event?.type !== "attack") return;
  // Use the entire cast footprint, including previously revealed ground.
  const defender = event.player === "challenger" ? "rival" : "challenger";
  const occupied = new Set(Object.values(state.sides[defender].placements).flatMap(footprint).map(cellKey));
  const scorchesUnderDragons = event.spell === "explode" || event.spell === "verticalBlast";
  const groundCells = scorchesUnderDragons ? event.cells : event.cells.filter(cell => !occupied.has(cellKey(cell)));
  if (groundCells.length) {
    scorchCasts[event.player].push({ index: cast, spell: event.spell, cells: event.cells, blasts: event.blasts, groundCells });
  }
}

export function startSession(): Session {
  let state = createDuel(RULES_VERSION, Math.floor(Math.random() * 2 ** 32));
  const turns: Turn[] = [];
  for (const move of computerSetup()) {
    const result = applyMove(state, "rival", move);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    turns.push({ player: "rival", move });
  }
  return {
    state, turns, placementStarted: false, scorchCasts: createScorchCasts(),
    viewOptions: { territoryRevealed: false, zoomEnabled: false },
    opponentName: chooseOpponentName(),
  };
}

export function startPlacementSession(session: Session): Session {
  if (session.state.phase !== "placement" || session.state.sides.challenger.ready) return session;

  let state = session.state;
  const turns = [...session.turns];
  const existing = Object.values(state.sides.challenger.placements);
  for (const placement of randomPlacements(existing)) {
    const move = { type: "place", placement } as const;
    const result = applyMove(state, "challenger", move);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    turns.push({ player: "challenger", move });
  }
  return { ...session, state, turns, placementStarted: true };
}

export function saveSession(session: Session): boolean {
  const version = session.state.rulesVersion;
  try {
    localStorage.setItem(SAVE_KEY_PREFIX + version, JSON.stringify({
      version, turns: session.turns, placementStarted: session.placementStarted, bottleSeed: session.state.bottleSeed,
      viewOptions: session.viewOptions, opponentName: session.opponentName,
    }));
    return true;
  } catch {
    return false;
  }
}

export function clearSavedSession(): boolean {
  try {
    // Remove older saves too, since the loader falls back to those versions.
    for (const version of SAVE_VERSIONS) localStorage.removeItem(SAVE_KEY_PREFIX + version);
    return true;
  } catch {
    return false;
  }
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null ? value as Record<string, unknown> : null;
}

function readCell(value: unknown): Cell | null {
  const fields = record(value);
  if (typeof fields?.row !== "number" || typeof fields.column !== "number") return null;
  const cell = { row: fields.row, column: fields.column };
  return isBoardCell(cell) ? cell : null;
}

function readMove(value: unknown): Move | null {
  const move = record(value);
  if (move?.type === "ready" || move?.type === "meditate") return { type: move.type };
  if (move?.type === "firebolt" || move?.type === "explode" ||
      move?.type === "verticalBlast" || move?.type === "horizontalBlast") {
    const target = readCell(move.target);
    return target && { type: move.type, target };
  }
  if (move?.type === "dragonFury" && typeof move.seed === "number") {
    return { type: "dragonFury", seed: move.seed };
  }
  if (move?.type === "place") {
    const placement = record(move.placement);
    const dragon = DRAGON_ROSTER.find(({ id }) => id === placement?.dragon);
    const shape = placement?.shape;
    const direction = DIRECTIONS.find(item => item === placement?.direction);
    const origin = readCell(placement?.origin);
    if (dragon && direction && origin && (shape === "straight" || shape === "bent" || shape === "square" || shape === "u")) {
      return { type: "place", placement: { dragon: dragon.id, shape, direction, origin } };
    }
  }
  return null;
}

function replay(turns: Turn[], rulesVersion: Duel["rulesVersion"], bottleSeed?: number) {
  let state = createDuel(rulesVersion, bottleSeed);
  const scorchCasts = createScorchCasts();
  for (const [cast, { player, move }] of turns.entries()) {
    const result = applyMove(state, player, move, { replay: true });
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    recordScorchCast(scorchCasts, state, cast);
  }
  return { state, scorchCasts };
}

function upgradePlacement({ state, placementStarted, viewOptions, opponentName }: Session): Session {
  const turns = (["rival", "challenger"] as const).flatMap(player => {
    const existing = state.sides[player].placements;
    const keep: Placement[] = [];
    const reshape: Placement[] = [];
    for (const { id, shape } of DRAGON_ROSTER) {
      const placement = existing[id];
      if (!placement) continue;
      if (placement.shape === shape) keep.push(placement);
      else reshape.push({ ...placement, shape });
    }
    // Keep legal positions first. Only re-roll dragons whose fixed shape cannot fit there.
    for (const candidate of reshape) {
      if (!placementIssue(keep, candidate)) keep.push(candidate);
    }
    if (player === "rival" || placementStarted) keep.push(...randomPlacements(keep));
    const moves = keep.map((placement): Turn => ({ player, move: { type: "place", placement } }));
    if (player === "rival") moves.push({ player, move: { type: "ready" } });
    return moves;
  });
  return { ...replay(turns, RULES_VERSION), turns, placementStarted, viewOptions, opponentName };
}

export function loadSession(): Session | null {
  try {
    const version = SAVE_VERSIONS.find(value => localStorage.getItem(SAVE_KEY_PREFIX + value) !== null);
    const stored = version && localStorage.getItem(SAVE_KEY_PREFIX + version);
    if (!stored) return null;
    const data = record(JSON.parse(stored));
    if (data?.version !== version || !Array.isArray(data?.turns)) return null;
    const turns: Turn[] = [];
    for (const entry of data.turns) {
      const fields = record(entry);
      const player = fields?.player;
      const move = readMove(fields?.move);
      if ((player !== "challenger" && player !== "rival") || !move) return null;
      turns.push({ player, move });
    }
    const seed = data.bottleSeed;
    const bottleSeed = typeof seed === "number" && Number.isInteger(seed) && seed >= 0 && seed < 2 ** 32 ? seed : undefined;
    const { state, scorchCasts } = replay(turns, version === RULES_VERSION ? RULES_VERSION : 5, bottleSeed);
    if (!state.sides.rival.ready) return null;
    const placementStarted = data.placementStarted === true || Object.keys(state.sides.challenger.placements).length > 0;
    const savedView = record(data.viewOptions);
    const viewOptions = {
      territoryRevealed: savedView?.territoryRevealed === true,
      zoomEnabled: savedView?.zoomEnabled === true,
    };
    const opponentName = typeof data.opponentName === "string" && OPPONENT_NAMES.includes(data.opponentName)
      ? data.opponentName : chooseOpponentName();
    const session = { state, turns, placementStarted, scorchCasts, viewOptions, opponentName };
    if (state.rulesVersion !== RULES_VERSION && state.phase === "placement") return upgradePlacement(session);
    return placementStarted ? startPlacementSession(session) : session;
  } catch {
    return null;
  }
}
