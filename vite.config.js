import { defineConfig } from "vite";
import { viteStaticCopy } from "vite-plugin-static-copy";
import { scramjetPath } from "@mercuryworkshop/scramjet/path";
import { controllerPath } from "@mercuryworkshop/scramjet-controller/path";

export default defineConfig({
  plugins: [
    viteStaticCopy({
      structured: false,
      targets: [
        { src: scramjetPath + "/*", dest: "scramjet" },
        { src: controllerPath + "/*", dest: "controller" }
      ]
    })
  ],
  server: { host: "127.0.0.1", port: 4173, strictPort: true },
  preview: { host: "127.0.0.1", port: 4173, strictPort: true }
});
