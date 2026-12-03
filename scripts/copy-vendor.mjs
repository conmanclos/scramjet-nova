import { cp, mkdir, rm, stat } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, resolve } from "node:path";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";

const require = createRequire(import.meta.url);

const copies = [
  {
    name: "Scramjet core",
    source: scramjetPath,
    destination: resolve("public/scramjet"),
    required: ["scramjet.js", "scramjet.wasm"]
  },
  {
    name: "Scramjet controller",
    source: controllerPath,
    destination: resolve("public/controller"),
    required: ["controller.api.js", "controller.inject.js", "controller.sw.js"]
  },
  {
    name: "Scramjet utilities",
    source: dirname(require.resolve("@mercuryworkshop/scramjet-utils")),
    destination: resolve("public/utils"),
    required: ["scramjet-utils.js"]
  }
];

for (const { name, source, destination, required } of copies) {
  await rm(destination, { recursive: true, force: true });
  await mkdir(destination, { recursive: true });
  await cp(source, destination, { recursive: true, force: true });

  for (const file of required) {
    const filePath = resolve(destination, file);
    let info;
    try {
      info = await stat(filePath);
    } catch {
      throw new Error(
        `Required ${name} browser asset missing after package extraction: ${filePath}. ` +
        `Resolved package directory: ${source}`
      );
    }
    if (!info.isFile() || info.size === 0) {
      throw new Error(`Required ${name} browser asset is empty or not a file: ${filePath}`);
    }
  }

  console.log(`[NOVA] Extracted and verified ${name}: ${required.join(", ")}`);
}
