# Contributing

Thanks for your interest in contributing to DevAnyWhere UI!

## Repository layout

| Path | What lives there |
|---|---|
| `server/` | Express + WebSocket server (auth, database, providers, p2p-net module, …) |
| `src/` | Web client (Vite + React) |
| `shared/` | Brand single source (`shared/brand.js` — mirrored by `src/shared/brand.ts`, keep them in sync) |
| `public/` | Static assets |
| `scripts/` | Build helpers |
| `bundled-plugins/` | Plugins shipped with the app (each with its own LICENSE/ATTRIBUTION) |
| `design-proposals/` | UI design iterations (read-only reference material) |
| `docs/architecture/` | Architecture notes |

## Development setup

```bash
npm install
npm run dev          # server + client with HMR
```

Checks to run before opening a PR:

```bash
npm test             # server suite (node:test)
npm run test:client  # client suite (vitest)
npm run lint         # oxlint
npm run typecheck    # tsc --noEmit (client + server)
```

## Conventions

- **Commits**: Conventional Commits (enforced by commitlint), e.g. `feat(server): …`, `fix(client): …`.
- **Branches**: short-lived topic branches off `main`; keep `main` releasable.
- **License grant (inbound = outbound)**: by submitting a contribution you agree it is licensed under the project's license, AGPL-3.0-or-later. There is no CLA.
- **Upstream attribution**: this project is a fork of CloudCLI UI — attribution notices (see NOTICE) must be preserved; do not remove or obscure them.

## Reporting issues

- Bugs and feature requests: GitHub Issues.
- Security: **private** report via the Security tab (see [SECURITY.md](SECURITY.md)) — never a public issue.
