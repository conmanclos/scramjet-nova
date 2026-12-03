import { cp, mkdir, rm, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";

const copies = [
  {
    source: scramjetPath,
    destination: resolve("public/scramjet"),
    required: ["scramjet.js", "scramjet.wasm"]
  },
  {
    source: controllerPath,
    destination: resolve("public/controller"),
    required: ["controller.api.js", "controller.inject.js", "controller.sw.js"]
  }
];

for (const { source, destination, required } of copies) {
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });

  for (const file of required) {
    const filePath = resolve(destination, file);
    try {
      const info = await stat(filePath);
      if (!info.isFile() || info.size === 0) throw new Error("empty or not a file");
    } catch {
      throw new Error(`Required Scramjet asset missing: ${filePath}`);
    }
  }

  console.log(`[NOVA] Copied and verified ${required.join(", ")}`);
}
