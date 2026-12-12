import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { bolt, duelFixture, footprint, meditate, saveKey } from "../../tests/duel-fixture.mjs";

const output = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../dist", import.meta.url));
const game = readFileSync(resolve(output, "index.html"), "utf8")
  .replace('  <meta name="offline-build" content="true">\n', "");
const placement = { dragon: "elderwyrm", shape: "bent", direction: "west", origin: { row: 7, column: 10 } };
const parts = ["head", "coil", "tail"];

function fixture(injuries, fallen = false) {
  const duel = duelFixture({ placement: true, reveal: true, zoom: true });
  duel.move("challenger", { type: "place", placement });
  duel.move("challenger", { type: "ready" });
  for (const other of Object.values(duel.state.sides.challenger.placements)) {
    if (other.dragon === "elderwyrm" || (fallen && other.dragon === "thorn")) continue;
    for (const cell of footprint(other)) duel.round(meditate, bolt(cell.row, cell.column));
  }
  for (const part of injuries) {
    const cell = footprint(placement)[parts.indexOf(part)];
    duel.round(meditate, bolt(cell.row, cell.column));
  }
  return duel.save();
}

function preview(file, saves, variant = '""') {
  const script = `<script>
    const saves = ${JSON.stringify(saves)};
    const scratch = new Map([[${JSON.stringify(saveKey)}, saves[${variant}] ?? saves[""]]]);
    Object.defineProperty(window, "localStorage", { value: {
      getItem: key => scratch.get(key) ?? null,
      setItem: (key, value) => scratch.set(key, value),
      removeItem: key => scratch.delete(key),
    } });
  </script>`;
  writeFileSync(resolve(output, file), game.replace("<head>", "<head>" + script));
}

const placementSave = JSON.parse(duelFixture({ placement: true }).save());
placementSave.turns = placementSave.turns.filter(turn => turn.player === "rival" || ["elderwyrm", "thorn"].includes(turn.move.placement?.dragon));
for (const { player, move } of placementSave.turns) {
  if (player !== "challenger") continue;
  move.placement = move.placement.dragon === "elderwyrm" ? placement
    : { ...move.placement, direction: "west", origin: { row: 7, column: 6 } };
}
preview("basilisk-right-preview.html", { "": JSON.stringify(placementSave) });

const variants = Object.fromEntries(["", "head", "coil", "tail", "head-coil", "head-tail", "coil-tail"]
  .map(key => [key, fixture(key ? key.split("-") : [])]));
variants.fallen = fixture(parts, true);
preview("basilisk-duel-preview.html", variants, 'new URLSearchParams(location.search).get("wound") ?? ""');
