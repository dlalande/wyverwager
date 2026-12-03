import {
  ATTACK_SPELLS, BOARD_SIZE, DRAGON_ROSTER, isBoardCell, placementIssue,
} from "@wyverwager/game-core";
import type { Cell, Direction, Move, Placement, PlayerView } from "@wyverwager/game-core";

export const DIRECTIONS: Direction[] = ["east", "south", "west", "north"];

export const BOARD_CELLS: Cell[] = Array.from({ length: BOARD_SIZE * BOARD_SIZE }, (_, index) => ({
  row: Math.floor(index / BOARD_SIZE),
  column: index % BOARD_SIZE,
}));

export const cellKey = ({ row, column }: Cell) => row * BOARD_SIZE + column;

function choose<T>(choices: T[]): T {
  return choices[Math.floor(Math.random() * choices.length)];
}

export function randomPlacements(existing: Placement[] = [], { defaultShapesOnly = false } = {}): Placement[] {
  const placements = [...existing];
  for (const { id, shapes } of [...DRAGON_ROSTER].reverse()) {
    if (existing.some(placement => placement.dragon === id)) continue;
    const variants = defaultShapesOnly ? shapes.slice(0, 1) : shapes;
    const options = BOARD_CELLS.flatMap(origin => DIRECTIONS.flatMap(direction =>
      variants.map(shape => ({ dragon: id, shape, origin, direction })),
    ));
    const valid = options.filter(candidate => !placementIssue(placements, candidate));
    placements.push(choose(valid));
  }
  return placements.slice(existing.length);
}

export function computerSetup(): Move[] {
  return [...randomPlacements().map((placement): Move => ({ type: "place", placement })), { type: "ready" }];
}

export function computerMove(view: PlayerView): Move {
  if (view.mana < ATTACK_SPELLS.firebolt.cost) return { type: "meditate" };
  const revealed = new Set(view.outgoing.map(({ cell }) => cellKey(cell)));
  const open = (cell: Cell) => isBoardCell(cell) && !revealed.has(cellKey(cell));
  const nearby = view.outgoing.filter(({ impact }) => impact === "hit").flatMap(({ cell: { row, column } }) => [
    { row: row + 1, column },
    { row: row - 1, column },
    { row, column: column + 1 },
    { row, column: column - 1 },
  ]).filter(open);
  const candidates = nearby.length ? nearby : BOARD_CELLS.filter(open);
  return candidates.length ? { type: "firebolt", target: choose(candidates) } : { type: "meditate" };
}
