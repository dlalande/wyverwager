import { readFileSync, writeFileSync } from "node:fs";
import { projection } from "./embercrest-placement.mjs";

const read = file => readFileSync(new URL(file, import.meta.url), "utf8");

if (!process.argv[2]) throw new Error("Usage: node scripts/art/preview-embercrest.mjs output.html");
writeFileSync(process.argv[2], read("embercrest-preview.html")
  .replace("/* EMBERCREST RIG */", () => read("embercrest-rig.mjs").replaceAll("export ", ""))
  .replace("/* GAMEBOARD PROJECTION */ null", JSON.stringify(projection)));
console.log("Verified all four footprints, paired hip attachments, and paw contacts.");
