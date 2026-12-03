import { applyMove, createDuel, DRAGON_ROSTER, isBoardCell, RULES_VERSION } from "@wyverwager/game-core";
import type { Cell, Duel, Move, Player } from "@wyverwager/game-core";
import { computerSetup, DIRECTIONS, randomPlacements } from "./computer.js";

const SAVE_KEY = "wyverwager.local-duel.v" + RULES_VERSION;
const PREVIOUS_SAVE_KEY = "wyverwager.local-duel.v4";
type Turn = { player: Player; move: Move };
export type Session = { state: Duel; turns: Turn[]; placementStarted: boolean };

export function startSession(): Session {
  let state = createDuel();
  const turns: Turn[] = [];
  for (const move of computerSetup()) {
    const result = applyMove(state, "rival", move);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    turns.push({ player: "rival", move });
  }
  return { state, turns, placementStarted: false };
}

export function startPlacementSession(session: Session): Session {
  if (session.state.phase !== "placement" || session.state.sides.challenger.ready) return session;

  let state = session.state;
  const turns = [...session.turns];
  const existing = Object.values(state.sides.challenger.placements);
  for (const placement of randomPlacements(existing, { defaultShapesOnly: true })) {
    const move = { type: "place", placement } as const;
    const result = applyMove(state, "challenger", move);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    turns.push({ player: "challenger", move });
  }
  return { state, turns, placementStarted: true };
}

export function saveSession(session: Session): boolean {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify({
      version: RULES_VERSION, turns: session.turns, placementStarted: session.placementStarted,
    }));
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
    const shape = dragon?.shapes.find(item => item === placement?.shape);
    const direction = DIRECTIONS.find(item => item === placement?.direction);
    const origin = readCell(placement?.origin);
    if (dragon && shape && direction && origin) {
      return { type: "place", placement: { dragon: dragon.id, shape, direction, origin } };
    }
  }
  return null;
}

export function loadSession(): Session | null {
  try {
    const current = localStorage.getItem(SAVE_KEY);
    const stored = current ?? localStorage.getItem(PREVIOUS_SAVE_KEY);
    if (!stored) return null;
    const data = record(JSON.parse(stored));
    if (data?.version !== (current === null ? 4 : RULES_VERSION) || !Array.isArray(data.turns)) return null;
    let state = createDuel();
    const turns: Turn[] = [];
    for (const entry of data.turns) {
      const fields = record(entry);
      const player = fields?.player;
      const move = readMove(fields?.move);
      if ((player !== "challenger" && player !== "rival") || !move) return null;
      const result = applyMove(state, player, move);
      if (!result.ok) return null;
      state = result.state;
      turns.push({ player, move });
    }
    if (!state.sides.rival.ready) return null;
    const placementStarted = data.placementStarted === true || Object.keys(state.sides.challenger.placements).length > 0;
    const session = { state, turns, placementStarted };
    return placementStarted ? startPlacementSession(session) : session;
  } catch {
    return null;
  }
}
