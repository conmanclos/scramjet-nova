import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawnSync } from "node:child_process";

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), "utf8");

test("pins a compatible Scramjet 2.x transport set", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.equal(pkg.dependencies["@mercuryworkshop/scramjet"], "2.1.0");
  assert.equal(pkg.dependencies["@mercuryworkshop/scramjet-controller"], "0.1.0");
  assert.equal(pkg.dependencies["@mercuryworkshop/libcurl-transport"], "2.0.6");
  assert.equal(pkg.dependencies["@mercuryworkshop/epoxy-transport"], "3.0.2");
  assert.equal(pkg.devDependencies.vite, "8.4.1");
  assert.equal(pkg.devDependencies.wrangler, "4.170.0");
  assert.equal(pkg.engines.node, ">=22.12.0");
});

test("application and setup scripts parse as JavaScript modules", async () => {
  for (const path of ["src/main.js", "vite.config.js", "scripts/copy-vendor.mjs"]) {
    const result = spawnSync(process.execPath, ["--check", path], { encoding: "utf8" });
    assert.equal(result.status, 0, result.stderr || `Syntax check failed: ${path}`);
  }
});

test("loads the selected transport and can recover from a failed first connection", async () => {
  const source = await read("src/main.js");
  const html = await read("index.html");
  assert.match(source, /await import\("@mercuryworkshop\/epoxy-transport"\)/);
  assert.match(source, /await import\("@mercuryworkshop\/libcurl-transport"\)/);
  assert.match(source, /options\.wisp_v2 = true/);
  assert.match(source, /controller\.setTransport\(transport\)/);
  assert.match(source, /controller\.createFrame\(frame\)/);
  assert.match(source, /await proxyFrame\.go\(target\)/);
  assert.match(source, /retryButton\.addEventListener\("click"/);
  assert.match(source, /serviceWorkerRegistration = await navigator\.serviceWorker\.register\("\/sw\.js"/);
  assert.match(source, /transportSelect\.addEventListener\("change"/);
  assert.match(source, /connectTransport\(transportSelect\.value\)/);
  assert.match(source, /Wisp connection failed · retry or switch transport/);
  assert.match(source, /Transport ready · Wisp tested on first request/);
  assert.match(source, /Page loaded · Wisp connection successful/);
  assert.doesNotMatch(source, /Proxy ready · Wisp connected/);
  assert.match(source, /transportSelect\.value = activeTransportKind/);
  assert.match(html, /id="retry-connection"/);
  assert.match(html, /option value="epoxy" selected/);
  assert.doesNotMatch(source, /frame\.src\s*=\s*controller\.prefix/);
  assert.equal((source.match(/await transport\.init\(\)/g) || []).length, 1);
  assert.match(source, /wss:\/\/novawisp\.duckdns\.org\/wisp-/);
  assert.match(source, /wss:\/\/novawisp\.duckdns\.org\/epoxy-/);
});

test("copies and verifies all Scramjet runtime assets before dev and build", async () => {
  const pkg = JSON.parse(await read("package.json"));
  const copyScript = await read("scripts/copy-vendor.mjs");
  assert.match(pkg.scripts.predev, /copy-vendor\.mjs/);
  assert.match(pkg.scripts.prebuild, /copy-vendor\.mjs/);
  for (const file of ["scramjet.js", "scramjet.wasm", "controller.api.js", "controller.inject.js", "controller.sw.js"]) {
    assert.ok(copyScript.includes(file), `Missing asset check for ${file}`);
  }
});

test("service worker routes Scramjet requests through the controller", async () => {
  const source = await read("public/sw.js");
  assert.match(source, /importScripts\("\/controller\/controller\.sw\.js"\)/);
  assert.match(source, /\$scramjetController\.shouldRoute\(event\)/);
  assert.match(source, /\$scramjetController\.route\(event\)/);
});

test("local Wrangler command serves Pages and never deploys", async () => {
  const pkg = JSON.parse(await read("package.json"));
  assert.match(pkg.scripts["wrangler:local"], /pages dev dist/);
  assert.doesNotMatch(pkg.scripts["wrangler:local"], /deploy/);
  assert.match(pkg.scripts["wrangler:local"], /127\.0\.0\.1/);
});
