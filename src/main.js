import { defaultConfigDev } from "@mercuryworkshop/scramjet";
import { Controller } from "@mercuryworkshop/scramjet-controller";

const WISP_URLS = {
  libcurl: "wss://novawisp.duckdns.org/wisp-94f2f80450ee1f9b835fa5ec6d17ba917580295371a5d9dfcf72b6364686b6ed/",
  epoxy: "wss://novawisp.duckdns.org/epoxy-5bd241801aaf101de1eb2112f6cb914daddff0764a75fbe35f9fe4379484577f/"
};

const transportSelect = document.querySelector("#transport");
const statusText = document.querySelector("#status-text");
const statusDot = document.querySelector("#status-dot");
const errorBox = document.querySelector("#error");
const form = document.querySelector("#go-form");
const input = document.querySelector("#url");
const frame = document.querySelector("#proxy-frame");
const currentUrl = document.querySelector("#current-url");
let controller;
let proxyFrame;
let activeTransportKind;
let transportChangeSequence = 0;

function setStatus(message, state = "pending") {
  statusText.textContent = message;
  statusDot.dataset.state = state;
}

async function makeTransport(kind) {
  const module = kind === "epoxy"
    ? await import("@mercuryworkshop/epoxy-transport")
    : await import("@mercuryworkshop/libcurl-transport");
  return new module.default({ wisp: WISP_URLS[kind] });
}

function normalizeUrl(value) {
  const raw = value.trim();
  if (!raw) throw new TypeError("Enter a website or search query.");
  const candidate = /^[a-z][a-z\d+.-]*:\/\//i.test(raw)
    ? raw
    : (/^[\w.-]+\.[a-z]{2,}([/:?#]|$)/i.test(raw)
      ? `https://${raw}`
      : `https://www.google.com/search?q=${encodeURIComponent(raw)}`);
  const parsed = new URL(candidate);
  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new TypeError("Only HTTP and HTTPS websites are supported.");
  }
  return parsed.href;
}

async function getActiveServiceWorker(registration) {
  // Do not prefer navigator.serviceWorker.controller: it may still be an older
  // root-scope worker (for example, NOVA's previous sw.ts worker).
  let worker = registration.installing ?? registration.waiting ?? registration.active;
  if (!worker) {
    throw new Error("The /sw.js registration has no installing, waiting, or active worker.");
  }

  if (worker.state !== "activated") {
    await new Promise((resolve, reject) => {
      const onStateChange = () => {
        if (worker.state === "activated") {
          worker.removeEventListener("statechange", onStateChange);
          resolve();
        } else if (worker.state === "redundant") {
          worker.removeEventListener("statechange", onStateChange);
          reject(new Error("The /sw.js worker became redundant before activation."));
        }
      };
      worker.addEventListener("statechange", onStateChange);
      onStateChange();
    });
  }

  const active = registration.active;
  if (!active || active.state !== "activated") {
    throw new Error("The /sw.js registration did not expose an activated worker.");
  }
  const workerUrl = new URL(active.scriptURL);
  if (workerUrl.origin !== location.origin || workerUrl.pathname !== "/sw.js") {
    throw new Error(`Wrong service worker controls the root scope: ${workerUrl.pathname}. Expected /sw.js.`);
  }
  return active;
}

async function initialize() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser does not support service workers.");
  }
  if (!window.isSecureContext) {
    throw new Error("The proxy requires localhost or HTTPS.");
  }

  setStatus("Registering service worker…");
  const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  // Force an update check so an older worker at the same root scope is replaced.
  await registration.update();
  const sw = await getActiveServiceWorker(registration);

  transportSelect.disabled = true;
  const selectedKind = transportSelect.value;
  setStatus("Loading " + (selectedKind === "epoxy" ? "Epoxy" : "Libcurl") + " transport…");
  const transport = await makeTransport(selectedKind);
  setStatus("Connecting to Wisp…");
  await transport.init();
  controller = new Controller({
    serviceworker: sw,
    transport,
    config: {
      scramjetPath: "/scramjet/scramjet.js",
      wasmPath: "/scramjet/scramjet.wasm",
      injectPath: "/controller/controller.inject.js"
    },
    scramjetConfig: defaultConfigDev
  });
  await controller.wait();
  // Scramjet only routes requests for frames registered with the controller.
  // Assigning iframe.src directly bypasses this registration entirely.
  proxyFrame = controller.createFrame(frame);
  activeTransportKind = selectedKind;
  transportSelect.disabled = false;
  setStatus("Proxy ready · Wisp connected", "ready");
}

transportSelect.addEventListener("change", async () => {
  if (!controller) return;
  const sequence = ++transportChangeSequence;
  const selected = transportSelect.value;
  transportSelect.disabled = true;
  setStatus("Switching to " + (selected === "epoxy" ? "Epoxy" : "Libcurl") + "…");
  try {
    const transport = await makeTransport(selected);
    await transport.init();
    if (sequence !== transportChangeSequence) return;
    controller.setTransport(transport);
    activeTransportKind = selected;
    setStatus("Proxy ready · Wisp connected", "ready");
  } catch (error) {
    if (sequence !== transportChangeSequence) return;
    transportSelect.value = activeTransportKind;
    setStatus("Transport switch failed", "error");
    errorBox.textContent = error.message || String(error);
  } finally {
    transportSelect.disabled = false;
  }
});

async function navigate(value) {
  try {
    errorBox.textContent = "";
    const target = normalizeUrl(value);
    if (!controller || !proxyFrame) throw new Error("Proxy is still initializing.");
    setStatus("Loading page…");
    await proxyFrame.go(target);
    currentUrl.textContent = target;
    input.value = target;
    document.querySelector("#browser").classList.add("visible");
    setStatus("Proxy ready · Wisp connected", "ready");
  } catch (error) {
    console.error("[NOVA Proxy] navigation failed:", error);
    setStatus("Page failed to load", "error");
    errorBox.textContent = error.message || String(error);
  }
}

form.addEventListener("submit", (event) => {
  event.preventDefault();
  navigate(input.value);
});

document.querySelector("#home").addEventListener("click", () => {
  frame.removeAttribute("src");
  currentUrl.textContent = "New tab";
  document.querySelector("#browser").classList.remove("visible");
  input.focus();
});

initialize().catch((error) => {
  console.error("[NOVA Proxy] initialization failed:", error);
  transportSelect.disabled = false;
  setStatus("Proxy initialization failed", "error");
  errorBox.textContent = error.message || String(error);
});
