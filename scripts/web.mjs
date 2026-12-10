import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
import { networkInterfaces } from "node:os";
import { dirname, extname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const output = join(root, "dist");
const sources = ["apps/web/src", "packages/game-core/src"];
const html = "apps/web/index.html";
const contentTypes = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".jpg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
};

function collectFiles() {
  const files = new Map([["index.html", html]]);
  for (const source of sources) {
    const directory = join(root, source);
    for (const entry of readdirSync(directory, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile()) continue;
      const file = relative(root, join(entry.parentPath, entry.name)).split(sep).join("/");
      const asset = file.replace(/\.ts$/, ".js");
      if (contentTypes[extname(asset)]) files.set(asset, file);
    }
  }
  return files;
}

function readSource(file) {
  const data = readFileSync(join(root, file));
  return file.endsWith(".ts") ? stripTypeScriptTypes(data.toString()) : data;
}

function readPreviewAsset(file, asset) {
  try {
    return readFileSync(file);
  } catch (error) {
    // An open preview can request its first copy of a sprite after a new build replaces dist.
    const staleArtwork = asset.match(/^build\/[0-9a-f]{16}\/(apps\/web\/src\/assets\/[\w/-]+\.(?:webp|png))$/);
    if (error?.code !== "ENOENT" || !staleArtwork) throw error;
    const worker = readFileSync(join(output, "sw.js"), "utf8");
    const currentVersion = worker.match(/^const BUILD = "([0-9a-f]{16})";/)?.[1];
    if (!currentVersion) throw error;
    return readFileSync(join(output, "build", currentVersion, staleArtwork[1]));
  }
}

function build() {
  const files = [...collectFiles()].map(([asset, file]) => [asset, readSource(file)]);
  const worker = readFileSync(join(root, "apps/web/sw.js"), "utf8");
  const hash = createHash("sha256").update(worker);
  for (const [asset, data] of files) hash.update(asset).update(data);
  const version = hash.digest("hex").slice(0, 16);
  const prefix = "build/" + version;
  const cached = [];

  rmSync(output, { recursive: true, force: true });
  for (const [asset, data] of files) {
    const isIndex = asset === "index.html";
    const builtPath = isIndex ? asset : prefix + "/" + asset;
    const target = join(output, builtPath);
    mkdirSync(dirname(target), { recursive: true });
    if (isIndex) {
      let markup = data.toString().replace("</head>", '  <meta name="offline-build" content="true">\n</head>');
      for (const source of sources) {
        markup = markup.replaceAll("./" + source + "/", "./" + prefix + "/" + source + "/");
      }
      writeFileSync(target, markup);
    } else {
      writeFileSync(target, data);
    }
    cached.push(builtPath);
  }
  const script = "const BUILD = " + JSON.stringify(version) +
    ";\nconst FILES = " + JSON.stringify(cached) + ";\n" + worker;
  writeFileSync(join(output, "sw.js"), script);
  console.log("Built Wyverwager in " + output);
}

function serve(mode) {
  const production = mode === "preview";
  const browserTest = mode === "browser-test";
  const sourcesByAsset = production ? null : collectFiles();
  if (browserTest) {
    sourcesByAsset.set("regressions.html", "tests/regressions.html");
    sourcesByAsset.set("regressions.js", "tests/regressions.mjs");
    sourcesByAsset.set("duel-fixture.js", "tests/duel-fixture.mjs");
    sourcesByAsset.set("regression-duel.html", html);
  }
  const port = Number(process.env.PORT ?? (production ? 4173 : browserTest ? 4174 : 5173));
  const hosts = ["127.0.0.1"];
  const lanAddress = production && process.env.WYVERWAGER_LAN_ADDRESS;
  if (lanAddress) {
    const localAddresses = Object.values(networkInterfaces()).flat();
    if (!localAddresses.some(address => address?.family === "IPv4" && !address.internal && address.address === lanAddress)) {
      throw new Error("WYVERWAGER_LAN_ADDRESS must be a LAN IPv4 address assigned to this machine.");
    }
    hosts.push(lanAddress);
  }

  function handleRequest(request, response) {
    try {
      if (request.method !== "GET" && request.method !== "HEAD") {
        response.writeHead(405, { Allow: "GET, HEAD" }).end();
        return;
      }
      const pathname = new URL(request.url, "http://localhost").pathname;
      const asset = pathname === "/" ? "index.html" : pathname.slice(1);
      const file = production ? resolve(output, asset) : sourcesByAsset.get(asset);
      const contentType = contentTypes[extname(asset)];
      if (!file || !contentType || (production && !file.startsWith(output + sep))) {
        response.writeHead(404).end("Not found");
        return;
      }
      let data = production ? readPreviewAsset(file, asset) : readSource(file);
      if (browserTest && asset === "regression-duel.html") {
        data = data.toString().replace("<head>", `<head><script>
          const storage = window.frameElement?.regressionStorage ?? new Map();
          Object.defineProperty(window, "localStorage", { value: {
            getItem: key => storage.get(key) ?? null,
            setItem: (key, value) => storage.set(key, value),
            removeItem: key => storage.delete(key),
          } });
        </script>`);
      }
      response.writeHead(200, {
        "Content-Type": contentType,
        "Cache-Control": "no-cache",
        "X-Content-Type-Options": "nosniff",
      }).end(request.method === "HEAD" ? undefined : data);
    } catch (error) {
      if (error?.code === "ENOENT" || error?.code === "ENOTDIR") {
        response.writeHead(404).end("Not found");
        return;
      }
      response.writeHead(500).end("Unable to serve this file");
      console.error(error);
    }
  }

  for (const host of hosts) {
    const server = createServer(handleRequest);
    server.listen(port, host, () => {
      const url = "http://" + host + ":" + server.address().port;
      console.log("Wyverwager is at " + url);
      if (browserTest) console.log("Browser regressions are at " + url + "/regressions.html");
    });
  }
}

const mode = process.argv[2];
if (mode === "build") build();
else if (mode === "dev" || mode === "preview" || mode === "browser-test") serve(mode);
else {
  console.error("Use dev, build, preview, or browser-test.");
  process.exitCode = 1;
}
