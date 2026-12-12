import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { test } from "node:test";
import { applyMove, bolt, duelFixture, meditate, saveKey } from "./duel-fixture.mjs";

const core = new URL("../packages/game-core/src/index.ts", import.meta.url).href;
const computer = new URL("../apps/web/src/computer.ts", import.meta.url).href;
registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier === "@wyverwager/game-core") return nextResolve(core, context);
    if (specifier === "./computer.js" && context.parentURL?.endsWith("/apps/web/src/session.ts")) {
      return nextResolve(computer, context);
    }
    return nextResolve(specifier, context);
  },
});
const { loadSession, saveSession, startSession, startPlacementSession } = await import("../apps/web/src/session.ts");

function useTestStorage(t, duel) {
  const original = Object.getOwnPropertyDescriptor(globalThis, "localStorage");
  const storage = new Map([[saveKey, duel.save()]]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) },
  });
  t.after(() => {
    if (original) Object.defineProperty(globalThis, "localStorage", original);
    else delete globalThis.localStorage;
  });
  return storage;
}

test("A new placement starts empty and a reload preserves only the dragons already placed", t => {
  useTestStorage(t, duelFixture({ placement: true }));
  const session = startPlacementSession(startSession());
  assert.equal(session.placementStarted, true);
  assert.deepEqual(session.state.sides.challenger.placements, {});
  assert.equal(session.state.sides.rival.ready, true);
  const move = { type: "place", placement: { dragon: "thorn", shape: "straight", direction: "west", origin: { row: 5, column: 5 } } };
  const result = applyMove(session.state, "challenger", move);
  assert.ok(result.ok);
  session.state = result.state;
  session.turns.push({ player: "challenger", move });
  assert.ok(saveSession(session));
  assert.deepEqual(loadSession().state.sides.challenger.placements, { thorn: move.placement });
});

test("The renamed roster does not replay a pre-rename save", t => {
  const duel = duelFixture();
  const storage = useTestStorage(t, duel);
  const previous = JSON.parse(duel.save());
  previous.version = 6;
  storage.delete(saveKey);
  storage.set("wyverwager.local-duel.v6", JSON.stringify(previous));
  assert.equal(loadSession(), null);
  assert.ok(storage.has("wyverwager.local-duel.v6"));
});

test("Blood Storm and Ice Strike reject fully revealed lines and allow partial lines", t => {
  const duel = duelFixture();
  for (let round = 0; round < 12; round++) duel.round();
  const storm = { type: "verticalBlast", target: { row: 0, column: 0 } };
  const ice = { type: "horizontalBlast", target: { row: 0, column: 0 } };
  duel.round(storm);
  duel.round(ice);
  assert.deepEqual(applyMove(duel.state, "challenger", storm),
    { ok: false, reason: "That column has already been fully revealed." });
  assert.deepEqual(applyMove(duel.state, "challenger", ice),
    { ok: false, reason: "That row has already been fully revealed." });
  for (const move of [storm, ice]) {
    const allowed = applyMove(duel.state, "challenger", { ...move, target: { row: 1, column: 1 } });
    assert.ok(allowed.ok);
    assert.equal(allowed.state.lastEvent.revealed.length, 13);
  }
  duel.move("challenger", storm, { replay: true });
  duel.move("rival", meditate);
  useTestStorage(t, duel);
  assert.deepEqual(loadSession().state, duel.state);
});

test("Fireball and Blood Storm keep ground art beneath hit dragons when replayed", t => {
  const duel = duelFixture();
  for (let round = 0; round < 6; round++) duel.round();
  duel.round(bolt(1, 2));
  const fireball = { type: "explode", target: { row: 1, column: 2 } };
  const storm = { type: "verticalBlast", target: { row: 1, column: 7 } };
  duel.round(fireball, storm);
  useTestStorage(t, duel);
  const session = loadSession();
  assert.equal(session.scorchCasts.challenger.length, 1, "Lightning Bolt leaves no ground mark under a hit");
  const [fireballArt] = session.scorchCasts.challenger;
  const [stormArt] = session.scorchCasts.rival;
  assert.deepEqual(fireballArt.groundCells, [
    { row: 1, column: 2 }, { row: 1, column: 3 }, { row: 2, column: 2 }, { row: 2, column: 3 },
  ]);
  assert.deepEqual(stormArt.groundCells, Array.from({ length: 14 }, (_, row) => ({ row, column: 7 })));
});

test("Reveal and Zoom settings survive saving and loading a duel", t => {
  const duel = duelFixture();
  useTestStorage(t, duel);
  const session = loadSession();
  session.viewOptions = { territoryRevealed: true, zoomEnabled: true };
  assert.ok(saveSession(session));
  assert.deepEqual(loadSession().viewOptions, session.viewOptions);
});
