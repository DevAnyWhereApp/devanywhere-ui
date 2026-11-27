// --------------------------- MACHINE-LEVEL INSTANCE REGISTRY ------------
/**
 * Machine-level coordination for "one live DevAnyWhere server per machine",
 * across installation modes. See docs/instance-registry.md.
 *
 * The per-config-dir `local-server.json` marker records who owns one state
 * root; this registry records who owns the *machine*. Two supervisors can
 * legitimately install this product on the same box — the desktop host
 * (component under `component-home`) and the p2p-net CLI (workbench under
 * `~/.devanywhere`) — and nothing about their state roots prevents both from
 * serving at once on different ports. The invariant lives here instead:
 * before a server binds its port it claims the machine through this registry,
 * lower-precedence live instances are superseded (SIGTERM, after an identity
 * probe), and a boot that loses defers with EXIT_ADOPT_EXISTING so its
 * supervisor can adopt the winner instead of respawning a twin.
 *
 * Precedence (why): the host-managed component is the governed channel — it
 * carries the env contract, the pinned runtime profile, and (via the host
 * installer) the state migration path. A CLI-supervised workbench yields to
 * it; among equals, first claim wins, because two instances with one
 * supervisor identity mean a double-spawn bug, not a product topology.
 *
 * Supervisors self-declare through DVA_SUPERVISOR (`host` | `p2p-net`);
 * absent declarations read as `none` (legacy standalone npm mode). The
 * variable is part of the host environment contract (docs/env-contract.md).
 */
import fs, { promises as fsPromises } from 'fs';
import http from 'http';
import os from 'os';
import path from 'path';
import { randomUUID } from 'crypto';

import { isLoopbackHost } from '../../shared/networkHosts.js';
import brand from '../../shared/brand.js';

/**
 * Who supervises this instance's process. `host` = the desktop host spawned
 * it under the env contract; `p2p-net` = the CLI's workbench agent; `none` =
 * self-supervised (legacy npm/standalone, or an undeclared supervisor).
 * Consumed by the registry's precedence ranking and persisted into entries so
 * supervisors can see who they would be displacing.
 */
export type InstanceSupervisor = 'host' | 'p2p-net' | 'none';

/**
 * One claimed machine slot. `instanceId` is minted per boot and echoed by
 * `/health`, so liveness is "pid alive AND the server at that port answers
 * with the same instanceId" — pid reuse alone cannot fake aliveness.
 * Consumed by the server bootstrap (claim/release) and by docs/upstream
 * supervisors reading the registry to adopt the winner.
 */
export type RegistryEntry = {
  instanceId: string;
  pid: number;
  host: string;
  port: number;
  installMode: string;
  supervisor: InstanceSupervisor;
  configDir: string;
  version: string | null;
  claimedAt: string;
};

/**
 * Exit code a deferring boot terminates with. Distinct from 0 (clean stop —
 * launchd KeepAlive with SuccessfulExit=false would NOT respawn, hiding the
 * situation) and from 1 (crash — supervisors rightfully retry). Supervisors
 * match this code to switch from "own instance" to "adopt the registry's
 * winner". Consumed by the server bootstrap and documented for both
 * supervisors in docs/instance-registry.md.
 */
export const EXIT_ADOPT_EXISTING = 3;

export type ClaimInput = {
  host: string;
  port: number;
  installMode: string;
  supervisor: InstanceSupervisor;
  configDir: string;
  version: string | null;
  instanceId?: string;
};

export type ClaimResult =
  | { outcome: 'claimed'; entry: RegistryEntry }
  | { outcome: 'defer'; winner: RegistryEntry | null; reason: 'precedence' | 'locked' };

export type ClaimDeps = {
  registryPath?: string;
  probe?: (entry: RegistryEntry) => Promise<boolean>;
  kill?: (pid: number) => void;
  pidAlive?: (pid: number) => boolean;
  lockTimeoutMs?: number;
};

const LOCK_POLL_MS = 250;
const DEFAULT_LOCK_TIMEOUT_MS = 2_000;
const PROBE_TIMEOUT_MS = 800;

/**
 * Absolute path of the machine registry file. `DEVANYWHERE_INSTANCE_REGISTRY`
 * overrides it (tests point it at a temp file so no boot can touch a real
 * install's coordination state); otherwise
 * `~/.devanywhere/instance-registry.json` — deliberately OUTSIDE both state
 * roots: the product's shared home namespaces coordination, not state, which
 * keeps DEVANYWHERE_HOME isolation intact (several roots, one machine slot).
 * Consumed by the server bootstrap and the unit tests of this module.
 */
export function registryFilePath(): string {
  const override = process.env.DEVANYWHERE_INSTANCE_REGISTRY?.trim();
  if (override) {
    return path.resolve(override);
  }
  return path.join(os.homedir(), brand.configDirName, 'instance-registry.json');
}

/**
 * The supervisor identity this process declares. Reads DVA_SUPERVISOR; any
 * value outside the known set reads as `none`, mirroring how
 * `resolveInstallMode()` treats wrong-case declarations. Consumed by the
 * server bootstrap when building its claim.
 */
export function resolveSupervisor(): InstanceSupervisor {
  const declared = process.env.DVA_SUPERVISOR?.trim();
  if (declared === 'host' || declared === 'p2p-net') {
    return declared;
  }
  return 'none';
}

function supervisorRank(supervisor: InstanceSupervisor): number {
  if (supervisor === 'host') return 3;
  if (supervisor === 'p2p-net') return 2;
  return 1;
}

async function readRegistry(registryPath: string): Promise<RegistryEntry[]> {
  try {
    const raw = await fsPromises.readFile(registryPath, 'utf8');
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is RegistryEntry =>
        typeof item === 'object' && item !== null &&
        typeof (item as RegistryEntry).instanceId === 'string' &&
        typeof (item as RegistryEntry).pid === 'number' &&
        typeof (item as RegistryEntry).port === 'number',
    );
  } catch {
    // Missing or corrupted registry: nothing trustworthy to defer to. Falling
    // through to an empty registry fails safe toward claiming (the probe gate
    // below still protects against displacing a live server we simply cannot
    // parse a record of — it cannot, by definition, have our registry entry).
    return [];
  }
}

async function writeRegistry(registryPath: string, entries: RegistryEntry[]): Promise<void> {
  await fsPromises.mkdir(path.dirname(registryPath), { recursive: true });
  const temporaryPath = `${registryPath}.${process.pid}.tmp`;
  await fsPromises.writeFile(temporaryPath, JSON.stringify(entries, null, 2), 'utf8');
  await fsPromises.rename(temporaryPath, registryPath);
}

function defaultPidAlive(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ESRCH') return false;
    return true; // EPERM and friends: the pid exists but is not ours to signal
  }
}

function defaultKill(pid: number): void {
  try {
    process.kill(pid, 'SIGTERM');
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ESRCH') {
      throw error;
    }
  }
}

/**
 * Liveness probe over the loop: GET the entry's /health and require the same
 * instanceId. A server that never registered (legacy builds) or that reused
 * the pid answers differently and reads as dead. Consumed by claim/release
 * sweeps; injectable in tests.
 */
async function defaultProbe(entry: RegistryEntry): Promise<boolean> {
  const probeHost = isLoopbackHost(entry.host) ? '127.0.0.1' : entry.host;
  return new Promise((resolve) => {
    const request = http.get(
      {
        hostname: probeHost,
        port: entry.port,
        path: '/health',
        timeout: PROBE_TIMEOUT_MS,
      },
      (response) => {
        let body = '';
        response.on('data', (chunk: string) => { body += chunk; });
        response.on('end', () => {
          try {
            const parsed = JSON.parse(body) as { instanceId?: unknown };
            resolve(parsed.instanceId === entry.instanceId);
          } catch {
            resolve(false);
          }
        });
      },
    );
    request.on('timeout', () => {
      request.destroy();
      resolve(false);
    });
    request.on('error', () => {
      resolve(false);
    });
  });
}

/**
 * Drop entries whose recorded process and identity no longer answer. An
 * entry survives only while pid AND identity probe both hold. Consumed by
 * claimInstance before every decision.
 */
async function sweepEntries(
  entries: RegistryEntry[],
  probe: (entry: RegistryEntry) => Promise<boolean>,
  pidAlive: (pid: number) => boolean,
): Promise<RegistryEntry[]> {
  const survivors: RegistryEntry[] = [];
  for (const entry of entries) {
    if (!pidAlive(entry.pid)) continue;
    if (!(await probe(entry))) continue;
    survivors.push(entry);
  }
  return survivors;
}

/**
 * Claim the machine's single server slot for this boot.
 *
 * Protocol: sweep stale entries; defer to any live entry of equal or higher
 * precedence (winner returned for the adopt log line); SIGTERM live
 * lower-precedence entries after their identity probe confirms they are who
 * the registry says (then drop them); persist our entry atomically. The whole
 * read-decide-write runs under an O_EXCL lockfile whose holder is verified by
 * pid liveness — stolen locks belong to dead claimants — so two boots racing
 * at login time cannot both pass the defer check. A lock that stays held past
 * `lockTimeoutMs` defers with reason `locked`: the holder is mid-claim and
 * its entry will be visible on the supervisor's next attempt.
 *
 * Consumed by the server bootstrap (server/index.ts) before it binds.
 */
export async function claimInstance(input: ClaimInput, deps: ClaimDeps = {}): Promise<ClaimResult> {
  const registryPath = deps.registryPath ?? registryFilePath();
  const probe = deps.probe ?? defaultProbe;
  const kill = deps.kill ?? defaultKill;
  const pidAlive = deps.pidAlive ?? defaultPidAlive;
  const lockTimeoutMs = deps.lockTimeoutMs ?? DEFAULT_LOCK_TIMEOUT_MS;
  const lockPath = registryPath.replace(/\.json$/, '.lock');
  const myRank = supervisorRank(input.supervisor);

  const blockedBy = (entries: RegistryEntry[]): RegistryEntry | undefined =>
    entries.find((entry) => supervisorRank(entry.supervisor) >= myRank);

  const supersede = (entries: RegistryEntry[]): RegistryEntry[] =>
    entries.filter((entry) => {
      if (supervisorRank(entry.supervisor) < myRank) {
        kill(entry.pid);
        return false;
      }
      return true;
    });

  // Fast path: a live winner we would defer to anyway — no lock churn.
  const earlyEntries = await sweepEntries(await readRegistry(registryPath), probe, pidAlive);
  const earlyBlock = blockedBy(earlyEntries);
  if (earlyBlock) {
    return { outcome: 'defer', winner: earlyBlock, reason: 'precedence' };
  }

  const deadline = Date.now() + lockTimeoutMs;
  // The lock lives beside the registry; make sure the namespace exists before
  // the O_EXCL create (a first-ever boot may claim before anything else
  // created the product home).
  await fsPromises.mkdir(path.dirname(lockPath), { recursive: true });
  // eslint-disable-next-line no-constant-condition
  while (true) {
    try {
      fs.writeFileSync(lockPath, JSON.stringify({ pid: process.pid, at: new Date().toISOString() }), { flag: 'wx' });
      break;
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error;
      if (Date.now() >= deadline) {
        return { outcome: 'defer', winner: null, reason: 'locked' };
      }
      let holder: { pid?: unknown } = {};
      try {
        holder = JSON.parse(fs.readFileSync(lockPath, 'utf8')) as { pid?: unknown };
      } catch {
        // unreadable lock: treat the holder as unknown-but-possibly-alive and
        // keep polling until the deadline rather than stealing blind.
      }
      if (typeof holder.pid === 'number' && !pidAlive(holder.pid)) {
        try {
          fs.unlinkSync(lockPath);
        } catch (unlinkError) {
          if ((unlinkError as NodeJS.ErrnoException).code !== 'ENOENT') throw unlinkError;
        }
        continue;
      }
      await new Promise((resolve) => setTimeout(resolve, LOCK_POLL_MS));
    }
  }

  try {
    const entries = await sweepEntries(await readRegistry(registryPath), probe, pidAlive);
    const block = blockedBy(entries);
    if (block) {
      return { outcome: 'defer', winner: block, reason: 'precedence' };
    }
    const remaining = supersede(entries);
    const entry: RegistryEntry = {
      instanceId: input.instanceId ?? randomUUID(),
      pid: process.pid,
      host: input.host,
      port: input.port,
      installMode: input.installMode,
      supervisor: input.supervisor,
      configDir: input.configDir,
      version: input.version,
      claimedAt: new Date().toISOString(),
    };
    await writeRegistry(registryPath, [...remaining, entry]);
    return { outcome: 'claimed', entry };
  } finally {
    // Never throw from finally (no-unsafe-finally): a stuck lock file is a
    // nuisance the next claimant steals around, not a reason to fail a claim
    // that already succeeded.
    try {
      await fsPromises.unlink(lockPath);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') {
        console.warn('[Instance Registry] Could not remove the claim lock; a dead-holder steal will reclaim it:', (error as Error).message);
      }
    }
  }
}

/**
 * Give the machine slot back on shutdown. Best-effort: removes only the
 * caller's instanceId, leaving a successor's entry untouched, and tolerates a
 * missing file (an un-claimed boot owes nobody anything). Consumed by the
 * server bootstrap's SIGTERM/SIGINT and startup-failure paths.
 */
export async function releaseInstance(instanceId: string, registryPath?: string): Promise<void> {
  const target = registryPath ?? registryFilePath();
  const entries = await readRegistry(target);
  const remaining = entries.filter((entry) => entry.instanceId !== instanceId);
  if (remaining.length === entries.length) return;
  await writeRegistry(target, remaining);
}

/**
 * Convenience for the bootstrap's adopt log line and for supervisors: the
 * live winner inside a defer result. Consumed by server/index.ts.
 */
export function describeWinner(winner: RegistryEntry): string {
  return `${winner.supervisor} instance ${winner.instanceId} at 127.0.0.1:${winner.port} (pid ${winner.pid})`;
}
