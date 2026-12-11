import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { saveKey, thornwingCastFixture } from "../../tests/duel-fixture.mjs";

const output = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../dist", import.meta.url));
const game = readFileSync(resolve(output, "index.html"), "utf8")
  .replace('  <meta name="offline-build" content="true">\n', "");

for (const [direction, name] of [["west", "right"], ["north", "down"]]) {
  const save = JSON.stringify(thornwingCastFixture(direction).save());
  const storage = `<script>
    const scratch = new Map([[${JSON.stringify(saveKey)}, ${save}]]);
    Object.defineProperty(window, "localStorage", { value: {
      getItem: key => scratch.get(key) ?? null,
      setItem: (key, value) => scratch.set(key, value),
      removeItem: key => scratch.delete(key),
    } });
  </script>`;
  writeFileSync(resolve(output, `thornwing-duel-${name}.html`), game.replace("<head>", "<head>" + storage));
}
