const extension = typeof window === "undefined" ? "ts" : "js";
export const { applyMove, createDuel, DRAGON_ROSTER, footprint, RULES_VERSION } =
  await import("../packages/game-core/src/index." + extension);

export const saveKey = "wyverwager.local-duel.v" + RULES_VERSION;
export const meditate = { type: "meditate" };
export const bolt = (row, column) => ({ type: "firebolt", target: { row, column } });

export function duelFixture({ placement = false, zoom = false, reveal = false, thornDirection = "east" } = {}) {
  let state = createDuel(RULES_VERSION, 42);
  const turns = [];
  function move(player, action, options) {
    const result = applyMove(state, player, action, options);
    if (!result.ok) throw new Error(result.reason);
    state = result.state;
    turns.push({ player, move: action });
  }
  for (const player of ["rival", "challenger"]) {
    for (const [index, dragon] of DRAGON_ROSTER.entries()) {
      move(player, {
        type: "place",
        placement: {
          dragon: dragon.id, shape: dragon.shape,
          direction: player === "challenger" && dragon.id === "thorn" ? thornDirection : "east",
          origin: { row: 1 + index * 2, column: player === "rival" ? 2 : 7 },
        },
      });
    }
    if (player === "rival" || !placement) move(player, { type: "ready" });
  }
  return {
    get state() { return state; },
    move,
    round(challenger = meditate, rival = meditate) {
      move("challenger", challenger);
      move("rival", rival);
    },
    save() {
      return JSON.stringify({
        version: state.rulesVersion, turns, bottleSeed: state.bottleSeed, placementStarted: true,
        opponentName: "Aelric Thorn", viewOptions: { territoryRevealed: reveal, zoomEnabled: zoom },
      });
    },
  };
}

export function thornwingCastFixture(direction, damage) {
  const duel = duelFixture({ zoom: true, reveal: true, thornDirection: direction });
  const placements = duel.state.sides.challenger.placements;
  const others = Object.values(placements).filter(({ dragon }) => dragon !== "thorn" && (damage !== "fallen" || dragon !== "frostscale"));
  for (const { row, column } of others.flatMap(footprint)) duel.round(meditate, bolt(row, column));
  const cells = footprint(placements.thorn);
  const hits = damage === "fallen" ? cells : damage === "chest" ? cells.slice(0, 1) : damage === "tail" ? cells.slice(1) : [];
  for (const { row, column } of hits) duel.round(meditate, bolt(row, column));
  return duel;
}

export function finalHitFixture(winner) {
  const duel = duelFixture({ zoom: true });
  const defender = winner === "challenger" ? "rival" : "challenger";
  const placements = Object.values(duel.state.sides[defender].placements);
  const shots = placements.flatMap(footprint);
  const [target, touched] = footprint(duel.state.sides[defender].placements.thorn);
  if (winner === "rival") {
    // Leave only the last dragon cell eligible in the computer's hunt around the known hit.
    shots.push({ row: touched.row - 1, column: touched.column },
      { row: touched.row + 1, column: touched.column }, { row: touched.row, column: touched.column + 1 });
  }
  for (const { row, column } of shots) {
    if (row === target.row && column === target.column) continue;
    if (winner === "challenger") duel.round(bolt(row, column));
    else duel.round(meditate, bolt(row, column));
  }
  return { duel, target };
}
