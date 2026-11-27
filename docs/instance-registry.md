# Machine-level instance registry

One DevAnyWhere server per machine — across installation modes.

## Why this exists

Two supervisors can legitimately install this product on the same box:

- the **desktop host** (DevAnyWhere Desktop.app), which spawns a component
  under its own state root (`component-home`) and supervises it through the
  host environment contract; and
- the **p2p-net CLI**, whose `devanywhere-workbench` agent runs a server under
  the historical root (`~/.devanywhere`).

Their state roots are isolated by design (`DEVANYWHERE_HOME`), so nothing
about either installation knows the other exists. Both auto-start at login;
each supervisor allocates its own port; the result is two live servers of the
same product on one machine — two `auth.db`s, two plugin sets, two update
channels, and two sets of "facts" to debug against. The per-config-dir
`local-server.json` marker cannot prevent this: it records who owns *one state
root*, not who owns the *machine*.

## The registry

`~/.devanywhere/instance-registry.json` — deliberately OUTSIDE both state
roots' semantics: the product's shared home namespaces *coordination*, while
`DEVANYWHERE_HOME` keeps namespacing *state*. `DEVANYWHERE_INSTANCE_REGISTRY`
overrides the path (tests point it at temp files so no boot can touch a real
install's coordination state).

Each entry:

```json
{
  "instanceId": "uuid minted per boot",
  "pid": 43387,
  "host": "127.0.0.1",
  "port": 19527,
  "installMode": "component",
  "supervisor": "host | p2p-net | none",
  "configDir": "/abs/state/root",
  "version": "3.38.2",
  "claimedAt": "iso"
}
```

Liveness is **pid alive AND `GET /health` answers with the same
`instanceId`** (echoed by `/health` since the registry landed). Pid reuse
alone cannot fake aliveness; a legacy build that never registered cannot be
displaced, because it has no entry to match.

A sibling `instance-registry.lock` (O_EXCL, holder pid inside, dead-holder
steal) serializes read-decide-write so two boots racing at login cannot both
pass the defer check.

## Precedence and the claim protocol

Supervisors self-declare via `DVA_SUPERVISOR` (part of the host environment
contract, docs/env-contract.md): `host`, `p2p-net`, or unset (`none`, the
legacy standalone npm mode). Ranks: `host` (3) > `p2p-net` (2) > `none` (1).
The host outranks the CLI because the host-managed component is the governed
channel: it carries the env contract, the pinned runtime profile, and — via
the host installer — the state-migration path. Among equal ranks the first
live claim wins (a same-rank second boot means a double-spawn bug, not a
product topology).

On boot, before touching any state (no badge, no `auth.db`, no marker — a
boot that will not serve leaves zero trace):

1. Sweep stale entries (pid dead or identity probe mismatch).
2. A live entry of **equal or higher** rank → print an `[ADOPT]` line naming
   the winner and exit with code `EXIT_ADOPT_EXISTING = 3`.
3. Live entries of **lower** rank → SIGTERM their pids (identity-verified),
   drop them, claim the slot.
4. Listen; release the slot on shutdown or on startup failure (a failed boot
   must not defer the next one with a corpse).

Exit code 3 is chosen off 0 and 1 on purpose: 0 would read as a clean stop
(launchd `KeepAlive.SuccessfulExit=false` would not respawn, silently hiding
the situation), 1 reads as a crash (supervisors would retry forever). 3 is
the machine-readable "your product is already being served; adopt, don't
spawn".

## Supervisor duties

- **Host (DevAnyWhere Desktop)**: inject `DVA_SUPERVISOR=host`; when the
  component exits 3, do not restart-loop — read the registry, point at the
  winner, and surface the situation.
- **p2p-net CLI (`devanywhere-workbench` agent)**: inject
  `DVA_SUPERVISOR=p2p-net`; when the server exits 3, the machine has a host
  component — the agent should stand down (`launchctl bootout` of its own
  label) rather than respawn, and the installer's first run should migrate
  standalone state into the component root (host-side migration).
- **Neither present (legacy npm)**: registers as `none`; yields to any
  supervised instance.

## Reaching full effectiveness

Only builds running registry-aware code register themselves. A legacy server
already running when the first registry-aware boot claims the machine is
invisible to the protocol (no entry) and keeps serving until it next
restarts; machines with the host installed close that gap through the
installer's standalone migration, which also disables the workbench agent.

## State-root interplay

On the default standalone layout the registry lives *inside* the state root
(`~/.devanywhere`), so `instance-registry.json`/`.lock` are recognized as
DevAnyWhere markers by the state-root guard, and a schema reset preserves
them (they are coordination, not state — wiping another live instance's claim
would break the invariant this file exists to enforce).
