# NOVA Proxy

A local Scramjet 2.x browser client with a Wrangler Pages development path. It connects to the existing NOVA Wisp endpoint; it does not create or deploy a Wisp server.

## Local development

Requirements: Node.js 20+ and npm.

```sh
npm install
npm run dev
```

Open http://127.0.0.1:4173.

## Run through local Wrangler

```sh
npm run wrangler:local
```

This builds the static site and runs `wrangler pages dev dist` locally on http://127.0.0.1:8788. It does not deploy or require Cloudflare login.

## Existing network endpoints

- Wisp WebSocket: configured in `src/main.js`.
- Epoxy transport uses that Wisp WebSocket endpoint when selected in code.
- The separate Epoxy HTTPS URL is not used as a transport constructor URL; EpoxyClient accepts a Wisp WebSocket URL.

## Notes

The first request installs and activates the service worker. Use localhost; service workers require a secure context. This repository contains package declarations, not a vendored copy of npm packages. `npm install` resolves the pinned dependencies and creates `package-lock.json` on the local machine.
