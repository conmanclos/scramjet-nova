import { cp, mkdir, rm } from "node:fs/promises";
import { resolve } from "node:path";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";

const copies = [
  [scramjetPath, resolve("public/scramjet")],
  [controllerPath, resolve("public/controller")]
];

for (const [source, destination] of copies) {
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });
  console.log(`[NOVA] Copied ${source} -> ${destination}`);
}
