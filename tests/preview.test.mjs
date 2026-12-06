import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { once } from "node:events";
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { test } from "node:test";

test("the running preview serves new assets after a rebuild", { timeout: 10000 }, async t => {
  const directory = mkdtempSync(join(tmpdir(), "wyverwager-preview-test-"));
  t.after(() => rmSync(directory, { recursive: true, force: true }));
  for (const path of ["scripts", "apps/web/src", "packages/game-core/src"]) {
    mkdirSync(join(directory, path), { recursive: true });
  }
  const script = join(directory, "scripts/web.mjs");
  cpSync(new URL("../scripts/web.mjs", import.meta.url), script);
  cpSync(new URL("../apps/web/sw.js", import.meta.url), join(directory, "apps/web/sw.js"));
  writeFileSync(join(directory, "apps/web/index.html"),
    '<head><link rel="stylesheet" href="./apps/web/src/style.css"><script type="module" src="./apps/web/src/main.js"></script></head>');

  function build(revision) {
    writeFileSync(join(directory, "apps/web/src/main.ts"), `export const revision = ${revision};`);
    writeFileSync(join(directory, "apps/web/src/style.css"), `:root { --revision: ${revision}; }`);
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
    assert.equal(paths.length, 2);
    for (const path of paths) {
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
});
