# NOVA Proxy

A local Scramjet 2.1 browser client with selectable Libcurl and Epoxy transports. Both transports use the existing NOVA Wisp WebSocket endpoint. This repository does not create, replace, or deploy a Wisp server.

## Requirements

- Node.js 22.12.0 or newer
- npm

## Install and run locally

```sh
npm install
npm test
npm run dev
```

Open http://127.0.0.1:4173.

Run `npm test` for Node regression checks covering pinned package versions, runtime extraction, script load order, controller asset paths, and service-worker routing. The GitHub Actions smoke test additionally builds the app, serves it through local Wrangler Pages, and checks the returned JavaScript and WebAssembly MIME types.

`npm install` downloads and extracts the pinned Scramjet npm packages into `node_modules`. The `predev` and `prebuild` hooks then copy the core, controller, and utilities browser distributions into ignored `public/scramjet/`, `public/controller/`, and `public/utils/` folders. They fail immediately if any required runtime file is missing or empty; Vite then carries those files into `dist/`.

## Run through local Wrangler Pages

```sh
npm run wrangler:local
```

This runs the Vite production build and then serves `dist/` locally at http://127.0.0.1:8788. It does not deploy, create a Worker, or require Cloudflare login.

## Existing endpoints

- Libcurl Wisp WebSocket: `wss://novawisp.duckdns.org/wisp-94f2f80450ee1f9b835fa5ec6d17ba917580295371a5d9dfcf72b6364686b6ed/`.
- Epoxy Wisp WebSocket: `wss://novawisp.duckdns.org/epoxy-5bd241801aaf101de1eb2112f6cb914daddff0764a75fbe35f9fe4379484577f/`.
- Each transport uses its own existing Wisp route; both are configured in `src/main.js`.
- Existing Epoxy HTTPS URL: not used as a transport constructor URL. The Scramjet 2.x Epoxy client is instantiated with the Wisp WebSocket URL; the HTTPS URL would only be appropriate if it serves a compatible browser module or another documented HTTP API. The app currently bundles the pinned npm transport package locally instead of guessing at the HTTPS endpoint's contents.

## Dependency versions

- `@mercuryworkshop/scramjet` 2.1.0
- `@mercuryworkshop/scramjet-controller` 0.1.0
- `@mercuryworkshop/libcurl-transport` 2.0.6
- `@mercuryworkshop/epoxy-transport` 3.0.2
- Vite 8.4.1
- Wrangler 4.170.0

Transport modules are dynamically imported, so the selected WebAssembly transport is loaded on demand rather than loading both transports during startup.

## Notes

- The first visit registers and activates the service worker. The controller can initialize against the active registration without waiting for the page to receive a controller-change event.
- Service workers require localhost or HTTPS.
- Generated vendor assets, build output, Wrangler state, and installed dependencies are ignored by Git.
- A package lockfile is not committed yet because dependency resolution has not been run in this environment.
