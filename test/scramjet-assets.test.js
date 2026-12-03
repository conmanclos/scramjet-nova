import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("Scramjet core, controller, utilities and transports are pinned", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.dependencies["@mercuryworkshop/scramjet"], "2.1.0");
  assert.equal(pkg.dependencies["@mercuryworkshop/scramjet-controller"], "0.1.0");
  assert.equal(pkg.dependencies["@mercuryworkshop/scramjet-utils"], "0.1.0");
  assert.equal(pkg.dependencies["@mercuryworkshop/libcurl-transport"], "2.0.6");
  assert.equal(pkg.dependencies["@mercuryworkshop/epoxy-transport"], "3.0.2");
});

test("vendor extraction copies and verifies every browser runtime file", async () => {
  const script = await read("scripts/copy-vendor.mjs");
  for (const asset of [
    "scramjet.js", "scramjet.wasm",
    "controller.api.js", "controller.inject.js", "controller.sw.js",
    "scramjet-utils.js"
  ]) assert.ok(script.includes(asset), `missing extraction check for ${asset}`);
  assert.match(script, /Extracted and verified/);
});

test("HTML loads Scramjet runtime scripts in dependency order", async () => {
  const html = await read("index.html");
  const core = html.indexOf('/scramjet/scramjet.js');
  const controller = html.indexOf('/controller/controller.api.js');
  const utils = html.indexOf('/utils/scramjet-utils.js');
  assert.ok(core >= 0 && controller > core && utils > controller);
});

test("controller config points to the extracted core and injection assets", async () => {
  const source = await read("src/main.js");
  assert.match(source, /scramjetPath:\s*"\/scramjet\/scramjet\.js"/);
  assert.match(source, /wasmPath:\s*"\/scramjet\/scramjet\.wasm"/);
  assert.match(source, /injectPath:\s*"\/controller\/controller\.inject\.js"/);
});

test("root service worker imports controller runtime and only routes Scramjet requests", async () => {
  const sw = await read("public/sw.js");
  assert.match(sw, /importScripts\("\/controller\/controller\.sw\.js"\)/);
  assert.match(sw, /shouldRoute\(event\)/);
  assert.match(sw, /route\(event\)/);
});

test("Libcurl and Epoxy use their distinct existing Wisp routes", async () => {
  const source = await read("src/main.js");
  assert.match(source, /libcurl:\s*"wss:\/\/novawisp\.duckdns\.org\/wisp-[a-f0-9]+\//);
  assert.match(source, /epoxy:\s*"wss:\/\/novawisp\.duckdns\.org\/epoxy-[a-f0-9]+\//);
  assert.match(source, /wisp:\s*WISP_URLS\[kind\]/);
});
