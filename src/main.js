import { defaultConfigDev } from "@mercuryworkshop/scramjet";
import { Controller } from "@mercuryworkshop/scramjet-controller";

const WISP_URLS = {
  libcurl: "wss://novawisp.duckdns.org/wisp-94f2f80450ee1f9b835fa5ec6d17ba917580295371a5d9dfcf72b6364686b6ed/",
  epoxy: "wss://novawisp.duckdns.org/epoxy-5bd241801aaf101de1eb2112f6cb914daddff0764a75fbe35f9fe4379484577f/"
};

const transportSelect = document.querySelector("#transport");
const retryButton = document.querySelector("#retry-connection");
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
let connectionSequence = 0;
let isConnecting = false;
let serviceWorkerRegistration;

function setStatus(message, state = "pending") {
  statusText.textContent = message;
  statusDot.dataset.state = state;
}

async function makeTransport(kind) {
  const module = kind === "epoxy"
    ? await import("@mercuryworkshop/epoxy-transport")
    : await import("@mercuryworkshop/libcurl-transport");
  const options = { wisp: WISP_URLS[kind] };
  if (kind === "epoxy") options.wisp_v2 = true;
  return new module.default(options);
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

async function connectTransport(kind) {
  const sequence = ++connectionSequence;
  isConnecting = true;
  transportSelect.disabled = true;
  retryButton.disabled = true;
  errorBox.textContent = "";
  setStatus(`Loading ${kind === "epoxy" ? "Epoxy" : "Libcurl"} transport…`);

  try {
    const transport = await makeTransport(kind);
    setStatus(`Connecting to ${kind === "epoxy" ? "Epoxy" : "Libcurl"} Wisp…`);
    await transport.init();
    if (sequence !== connectionSequence) return;

    if (controller) {
      controller.setTransport(transport);
    } else {
      const candidate = new Controller({
        serviceworker: await getActiveServiceWorker(serviceWorkerRegistration),
        transport,
        config: {
          scramjetPath: "/scramjet/scramjet.js",
          wasmPath: "/scramjet/scramjet.wasm",
          injectPath: "/controller/controller.inject.js"
        },
        scramjetConfig: defaultConfigDev
      });
      await candidate.wait();
      if (sequence !== connectionSequence) return;
      controller = candidate;
      proxyFrame = controller.createFrame(frame);
    }

    activeTransportKind = kind;
    transportSelect.value = kind;
    setStatus("Transport ready · Wisp tested on first request", "ready");
  } catch (error) {
    if (sequence === connectionSequence) {
      if (controller && activeTransportKind) transportSelect.value = activeTransportKind;
      setStatus("Wisp connection failed · retry or switch transport", "error");
      errorBox.textContent = error.message || String(error);
    }
    throw error;
  } finally {
    if (sequence === connectionSequence) {
      isConnecting = false;
      transportSelect.disabled = false;
      retryButton.disabled = false;
    }
  }
}

async function initialize() {
  if (!("serviceWorker" in navigator)) {
    throw new Error("This browser does not support service workers.");
  }
  if (!window.isSecureContext) {
    throw new Error("The proxy requires localhost or HTTPS.");
  }

  setStatus("Registering service worker…");
  serviceWorkerRegistration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
  await serviceWorkerRegistration.update();
  await getActiveServiceWorker(serviceWorkerRegistration);
  await connectTransport(transportSelect.value);
}

transportSelect.addEventListener("change", () => {
  if (isConnecting) return;
  connectTransport(transportSelect.value).catch((error) => {
    console.warn("[NOVA Proxy] transport connection failed:", error);
  });
});

retryButton.addEventListener("click", () => {
  if (isConnecting) return;
  const retry = serviceWorkerRegistration
    ? connectTransport(transportSelect.value)
    : initialize();
  retry.catch((error) => {
    console.warn("[NOVA Proxy] connection retry failed:", error);
    transportSelect.disabled = false;
    retryButton.disabled = false;
  });
});

async function navigate(value) {
  const raw = value.trim();
  if (!raw) {
    input.focus();
    return;
  }

  try {
    errorBox.textContent = "";
    const target = normalizeUrl(raw);
    if (!controller || !proxyFrame) {
      throw new Error("Connect to Wisp before opening a website. Use Retry or switch transport above.");
    }
    setStatus("Loading page…");
    await proxyFrame.go(target);
    currentUrl.textContent = target;
    input.value = target;
    document.querySelector("#browser").classList.add("visible");
    setStatus("Page loaded · Wisp connection successful", "ready");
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
  setStatus("Proxy initialization failed · retry or switch transport", "error");
  errorBox.textContent = error.message || String(error);
  transportSelect.disabled = false;
  retryButton.disabled = false;
});
