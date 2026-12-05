import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { stripTypeScriptTypes } from "node:module";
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
  const sourcesByAsset = production ? null : collectFiles();
  const port = Number(process.env.PORT ?? (production ? 4173 : 5173));
  createServer((request, response) => {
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
      const data = production ? readFileSync(file) : readSource(file);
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
  }).listen(port, "127.0.0.1", () => console.log("Wyverwager is at http://127.0.0.1:" + port));
}

const mode = process.argv[2];
if (mode === "build") build();
else if (mode === "dev" || mode === "preview") serve(mode);
else {
  console.error("Use dev, build, or preview.");
  process.exitCode = 1;
}
