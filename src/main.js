import { defaultConfigDev } from "@mercuryworkshop/scramjet";
import { Controller } from "@mercuryworkshop/scramjet-controller";

const WISP_URL = "wss://novawisp.duckdns.org/wisp-94f2f80450ee1f9b835fa5ec6d17ba917580295371a5d9dfcf72b6364686b6ed/";

const transportSelect = document.querySelector("#transport");
const statusText = document.querySelector("#status-text");
const statusDot = document.querySelector("#status-dot");
const errorBox = document.querySelector("#error");
const form = document.querySelector("#go-form");
const input = document.querySelector("#url");
const frame = document.querySelector("#proxy-frame");
const currentUrl = document.querySelector("#current-url");
let controller;
let activeTransportKind;
let transportChangeSequence = 0;

function setStatus(message, state = "pending") {
  statusText.textContent = message;
  statusDot.dataset.state = state;
}

async function makeTransport(kind) {
  // Load only the selected WebAssembly transport; don't download both at startup.
  const module = kind === "epoxy"
    ? await import("@mercuryworkshop/epoxy-transport")
    : await import("@mercuryworkshop/libcurl-transport");
  const Transport = module.default;
  return new Transport({ wisp: WISP_URL });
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
  await navigator.serviceWorker.ready;
  const active = navigator.serviceWorker.controller ?? registration.active;
  if (!active || active.state !== "activated") {
    throw new Error("The Scramjet service worker did not activate. Check /sw.js and /controller/controller.sw.js.");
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
    scramjetConfig: defaultConfigDev
  });
  await controller.wait();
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

function navigate(value) {
  try {
    errorBox.textContent = "";
    const target = normalizeUrl(value);
    if (!controller) throw new Error("Proxy is still initializing.");
    currentUrl.textContent = target;
    input.value = target;
    frame.src = controller.prefix + encodeURIComponent(target);
    document.querySelector("#browser").classList.add("visible");
  } catch (error) {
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
