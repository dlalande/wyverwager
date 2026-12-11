import { readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { saveKey, thornwingCastFixture } from "../../tests/duel-fixture.mjs";

const output = process.argv[2] ? resolve(process.argv[2]) : fileURLToPath(new URL("../../dist", import.meta.url));
const game = readFileSync(resolve(output, "index.html"), "utf8")
  .replace('  <meta name="offline-build" content="true">\n', "");

// These ground-plane positions match the four paw contacts in the Right duel fixture.
const rightContactShadow = `<style id="thornwing-contact-shadow">
  #own-board > .dragon-art-layer:not(.casting-dragon-art):has(> .thornwing-sprite)::before {
    content: "";
    position: absolute;
    inset: 0;
    pointer-events: none;
    background:
      radial-gradient(ellipse 1.5% 1% at 51.16% 10.64%, #14181095, transparent),
      radial-gradient(ellipse 1.3% 1% at 52.77% 9.66%, #14181081, transparent),
      radial-gradient(ellipse 1.5% 1% at 46.04% 9.88%, #14181095, transparent),
      radial-gradient(ellipse 1.3% 1% at 48.84% 8.74%, #14181081, transparent),
      radial-gradient(ellipse 6.5% 2.8% at 49.45% 9.62%, #171b12a8, #171b124c 60%, transparent),
      radial-gradient(ellipse 5% 2.4% at 43.2% 10.2%, #171b1238, #171b121e 55%, transparent),
      radial-gradient(ellipse 4% 1.8% at 55.2% 9.1%, #171b122e, #171b1218 55%, transparent);
  }
</style>`;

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
  const head = "<head>" + storage + (name === "right" ? rightContactShadow : "");
  writeFileSync(resolve(output, `thornwing-duel-${name}.html`), game.replace("<head>", head));
}
