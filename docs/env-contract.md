# The host ↔ component environment contract

Every name the desktop host puts into the component's process environment, and
every name the component reads back out of it — one table, one set of rules.

Read this before adding, renaming, or removing an environment variable on either
side. The host's half of this contract is enforced in the host repository; this
file is the component's half and the shared record both halves are checked
against.

**Why this file exists.** Both repositories invented these names independently
and neither could see the other's source, so the contract drifted silently: the
host injected one name nobody read, and never injected a name the component
reported as a fact. That audit is
DevAnyWhere-v3#18
(host side) and #22
(this side). The names below were chosen by *consumer*: the component already
read them, with tests, so the host aligned to the component rather than the
other way round.

**Relationship to the host's copy.** The host repository carries its own
`docs/env-contract.md`, and that file owns the **injected set** — which names
`componentEnv()` exports, with the host-side gates that keep the set closed.
This file is the **component-side record**: the read points, the defaults this
side falls back to, and the tests that pin them. The two tables describe the
same contract from the two ends and must agree; a change to either updates both
in the same batch (rule 3 below). Where they disagree on a *name* or a
*default*, the host's file decides, because the host is the one injecting —
but the host cannot see this repository's test coverage, which is why this file
exists rather than being a pointer.

**Scope.** The contract covers the entry point the host spawns —
`runtime-profile.json` → `entry`, currently `dist-server/server/index.js` — and
the auth route the host calls on it. The component's own Electron shell
(`electron/`) has a separate namespace (`ELECTRON_*`, `DEVANYWHERE_DESKTOP_*`,
`DEVANYWHERE_SERVER_*`); those names are internal to this repository and are not
part of the host contract. The same applies to the one name a launcher sets for
the process it hands over to, `DEVANYWHERE_LAUNCH_HANDOFF` (see "The update
channel" below): the component sets it for its own child, so no host injects it.

**On citations.** Claims below are anchored to a file path plus a symbol name.
Line numbers are deliberately not used — they go stale, symbol names do not.

## The contract

| Name | Set by | Read by | Meaning | Unset default | First ships in |
| --- | --- | --- | --- | --- | --- |
| `DEVANYWHERE_HOME` | host (`componentEnv()`) | `getConfigDir()` | Config root; isolates this install's state from other installs and from v2's `~/.devanywhere` | `~/.devanywhere` | next release (unreleased at `v3.0.0`) |
| `DEVANYWHERE_INSTALL_MODE` | host (`componentEnv()`), and this repository's Electron shell when it spawns the runtime | `resolveInstallMode()` | How the running component was installed: `npm` \| `component` \| `dev` | `npm` | next release (unreleased at `v3.0.0`) |
| `DVA_COMPONENT_HOST` | host (`componentEnv()`) | CLI `resolveUpdateFact()` | `1` = embedded in a host; the host owns updates | standalone | next release (unreleased at `v3.0.0`) |
| `DVA_NO_UPDATE_CHECK` | host (`componentEnv()`), or a user who opts out | CLI `start` | `1` = skip the startup component update | update runs | next release (unreleased at `v3.0.0`) |
| `DVA_AUTO_LOGIN_TOKEN` | host, only when it minted one | `readAutoLoginToken` → `loginWithTicket()` | Ticket for `GET /api/auth/auto`; the component stays the one that decides to accept it | always `403` | `v3.0.0` |
| `SERVER_PORT` | host (`startComponent()`) | server bootstrap | Port the HTTP + WebSocket server listens on | `3001` | `v3.0.0` |
| `HOST` | host (`startComponent()`, loopback) | server bootstrap | Interface the server binds | `127.0.0.1` (loopback since 2026-11-05; was `0.0.0.0`) | `v3.0.0` |
| `DVA_CODEX_PATH` | an operator, or a host that probes for the user's own CLI (**no host does today**) | `resolveCodexExecutable()` in `server/shared/codex-cli-path.ts` | Path to a `codex` binary the Codex runtime should spawn instead of the packaged engine | packaged engine | `v3.37.3` (component side only) |
| `DVA_SUPERVISOR` | host (`componentEnv()`) or the p2p-net CLI's workbench agent | `resolveSupervisor()` in `server/shared/instanceRegistry.ts` | Who supervises this process: `host` \| `p2p-net`; unset = `none` (legacy standalone). Feeds the machine-level instance registry's precedence (`host` > `p2p-net` > `none`) | `none` | next release (unreleased) |

"Next release" means: the commit is on `main`, no tag contains it, and `v3.0.0`
predates it. Verified with `git tag --contains <commit>`. The tag boundary
matters for more than bookkeeping: the artifacts currently in the published
manifest for `mac-x64`, `mac-arm64`, and `win-x64` were built before
`DEVANYWHERE_HOME` and `DEVANYWHERE_INSTALL_MODE` existed, so those three
ignore both names entirely — injecting them changes nothing until a component
release is republished. The host's audit (its own `docs/env-contract.md`, with
per-artifact sha256 evidence) is what gates that; do not assume the newest
source explains the running artifact.

## Each name in detail

### `DEVANYWHERE_HOME` — where the component keeps its state

The host injects the directory it has allocated for this install
(`componentEnv()` in the host's `APP/manager/src/paths.js`, mirrored by the
Tauri shell in `APP/src-tauri/src/manager.rs`). The host declares the name it
uses in its own `APP/manager/runtime-profile.json`
(`componentHomeEnv`), so the two repositories agree on the name in a file, not
in a comment.

The component resolves it in exactly one place, `getConfigDir()` in
`server/shared/utils.ts`, and every config-root consumer goes through that
function: the `local-server.json` marker path and the assets store
(`server/index.ts`, `server/shared/image-attachments.ts`), the default `auth.db`
(`server/modules/database/connection.ts`), the plugins directory and registry
(`server/modules/plugins/plugin-registry.service.ts`), browser-use profiles
(`server/modules/browser-use/browser-use.service.ts`), and `providers.json`
(`server/modules/dva/provider-resolver.ts`).

Resolution rules, all covered by `server/shared/tests/config-home.test.ts`:

- the value is trimmed; blank or whitespace-only counts as **unset**;
- a relative value is resolved to an absolute path (`path.resolve`), i.e. against
  the component's working directory, which the host sets to the version
  directory;
- explicit overrides keep precedence above it: `DATABASE_PATH`,
  `WORKSPACES_ROOT`, `DVA_PROVIDERS_JSON`.

`server/load-env.ts` cannot import `shared/utils.ts` (it runs before `.env` is
loaded and is copied standalone into test fixtures), so it re-implements the
same resolution for the `DATABASE_PATH` default. The two must agree; the
bootstrap copy is covered by the second half of `config-home.test.ts`.

**Readable fact:** the marker file the host polls is
`<DEVANYWHERE_HOME>/local-server.json`. Its *location* is the proof that the
redirection took — a component that ignored `DEVANYWHERE_HOME` would write to
`~/.devanywhere` and the host would wait forever.

### `DEVANYWHERE_INSTALL_MODE` — how this component was installed

The host declares `component` (it installed the component itself, from the
manifest), and this repository's Electron shell declares the same value for the
runtime it installs and spawns (`electron/localServer.js`). Both are the same fact:
a desktop app installed this component and owns its lifetime. The value space is
owned by the component:
`INSTALL_MODE_DECLARATIONS` in `server/shared/utils.ts` accepts `npm`,
`component`, and `dev`; anything else — unset, blank, unknown, wrong case —
falls back to `npm`, which is byte-for-byte the behavior before hosts could
declare a mode. Surrounding whitespace is tolerated.

`resolveInstallMode()` is evaluated once at bootstrap in `server/index.ts` and
reported to two readers:

- `GET /health` → `installMode` (the host's liveness probe and its own state file);
- `local-server.json` → `installMode`.

The host only began injecting this name with
DevAnyWhere-v3#18;
before that a component embedded in a host declared itself `npm`, which is a
false fact of exactly the kind this table exists to prevent — the value looked
plausible and nothing failed.

**Readable fact:** those two fields. They are the only place the host can learn
how the running component was installed, and the host copies `installMode` out
of `/health` into its own state, so a wrong input becomes a wrong fact in the
host's UI and command output — not a crash. That is why the value has a test.

The same two carriers now record the running **version** as well: `/health.version`
has always been there (the host reads it for its own state), and since v3.37.3 the
marker carries `version` too. That second one is not for the host — it is for any
shell that finds a marker and has to decide whether the process behind it is its
own. Adopting a server by "it answered `/health`" alone is how one installation
ends up driving another, so the claim now requires a live pid **and** an exact
version match (`electron/localServer.js`, pinned by
`electron/localServerMarker.test.js`); a marker without a version is refused the
same way a state root without a badge is.

Since the instance registry landed (docs/instance-registry.md), `/health` also
carries `instanceId`: a per-boot uuid that is the identity half of the
registry's liveness probe. The value is not part of the host contract — the
host never matches on it — but it must remain exactly the identity the
registry entry records, or a running instance would read as dead and a second
server could claim the machine.

The mode also decides who owns an upgrade (`resolveComponentUpdateOwner()`):
`component` means "a desktop app installed me", so that app owns activation — the
component must not replace itself from the download channel, and the panel's update
endpoint answers 409 instead of installing. `npm` (the default, and what a
standalone install reports) owns its own updates; `dev` refuses them and points at
git. See `docs/version-lifecycle.md` §四.

### `DVA_COMPONENT_HOST` — "you are embedded"

Set to `1` by the host, read by the CLI's `resolveUpdateFact()` in
`server/modules/cli/cli.service.ts` with a strict `=== '1'` comparison: any
other value, including `0` and `true`, means standalone.

Effect: `devanywhere-ui update --check --json` answers with `context: 'host'`
and `actionRequired: 'host'`. This distinction is load-bearing — in host context
the correct action is *never* "update yourself": the host's process PATH has no
package manager, and the host owns activation. A standalone answer there would
send the user or an agent to do something that cannot work.

The same flag decides the owner of an update without asking anyone
(`resolveComponentUpdateOwner()` in `shared/componentInstaller.js`): in host
context the component neither installs anything nor hands over to an installed
version. Nothing is even read from the network to answer the check, because the
answer does not depend on it.

### `DVA_NO_UPDATE_CHECK` — "do not touch the update channel at startup"

Set to `1` by the host (and by any user who wants the probe off), read by the
CLI's `start` command in `server/modules/cli/cli.service.ts`, also strictly
`=== '1'`. It suppresses the silent startup update: the manifest read *and* the
install that follows it. That channel is the component manifest read by
`shared/componentInstaller.js` from `brand.componentManifestUrl` (overridable via
`DEVANYWHERE_COMPONENT_MANIFEST_URL`). In the open-source build the brand default
is intentionally empty — the update channel is disabled, and operators inject
their own manifest URL at build time.
`--no-update-check` is the per-invocation equivalent.

Default: the background update runs, exactly as the probe did before the variable
existed. It is rate-limited to once per six hours and never installs in host
context (see the ownership rule in `docs/version-lifecycle.md` §四).

### `DEVANYWHERE_LAUNCH_HANDOFF` — "someone already handed this over to you"

Set by the component's own launcher for the process it hands over to
(`server/modules/cli/cli.module.ts`, `handOver`), never by a host. Its value is the
installed version that was activated.

A launcher starts the newest installed version instead of running its own copy —
that is the switch half of an upgrade (`docs/version-lifecycle.md` §四). The guard
exists so the hand-over cannot repeat: a version directory whose name disagrees
with the `package.json` inside it would otherwise make every launch hand over to
the same tree again, forever. A component that sees this name runs itself and
never hands over.

### `DVA_AUTO_LOGIN_TOKEN` — the host's auto-login ticket

The host sets this only when it minted a ticket (`startComponent()` in the
host's `APP/manager/src/lifecycle.js` adds it only for a non-empty value, so an
empty string can never be mistaken for one).

The component read point is the wiring in `server/modules/auth/auth.module.ts`
(`readAutoLoginToken: () => process.env.DVA_AUTO_LOGIN_TOKEN`), which feeds
`authService.loginWithTicket()` and is exposed as
`GET /api/auth/auto?ticket=…`:

- variable unset or blank → `403`, always (secure default);
- ticket mismatch → `403`, compared with `timingSafeEqual` (no length oracle);
- ticket matches, no user exists yet → `409`;
- ticket matches and a user exists → `200`, HTML that writes the minted JWT to
  `localStorage['auth-token']` and redirects.

**The component decides.** The host injects a value; it does not assert that it
will be accepted. The route's job is to be the authority on acceptance.

### `SERVER_PORT` and `HOST` — where to listen

The host injects the port it offered on a free socket and `HOST=127.0.0.1`, then
reads back the component's own report of what it actually bound
(invariant 3 of the host constitution: the component's fact file is the only
authority).

The server bootstrap in `server/index.ts` reads `SERVER_PORT` (falling back to
`3001`) and `HOST` (falling back to `127.0.0.1`). Two details matter:

- The bootstrap reads `SERVER_PORT` only. The legacy `PORT` name is honored by
  the CLI (`server/modules/cli/cli.service.ts`, which copies `PORT` into
  `SERVER_PORT` before starting the server), by the dev server in
  `vite.config.js`, and defensively by
  `server/modules/browser-use/browser-use.service.ts`; the bootstrap itself does
  not read it. A host that spawned the entry point with only `PORT` set would
  get `3001` and never notice.
- **The unset `HOST` default binds loopback** (`127.0.0.1`, owner security
  ruling 2026-11-05; before it the default was `0.0.0.0`, which published the
  workbench to the LAN — a deliberate breaking change, release-noted per rule 4
  in the changelog). LAN exposure is an explicit opt-in: the desktop shell's
  "allow LAN access" setting (`exposeLocalServerOnNetwork`, which injects
  `0.0.0.0` itself in `electron/localServer.js`), or an operator-set
  `HOST=0.0.0.0`. The host still *always* injects loopback (`startComponent()`
  predates the ruling and does not change); the unset default now matches it,
  so a component that misses the injection no longer silently publishes the
  workbench to the LAN.

**Readable fact:** `local-server.json` → `host`, `port`, `url`. The `url` is
built through `getConnectableHost()` (`shared/networkHosts.js`), which maps
wildcard and loopback addresses to `localhost` so the URL stays usable in a
browser. The host polls this file; it is the answer, not the injection.

## Names that must not exist

`DEVANYWHERE_COMPONENT_HOST` — the host injected it and **nobody read it**. It
was a dead variable: it looked exactly like a working contract on the injecting
side and had no effect on the reading side, and the component never even
contained the string.

The canonical marker is `DVA_COMPONENT_HOST` (already read on this side, with
tests). The host PR that injects the canonical set removes
`DEVANYWHERE_COMPONENT_HOST`; it must not be kept "just in case". If a name is
injected but unread, the name is the bug.

The ban is enforced host-side: `scripts/check-invariants.mjs` rule 4 fails on
the dead literal anywhere under `APP/`, comments included — a dead name that
survives only in a comment is one edit away from being a declaration again.
The component-side half of the rule is simply that no reader is ever added for
it: adding one would resurrect the name, not fix the contract.

## Rules

1. **Set equality.** The set of names the host injects into the component is
   exactly the set of names this table lists. An injected name with no reader is
   a defect; a reader with no injector is a defect. Neither is "harmless".
2. **A name with no reader is deleted.** No aliases kept for taste, no legacy
   names carried "until someone gets to it".
3. **One contract change = two PRs, one batch.** The host side and the component
   side change together (host constitution §三, invariant 5: producer,
   transport, consumer). If a rename is unavoidable, the consumer accepts the
   old name for exactly one release, the alias is listed in this file with its
   removal release, and it never becomes a second undocumented name.
4. **Defaults are historical behavior.** An unset variable must reproduce what
   the component did before the variable existed — that is what makes the
   contract additive for existing installs. Changing a default is a breaking
   change and needs a component release note.
5. **Facts are read back, never assumed.** The host learns port, host, URL, and
   install mode from `/health` and `local-server.json`. The component's job is
   to make those true; a variable that is only injected and never reflected in a
   read-back fact is an unverifiable claim.
6. **Every rule here has an assertion.** Host side: the `componentEnv()` key set
   is asserted `deepEqual` against the declared table in the host's
   `APP/manager/test/lifecycle.test.js` (expected values written out by hand, so
   a rename cannot move both sides together), and
   `scripts/check-invariants.mjs` rule 4 bans the dead name outright. Component
   side: the tests in the coverage map below, which pin each read point
   including the two reporting channels. If a contract change does not turn one
   of those red, that side has no gate.
7. **This file is the record.** If the code and this file disagree, the code is
   right and this file is corrected the same day.

## Coverage map

| Read point | Test | What it pins |
| --- | --- | --- |
| `getConfigDir()` | `server/shared/tests/config-home.test.ts` | unset → `~/.devanywhere`; blank = unset; absolute + relative redirection; assets, `auth.db`, plugins follow it; the standalone `load-env.ts` mirror agrees |
| `resolveInstallMode()` | `server/shared/tests/install-mode.test.ts` | unset/blank/unknown/wrong-case → `npm`; all three known values verbatim; whitespace tolerated |
| `/health.installMode` and `local-server.json.installMode` | `server/shared/tests/env-contract-bootstrap.test.ts` | a real server boot declares `component` in both carriers, and `npm` in both when nothing is declared |
| `DVA_COMPONENT_HOST` | `server/modules/cli/tests/cli.service.test.ts` | `1` → `context: 'host'` + `actionRequired: 'host'`; any other value → standalone |
| `DVA_NO_UPDATE_CHECK` | `server/modules/cli/tests/cli.service.test.ts` | `1` skips the background update; the flag does too; it still runs by default |
| update ownership (`DVA_COMPONENT_HOST`, `DEVANYWHERE_INSTALL_MODE`) and `DEVANYWHERE_LAUNCH_HANDOFF` | `electron/componentInstaller.test.js` | host flag wins over every mode; `component` → owned by its installer; `dev` → git; `npm`/unset → self; a blank hand-off name is unset |
| the update channel end to end | `electron/componentInstaller.test.js` | a real loopback download installs, a digest mismatch installs nothing, the rate limit suppresses the next read, an unreadable manifest is `unknown` |
| `DVA_AUTO_LOGIN_TOKEN` | `server/modules/auth/tests/auth.service.test.ts`, `server/modules/auth/tests/auth.routes.test.ts` | the service and route behavior for match, mismatch, unset, and no-user |
| `DVA_AUTO_LOGIN_TOKEN` (the `process.env` wiring) | `server/shared/tests/env-contract-bootstrap.test.ts` | a real server boot reads the variable and mints a token for it, while a wrong ticket is refused |
| `SERVER_PORT`, `HOST` | `server/shared/tests/env-contract-bootstrap.test.ts` | a real boot serves the port it was given and reports the injected host back in the marker |

## Changing the contract

1. Pick the name by consumer: whoever reads it owns it unless the reader is the
   one being fixed. Record the choice here before writing code.
2. Change the producer and the consumer in the same batch, one PR per
   repository.
3. Update this file in the same PR: the table row, the detail section, and the
   coverage map.
4. Add or update an assertion on both sides — the host's injected-key-set check
   in `APP/manager/test/lifecycle.test.js` and the component's read-point tests.
5. Update the host's `docs/env-contract.md` too, not only this file: it owns the
   injected set, and two half-updated tables are worse than one stale one.
6. Leave a readable fact: choose an existing carrier (`/health`,
   `local-server.json`, the CLI's JSON fact) rather than inventing a new one, so
   the corrected behavior is visible in a state file and not only in a test.
