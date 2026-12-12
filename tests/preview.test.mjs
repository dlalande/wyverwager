import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { footprint } from "./duel-fixture.mjs";

test("the running preview serves new assets after a rebuild", { timeout: 10000 }, async t => {
  const directory = mkdtempSync(join(tmpdir(), "wyverwager-preview-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const path of ["scripts", "apps/web/src/assets", "packages/game-core/src"]) {
    mkdirSync(join(directory, path), { recursive: true });
  }
  const script = join(directory, "scripts/web.mjs");
  cpSync(new URL("../scripts/web.mjs", import.meta.url), script);
  cpSync(new URL("../apps/web/sw.js", import.meta.url), join(directory, "apps/web/sw.js"));
  writeFileSync(join(directory, "apps/web/index.html"),
    '<head><link rel="stylesheet" href="./apps/web/src/style.css"><script type="module" src="./apps/web/src/main.js"></script></head><img src="./apps/web/src/assets/dragon.webp">');

  function build(revision) {
    writeFileSync(join(directory, "apps/web/src/main.ts"), `export const revision = ${revision};`);
    writeFileSync(join(directory, "apps/web/src/style.css"), `:root { --revision: ${revision}; }`);
    const sprite = revision === 1 ? "thornwing-side" : "thornwing-away";
    cpSync(new URL("../apps/web/src/assets/" + sprite + ".webp", import.meta.url), join(directory, "apps/web/src/assets/dragon.webp"));
    execFileSync(process.execPath, [script, "build"], { stdio: "pipe" });
  }
  build(1);
  const server = spawn(process.execPath, [script, "preview"], {
    env: { ...process.env, PORT: "0" }, stdio: ["ignore", "pipe", "inherit"],
  });
  const exited = once(server, "exit");
  t.after(async () => { server.kill(); await exited; });
  const output = createInterface({ input: server.stdout });
  const [line] = await once(output, "line", { signal: AbortSignal.timeout(5000) });
  const [, origin] = line.match(/(http:\/\/127\.0\.0\.1:\d+)/);

  async function checkRevision(revision) {
    const response = await fetch(origin);
    assert.equal(response.status, 200);
    const markup = await response.text();
    const paths = [...markup.matchAll(/"\.\/(build\/[^"]+)"/g)].map(([, path]) => path);
    assert.equal(paths.length, 3);
    for (const path of paths.filter(path => !path.endsWith(".webp"))) {
      const asset = await fetch(new URL(path, origin));
      assert.equal(asset.status, 200, path);
      assert.match(await asset.text(), new RegExp("revision[: =]+" + revision));
    }
    return paths;
  }
  const before = await checkRevision(1);
  build(2);
  const after = await checkRevision(2);
  assert.notDeepEqual(after, before);
  const [oldCode, oldScript, oldSprite] = before;
  const newSprite = after[2];
  for (const path of [oldCode, oldScript]) assert.equal((await fetch(new URL(path, origin))).status, 404);
  const stale = await fetch(new URL(oldSprite, origin));
  const current = await fetch(new URL(newSprite, origin));
  assert.equal(stale.status, 200, "A duel open across a rebuild can still load its dragon sprite");
  assert.equal(stale.headers.get("content-type"), "image/webp");
  assert.deepEqual(await stale.arrayBuffer(), await current.arrayBuffer());
  assert.equal((await fetch(new URL(oldSprite.replace("dragon.webp", "missing.webp"), origin))).status, 404);
});

test("Thornwing duel previews use the regular game build for both poses", t => {
  const directory = mkdtempSync(join(tmpdir(), "wyverwager-thornwing-preview-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  const module = "./build/aaaaaaaaaaaaaaaa/apps/web/src/main.js";
  writeFileSync(join(directory, "index.html"),
    `<head><script type="module" src="${module}"></script>  <meta name="offline-build" content="true">\n</head>`);
  const script = fileURLToPath(new URL("../scripts/art/preview-thornwing.mjs", import.meta.url));
  execFileSync(process.execPath, [script, directory]);
  for (const [name, direction] of [["right", "west"], ["down", "north"]]) {
    for (const damage of ["", "tail", "chest", "fallen"]) {
      const suffix = damage ? "-" + damage : "";
      const markup = readFileSync(join(directory, `thornwing-duel-${name}${suffix}.html`), "utf8");
      assert.equal(markup.match(/type="module" src="([^"]+)"/)?.[1], module);
      const [[, save]] = JSON.parse(markup.match(/const scratch = new Map\((.*)\);/)[1]);
      const { turns } = JSON.parse(save);
      const thornwing = turns.find(({ player, move }) =>
        player === "challenger" && move.placement?.dragon === "thorn").move.placement;
      assert.equal(thornwing.direction, direction);
      const cells = footprint(thornwing);
      const hits = turns.flatMap(({ player, move }) => player === "rival" && move.type === "firebolt"
        ? cells.filter(cell => cell.row === move.target.row && cell.column === move.target.column) : []);
      const expected = damage === "fallen" ? cells : damage === "chest" ? cells.slice(0, 1) : damage === "tail" ? cells.slice(1) : [];
      assert.deepEqual(hits, expected);
      assert.doesNotMatch(markup, /offline-build/);
      assert.doesNotMatch(markup, /thornwing-contact-shadow/);
    }
  }
});
