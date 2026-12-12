export const RULES_VERSION = 7;
export const BOARD_SIZE = 14;
export const STARTING_MANA = 10;
export const MANA_PER_OPPONENT_MOVE = 10;
export const ATTACK_SPELLS = {
  firebolt: { name: "Lightning Bolt", cost: 5 },
  explode: { name: "Fireball", cost: 20 },
  verticalBlast: { name: "Blood Storm", cost: 35 },
  horizontalBlast: { name: "Ice Strike", cost: 35 },
  dragonFury: { name: "Dragon Fury", cost: 60 },
} as const;

export type AttackSpell = keyof typeof ATTACK_SPELLS;
export type TargetedSpell = Exclude<AttackSpell, "dragonFury">;

export const DRAGON_ROSTER = [
  { id: "thorn", name: "Thornwing", length: 2, shape: "straight" },
  { id: "elderwyrm", name: "Elderwyrm", length: 3, shape: "bent" },
  { id: "embercrest", name: "Embercrest", length: 3, shape: "straight" },
  { id: "duskfang", name: "Duskfang", length: 4, shape: "square" },
  { id: "frostscale", name: "Frostscale", length: 5, shape: "u" },
] as const;

export type Player = "challenger" | "rival";
export type DragonId = (typeof DRAGON_ROSTER)[number]["id"];
export type DragonShape = (typeof DRAGON_ROSTER)[number]["shape"];
export type Direction = "east" | "south" | "west" | "north";
export type Cell = { row: number; column: number };
export type Placement = { dragon: DragonId; shape: DragonShape; origin: Cell; direction: Direction };
export type Move =
  | { type: "place"; placement: Placement }
  | { type: "ready" }
  | { type: TargetedSpell; target: Cell }
  | { type: "dragonFury"; seed: number }
  | { type: "meditate" };

export type Impact = "miss" | "hit" | "kill" | "mana";
export type BattleEvent =
  | { type: "attack"; player: Player; spell: AttackSpell; cells: Cell[]; blasts?: Cell[][]; revealed: RevealedCell[]; kills: number; manaGained: number }
  | { type: "meditate"; player: Player };

type ManaBottle = { cell: Cell; mana: number };
type Side = {
  placements: Partial<Record<DragonId, Placement>>;
  ready: boolean;
  mana: number;
  shots: Cell[];
  bottles: ManaBottle[];
};

export type Duel = {
  rulesVersion: 5 | typeof RULES_VERSION;
  bottleSeed?: number;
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

export function spellFootprint(spell: TargetedSpell, target: Cell): Cell[] {
  if (!isBoardCell(target)) return [];
  const { row, column } = target;
  switch (spell) {
    case "firebolt": return [{ ...target }];
    case "explode": {
      const nextRow = row === BOARD_SIZE - 1 ? row - 1 : row + 1;
      const nextColumn = column === BOARD_SIZE - 1 ? column - 1 : column + 1;
      return [{ ...target }, { row, column: nextColumn }, { row: nextRow, column }, { row: nextRow, column: nextColumn }];
    }
    case "verticalBlast": return Array.from({ length: BOARD_SIZE }, (_, row) => ({ row, column }));
    case "horizontalBlast": return Array.from({ length: BOARD_SIZE }, (_, column) => ({ row, column }));
  }
}

function furyBlasts(seed: number, dragons: number): Cell[][] {
  // Save the seed with the move so replays resolve the same blasts.
  let random = seed;
  const nextCoordinate = () => {
    random = (Math.imul(random, 1664525) + 1013904223) >>> 0;
    return Math.floor(random / 2 ** 32 * BOARD_SIZE);
  };
  return Array.from({ length: dragons }, () => spellFootprint("explode", {
    row: nextCoordinate(), column: nextCoordinate(),
  }));
}

export function footprint(placement: Placement): Cell[] {
  const dragon = DRAGON_ROSTER.find(({ id }) => id === placement.dragon);
  const step = STEPS[placement.direction];
  if (!dragon || !step) return [];
  // Older battles retain their original three-cell footprints during save replay.
  const legacyShape = dragon.length === 3 && (placement.shape === "straight" || placement.shape === "bent");
  if (dragon.shape !== placement.shape && !legacyShape) return [];
  const offsets = placement.shape === "straight"
    ? Array.from({ length: dragon.length }, (_, column): [number, number] => [0, column])
    : SHAPE_OFFSETS[placement.shape];
  return offsets.map(([row, column]) => ({
    row: placement.origin.row + row * step.column + column * step.row,
    column: placement.origin.column - row * step.row + column * step.column,
  }));
}

export function placementIssue(placements: Placement[], candidate: Placement, rulesVersion: Duel["rulesVersion"] = RULES_VERSION): string | null {
  const cells = footprint(candidate);
  const fixedShape = DRAGON_ROSTER.find(dragon => dragon.id === candidate.dragon)?.shape;
  if (!cells.length || (rulesVersion === RULES_VERSION && fixedShape !== candidate.shape)) {
    return "Choose a valid shape and rotation for this dragon.";
  }
  if (!cells.every(isBoardCell)) return "That dragon must fit inside your territory.";
  const occupied = placements.filter(({ dragon }) => dragon !== candidate.dragon).flatMap(footprint);
  if (cells.some(cell => occupied.some(other => sameCell(cell, other)))) {
    return "Dragons cannot overlap.";
  }
  return null;
}

export function createDuel(rulesVersion: Duel["rulesVersion"] = RULES_VERSION, bottleSeed?: number): Duel {
  const side = (mana: number): Side => ({ placements: {}, ready: false, mana, shots: [], bottles: [] });
  return {
    rulesVersion,
    bottleSeed,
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

function hideManaBottles(side: Side, seed: number): Side {
  const occupied = Object.values(side.placements).flatMap(footprint);
  const open = Array.from({ length: BOARD_SIZE ** 2 }, (_, index) => ({
    row: Math.floor(index / BOARD_SIZE), column: index % BOARD_SIZE,
  })).filter(cell => !occupied.some(dragonCell => sameCell(cell, dragonCell)));
  const bottles = [50, 20, 20, 20].map(mana => {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const [cell] = open.splice(Math.floor(seed / 2 ** 32 * open.length), 1);
    return { cell, mana };
  });
  return { ...side, bottles };
}

function impactAt(target: Cell, placements: Placement[], shots: Cell[], bottles: ManaBottle[]): Impact {
  if (bottles.some(({ cell }) => sameCell(cell, target))) return "mana";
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
    incoming: rival.shots.map(cell => ({ cell: { ...cell }, impact: impactAt(cell, placements, rival.shots, side.bottles) })),
    outgoing: side.shots.map(cell => ({ cell: { ...cell }, impact: impactAt(cell, rivalPlacements, side.shots, rival.bottles) })),
    lastEvent: event?.type === "attack" ? {
      ...event,
      cells: event.cells.map(cell => ({ ...cell })),
      ...(event.blasts && { blasts: event.blasts.map(blast => blast.map(cell => ({ ...cell }))) }),
      revealed: event.revealed.map(({ cell, impact }) => ({ cell: { ...cell }, impact })),
    } : event && { ...event },
  };
}

const reject = (reason: string): MoveResult => ({ ok: false, reason });

export function applyMove(state: Duel, player: Player, move: Move, options?: { replay?: boolean }): MoveResult {
  const side = state.sides[player];
  const opponent = otherPlayer(player);
  const rival = state.sides[opponent];

  if (state.phase === "placement") {
    if (side.ready) return reject("Your dragons are already ready.");
    if (move.type === "place") {
      const { dragon, shape, direction, origin } = move.placement;
      const candidate = { dragon, shape, direction, origin: { ...origin } };
      const issue = placementIssue(Object.values(side.placements), candidate, state.rulesVersion);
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
    const sides = { ...state.sides, [player]: { ...side, ready: true } };
    if (rival.ready && state.bottleSeed !== undefined) {
      sides.challenger = hideManaBottles(sides.challenger, state.bottleSeed);
      sides.rival = hideManaBottles(sides.rival, state.bottleSeed ^ 0x9e3779b9);
    }
    return {
      ok: true,
      state: {
        ...state,
        sides,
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
    if (move.type === "place" || move.type === "ready") return reject("Your dragons are already in battle.");
    const { name, cost } = ATTACK_SPELLS[move.type];
    if (side.mana < cost) return reject("You need more mana to cast " + name + ".");
    let cells: Cell[];
    let blasts: Cell[][] | undefined;
    if (move.type === "dragonFury") {
      if (!Number.isInteger(move.seed) || move.seed < 0 || move.seed > 0xffffffff) {
        return reject("Dragon Fury needs a valid cast seed.");
      }
      const dragons = Object.values(side.placements).filter(placement => !dragonKilled(placement, rival.shots));
      blasts = furyBlasts(move.seed, dragons.length);
      cells = [...new Map(blasts.flat().map(cell => [cell.row * BOARD_SIZE + cell.column, cell])).values()];
    } else {
      cells = spellFootprint(move.type, move.target);
      if (!cells.length) return reject("Choose a cell in enemy territory.");
    }
    const fresh = cells.filter(cell => !side.shots.some(shot => sameCell(shot, cell)));
    if (!fresh.length) {
      if (move.type === "firebolt") return reject("That cell has already been revealed.");
      // Old duels can contain line spells cast before fully revealed lines were blocked.
      if (!options?.replay && move.type === "verticalBlast") return reject("That column has already been fully revealed.");
      if (!options?.replay && move.type === "horizontalBlast") return reject("That row has already been fully revealed.");
    }
    const shots = [...side.shots, ...fresh];
    const rivalPlacements = Object.values(rival.placements);
    const defeated = rivalPlacements.filter(placement => dragonKilled(placement, shots));
    const manaGained = rival.bottles.reduce((amount, { cell, mana }) =>
      amount + (fresh.some(target => sameCell(cell, target)) ? mana : 0), 0);
    updatedSide = { ...side, shots, mana: side.mana - cost + manaGained };
    lastEvent = {
      type: "attack", player, spell: move.type, cells,
      ...(blasts && { blasts }),
      revealed: fresh.map(cell => ({ cell, impact: impactAt(cell, rivalPlacements, shots, rival.bottles) })),
      kills: defeated.filter(placement => !dragonKilled(placement, side.shots)).length,
      manaGained,
    };
    victory = defeated.length === rivalPlacements.length;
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
