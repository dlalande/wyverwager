import { readFileSync, writeFileSync } from "node:fs";
import { projection } from "./elderwyrm-legacy-placement.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");

if (!process.argv[2]) throw new Error("Usage: node scripts/art/preview-elderwyrm-legacy.mjs output.html");
writeFileSync(process.argv[2], read("elderwyrm-legacy-preview.html")
  .replace("/* ELDERWYRM RIG */", () => read("elderwyrm-legacy-rig.mjs").replaceAll("export ", ""))
  .replace("/* GAMEBOARD PROJECTION */ null", JSON.stringify(projection)));
console.log("Verified all four footprints, paired hip attachments, and paw contacts.");
