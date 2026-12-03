import LibcurlClient from "@mercuryworkshop/libcurl-transport";
import EpoxyClient from "@mercuryworkshop/epoxy-transport";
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

function setStatus(message, state = "pending") {
  statusText.textContent = message;
  statusDot.dataset.state = state;
}

function makeTransport(kind) {
  return kind === "epoxy"
    ? new EpoxyClient({ wisp: WISP_URL })
    : new LibcurlClient({ wisp: WISP_URL });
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

async function waitForServiceWorker(registration) {
  if (navigator.serviceWorker.controller) return navigator.serviceWorker.controller;
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      reject(new Error("Service worker did not take control. Reload the page and try again."));
    }, 12000);
    navigator.serviceWorker.addEventListener("controllerchange", () => {
      clearTimeout(timeout);
      resolve();
    }, { once: true });
    if (registration.active?.state === "activated" && navigator.serviceWorker.controller) {
      clearTimeout(timeout);
      resolve();
    }
  });
  return navigator.serviceWorker.controller;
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
  await navigator.serviceWorker.ready;
  const sw = await waitForServiceWorker(registration);
  if (!sw) throw new Error("No active service worker controls this page.");

  setStatus("Connecting to Wisp…");
  controller = new Controller({
    serviceworker: sw,
    transport: makeTransport(transportSelect.value),
    scramjetConfig: defaultConfigDev
  });
  await controller.wait();
  setStatus("Proxy ready", "ready");
}

transportSelect.addEventListener("change", () => {
  if (controller) controller.setTransport(makeTransport(transportSelect.value));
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
  setStatus("Proxy initialization failed", "error");
  errorBox.textContent = error.message || String(error);
});
