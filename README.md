# DevAnyWhere UI

**A self-hosted web workbench for your coding agents.** Run the agent CLIs you already use (Claude Code, Codex, Cursor, Kimi Code, OpenCode, ZCode) on your own machine, and drive them from any browser — desktop, tablet, or phone.

> **Fork & license notice.** DevAnyWhere UI is a fork of **CloudCLI UI (https://github.com/siteboon/claudecodeui)**, modified and maintained by DevAnyWhereApp. It is not affiliated with, nor presented as, the original CloudCLI UI software. The whole project is licensed under **AGPL-3.0-or-later** together with the upstream Additional Terms — see [LICENSE](LICENSE) and [NOTICE](NOTICE).

[简体中文](#简体中文)

---

## What it is

A single-process Express + WebSocket server with a mobile-first web UI:

- **Six provider runtimes** — orchestrates the agent CLIs installed and signed in on the host (Claude Code, Codex, Cursor, Kimi Code, OpenCode, ZCode); BYOK: it uses *your* CLI logins, nothing is proxied through third parties.
- **Full workbench** — chat sessions with streaming transcripts, permission/approval cards, message steering and queueing, xterm terminal, file tree, git & worktree operations, browser automation, plugin system, scheduled messages.
- **Local-first state** — local SQLite (multi-user capable) with JWT auth; login is optional and off by default on loopback.
- **Runs anywhere Node runs** — a home server, a VPS, or your desktop.

## Requirements

- Node.js (see [.nvmrc](.nvmrc))
- One or more supported agent CLIs installed on the host

## Quick start

```bash
npm install
cp .env.example .env   # optional; defaults work on loopback
npm run dev            # server + web client with HMR
```

Then open http://localhost:5173 (Vite dev) — or run the production build:

```bash
npm run build
npm start              # serves on http://127.0.0.1:3001 by default
```

Useful commands:

| Command | Purpose |
|---|---|
| `npm test` | server test suite (node:test) |
| `npm run test:client` | client tests (vitest) |
| `npm run lint` | oxlint |
| `npm run typecheck` | tsc --noEmit (client + server) |

## Configuration

All configuration is via environment variables — see [.env.example](.env.example) for the full list. Key ones:

- `SERVER_PORT` (default `3001`), `HOST` (default `127.0.0.1`; set `0.0.0.0` only after enabling auth)
- `DATABASE_PATH` — location of the SQLite database

## Security note (please read)

The server stores **user-provided third-party credentials (BYOK tokens) in the local SQLite database in plaintext at rest**. The trust boundary is the host OS account: anyone who can read the database file can read those tokens. Keep the data directory permissions tight, enable login before exposing the server beyond loopback, and see [SECURITY.md](SECURITY.md) for the full threat model and how to report vulnerabilities.

## Documentation

- `docs/architecture/` — architecture notes
- [CONTRIBUTING.md](CONTRIBUTING.md) — development setup, tests, PR process
- [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)

## Trademark

"DevAnyWhere" and the project logos are trademarks of the project owner; the AGPL license does **not** grant trademark rights. See [TRADEMARK.md](TRADEMARK.md) for acceptable use. Trademark registration in the People's Republic of China is in progress (a first-to-file jurisdiction).

## License

[AGPL-3.0-or-later](LICENSE), including the upstream Additional Terms (Section 7): attribution to **CloudCLI UI (https://github.com/siteboon/claudecodeui)** must be preserved; modified versions must not be misrepresented as the original; the names "Siteboon" and "CloudCLI" may not be used for publicity. See [NOTICE](NOTICE).

---

## 简体中文

**一个自托管的 coding agent 工作台 Web 应用。** 把你在用的各家 agent CLI（Claude Code、Codex、Cursor、Kimi Code、OpenCode、ZCode）跑在自己的机器上，从任何浏览器（桌面/平板/手机）驱动它们。

> **血统与许可声明。** 本项目是 **CloudCLI UI（https://github.com/siteboon/claudecodeui）** 的 fork，由 DevAnyWhereApp 修改与维护，与原 CloudCLI UI 项目无关、亦非其原版。整个项目以 **AGPL-3.0-or-later** 许可（含上游附加条款）发布——见 [LICENSE](LICENSE) 与 [NOTICE](NOTICE)。

- **六家 provider 运行时**：编排宿主机上已安装并登录的 agent CLI（BYOK，用你自己的 CLI 登录态）
- **完整工作台**：流式会话、权限批准卡片、消息 steering 与排队、xterm 终端、文件树、git/worktree、浏览器自动化、插件系统、定时消息
- **本地优先**：本地 SQLite（支持多用户）+ JWT 认证；loopback 默认免登录
- **快速开始**：`npm install && npm run dev`，或 `npm run build && npm start`（默认 http://127.0.0.1:3001）
- **安全提示**：用户自带的第三方凭据（BYOK token）以明文存于本地 SQLite；信任边界是宿主机账户。对外开放前请先启用登录并阅读 [SECURITY.md](SECURITY.md)
- **商标**：「DevAnyWhere」名称与图形为商标，AGPL 许可证不授予商标权（[TRADEMARK.md](TRADEMARK.md)）；中国境内商标注册推进中
