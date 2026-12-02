export const RULES_VERSION = 4;
export const BOARD_SIZE = 14;
export const STARTING_MANA = 10;
export const MANA_PER_OPPONENT_MOVE = 10;
export const FIREBOLT_COST = 5;

export const DRAGON_ROSTER = [
  { id: "thorn", name: "Thornwing", length: 2, shapes: ["straight"] },
  { id: "ember", name: "Embercrest", length: 3, shapes: ["bent", "straight"] },
  { id: "frost", name: "Frostscale", length: 3, shapes: ["straight", "bent"] },
  { id: "elder", name: "Elderwyrm", length: 4, shapes: ["square"] },
  { id: "dusk", name: "Duskfang", length: 5, shapes: ["u"] },
] as const;

export type Player = "challenger" | "rival";
export type DragonId = (typeof DRAGON_ROSTER)[number]["id"];
export type DragonShape = (typeof DRAGON_ROSTER)[number]["shapes"][number];
export type Direction = "east" | "south" | "west" | "north";
export type Cell = { row: number; column: number };
export type Placement = { dragon: DragonId; shape: DragonShape; origin: Cell; direction: Direction };
export type Move =
  | { type: "place"; placement: Placement }
  | { type: "ready" }
  | { type: "firebolt"; target: Cell }
  | { type: "meditate" };

export type Impact = "miss" | "hit" | "kill";
export type BattleEvent =
  | { type: "firebolt"; player: Player; target: Cell; impact: Impact }
  | { type: "meditate"; player: Player };

type Side = {
  placements: Partial<Record<DragonId, Placement>>;
  ready: boolean;
  mana: number;
  shots: Cell[];
};

export type Duel = {
  sides: Record<Player, Side>;
  phase: "placement" | "battle" | "finished";
  turn: Player;
  round: number;
  winner: Player | null;
  lastEvent: BattleEvent | null;
};

export type RevealedCell = { cell: Cell; impact: Impact };
export type PlayerView = {
  phase: Duel["phase"];
  turn: Player;
  round: number;
  winner: Player | null;
  mana: number;
  ready: boolean;
  rivalReady: boolean;
  placements: Placement[];
  ownLosses: number;
  rivalLosses: number;
  incoming: RevealedCell[];
  outgoing: RevealedCell[];
  lastEvent: BattleEvent | null;
};

export type MoveResult = { ok: true; state: Duel } | { ok: false; reason: string };

const STEPS: Record<Direction, Cell> = {
  east: { row: 0, column: 1 },
  south: { row: 1, column: 0 },
  west: { row: 0, column: -1 },
  north: { row: -1, column: 0 },
};

// Offsets are [row, column] from the head before rotation.
const SHAPE_OFFSETS: Record<Exclude<DragonShape, "straight">, readonly [number, number][]> = {
  bent: [[0, 0], [0, 1], [1, 1]],
  square: [[0, 0], [0, 1], [1, 0], [1, 1]],
  u: [[0, 0], [1, 0], [1, 1], [1, 2], [0, 2]],
};

const sameCell = (a: Cell, b: Cell) => a.row === b.row && a.column === b.column;

export function otherPlayer(player: Player): Player {
  return player === "challenger" ? "rival" : "challenger";
}

export function isBoardCell(cell: Cell): boolean {
  return Number.isInteger(cell.row) && Number.isInteger(cell.column) &&
    cell.row >= 0 && cell.row < BOARD_SIZE && cell.column >= 0 && cell.column < BOARD_SIZE;
}

export function footprint(placement: Placement): Cell[] {
  const dragon = DRAGON_ROSTER.find(({ id }) => id === placement.dragon);
  const step = STEPS[placement.direction];
  if (!dragon?.shapes.some(shape => shape === placement.shape) || !step) return [];
  const offsets = placement.shape === "straight"
    ? Array.from({ length: dragon.length }, (_, column): [number, number] => [0, column])
    : SHAPE_OFFSETS[placement.shape];
  return offsets.map(([row, column]) => ({
    row: placement.origin.row + row * step.column + column * step.row,
    column: placement.origin.column - row * step.row + column * step.column,
  }));
}

export function placementIssue(placements: Placement[], candidate: Placement): string | null {
  const cells = footprint(candidate);
  if (!cells.length) return "Choose a valid shape and rotation for this dragon.";
  if (!cells.every(isBoardCell)) return "That dragon must fit inside your territory.";
  const occupied = placements.filter(({ dragon }) => dragon !== candidate.dragon).flatMap(footprint);
  if (cells.some(cell => occupied.some(other => sameCell(cell, other)))) {
    return "Dragons cannot overlap.";
  }
  return null;
}

export function createDuel(): Duel {
  const side = (mana: number): Side => ({ placements: {}, ready: false, mana, shots: [] });
  return {
    sides: { challenger: side(STARTING_MANA), rival: side(0) },
    phase: "placement",
    turn: "challenger",
    round: 1,
    winner: null,
    lastEvent: null,
  };
}

function dragonKilled(placement: Placement, shots: Cell[]): boolean {
  return footprint(placement).every(cell => shots.some(shot => sameCell(cell, shot)));
}

function impactAt(target: Cell, placements: Placement[], shots: Cell[]): Impact {
  const dragon = placements.find(placement => footprint(placement).some(cell => sameCell(cell, target)));
  if (!dragon) return "miss";
  return dragonKilled(dragon, shots) ? "kill" : "hit";
}

export function getPlayerView(state: Duel, player: Player): PlayerView {
  const side = state.sides[player];
  const rival = state.sides[otherPlayer(player)];
  const placements = Object.values(side.placements);
  const rivalPlacements = Object.values(rival.placements);
  const event = state.lastEvent;
  return {
    phase: state.phase,
    turn: state.turn,
    round: state.round,
    winner: state.winner,
    mana: side.mana,
    ready: side.ready,
    rivalReady: rival.ready,
    placements: placements.map(placement => ({ ...placement, origin: { ...placement.origin } })),
    ownLosses: placements.filter(placement => dragonKilled(placement, rival.shots)).length,
    rivalLosses: rivalPlacements.filter(placement => dragonKilled(placement, side.shots)).length,
    incoming: rival.shots.map(cell => ({ cell: { ...cell }, impact: impactAt(cell, placements, rival.shots) })),
    outgoing: side.shots.map(cell => ({ cell: { ...cell }, impact: impactAt(cell, rivalPlacements, side.shots) })),
    lastEvent: event?.type === "firebolt" ? { ...event, target: { ...event.target } } : event && { ...event },
  };
}

const reject = (reason: string): MoveResult => ({ ok: false, reason });

export function applyMove(state: Duel, player: Player, move: Move): MoveResult {
  const side = state.sides[player];
  const opponent = otherPlayer(player);
  const rival = state.sides[opponent];

  if (state.phase === "placement") {
    if (side.ready) return reject("Your dragons are already ready.");
    if (move.type === "place") {
      const { dragon, shape, direction, origin } = move.placement;
      const candidate = { dragon, shape, direction, origin: { ...origin } };
      const issue = placementIssue(Object.values(side.placements), candidate);
      if (issue) return reject(issue);
      return {
        ok: true,
        state: {
          ...state,
          sides: { ...state.sides, [player]: { ...side, placements: { ...side.placements, [dragon]: candidate } } },
        },
      };
    }
    if (move.type !== "ready") return reject("Place your dragons before casting a spell.");
    if (!DRAGON_ROSTER.every(dragon => side.placements[dragon.id])) {
      return reject("Place all " + DRAGON_ROSTER.length + " dragons first.");
    }
    return {
      ok: true,
      state: {
        ...state,
        sides: { ...state.sides, [player]: { ...side, ready: true } },
        phase: rival.ready ? "battle" : "placement",
      },
    };
  }

  if (state.phase === "finished") return reject("This duel has ended.");
  if (state.turn !== player) return reject("It is the other wizard’s turn.");

  let updatedSide = side;
  let lastEvent: BattleEvent;
  let victory = false;
  if (move.type === "meditate") {
    lastEvent = { type: "meditate", player };
  } else {
    if (move.type !== "firebolt") return reject("Your dragons are already in battle.");
    if (side.mana < FIREBOLT_COST) return reject("You need more mana to cast Firebolt.");
    if (!isBoardCell(move.target)) return reject("Choose a cell in enemy territory.");
    if (side.shots.some(shot => sameCell(shot, move.target))) return reject("That cell has already been revealed.");

    const target = { ...move.target };
    const shots = [...side.shots, target];
    const rivalPlacements = Object.values(rival.placements);
    updatedSide = { ...side, shots, mana: side.mana - FIREBOLT_COST };
    lastEvent = { type: "firebolt", player, target, impact: impactAt(target, rivalPlacements, shots) };
    victory = rivalPlacements.every(placement => dragonKilled(placement, shots));
  }

  const nextTurn = { turn: opponent, round: state.round + Number(opponent === "challenger") };
  return {
    ok: true,
    state: {
      ...state,
      ...(victory ? { phase: "finished", winner: player } : nextTurn),
      sides: { ...state.sides, [player]: updatedSide, [opponent]: { ...rival, mana: rival.mana + MANA_PER_OPPONENT_MOVE } },
      lastEvent,
    },
  };
}
