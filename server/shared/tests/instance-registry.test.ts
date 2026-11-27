import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  EXIT_ADOPT_EXISTING,
  claimInstance,
  releaseInstance,
  registryFilePath,
  resolveSupervisor,
  type RegistryEntry,
} from '../instanceRegistry.js';

type TestDeps = {
  probe: (entry: RegistryEntry) => Promise<boolean>;
  kill: (pid: number) => void;
  pidAlive: (pid: number) => boolean;
};

function makeDeps(overrides: Partial<TestDeps> = {}): TestDeps & { killed: number[] } {
  const killed: number[] = [];
  return {
    killed,
    probe: overrides.probe ?? (async () => false),
    kill: overrides.kill ?? ((pid) => killed.push(pid)),
    pidAlive: overrides.pidAlive ?? (() => false),
  };
}

function entryInput(overrides: Partial<Parameters<typeof claimInstance>[0]> = {}) {
  return {
    host: '127.0.0.1',
    port: 3001,
    installMode: 'component',
    supervisor: 'p2p-net' as const,
    configDir: '/tmp/dva-test-config',
    version: '3.38.2',
    ...overrides,
  };
}

async function withTempRegistry(run: (registryPath: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), 'dva-registry-'));
  const registryPath = path.join(dir, 'instance-registry.json');
  try {
    await run(registryPath);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function readEntries(registryPath: string): Promise<RegistryEntry[]> {
  return JSON.parse(await readFile(registryPath, 'utf8')) as RegistryEntry[];
}

test('registryFilePath honours DEVANYWHERE_INSTANCE_REGISTRY override', () => {
  const original = process.env.DEVANYWHERE_INSTANCE_REGISTRY;
  process.env.DEVANYWHERE_INSTANCE_REGISTRY = '/tmp/override/registry.json';
  try {
    assert.equal(registryFilePath(), '/tmp/override/registry.json');
  } finally {
    if (original === undefined) {
      delete process.env.DEVANYWHERE_INSTANCE_REGISTRY;
    } else {
      process.env.DEVANYWHERE_INSTANCE_REGISTRY = original;
    }
  }
});

test('resolveSupervisor reads DVA_SUPERVISOR and defaults to none', () => {
  const original = process.env.DVA_SUPERVISOR;
  delete process.env.DVA_SUPERVISOR;
  assert.equal(resolveSupervisor(), 'none');
  process.env.DVA_SUPERVISOR = 'host';
  assert.equal(resolveSupervisor(), 'host');
  if (original === undefined) {
    delete process.env.DVA_SUPERVISOR;
  } else {
    process.env.DVA_SUPERVISOR = original;
  }
});

test('EXIT_ADOPT_EXISTING is a non-zero, non-crash code supervisors can pattern-match', () => {
  assert.equal(EXIT_ADOPT_EXISTING, 3);
});

test('empty registry claims successfully and persists the entry', async () => {
  await withTempRegistry(async (registryPath) => {
    const deps = makeDeps();
    const result = await claimInstance(entryInput(), { ...deps, registryPath });
    assert.equal(result.outcome, 'claimed');
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].supervisor, 'p2p-net');
    assert.equal(entries[0].port, 3001);
    assert.ok(entries[0].instanceId.length > 0);
  });
});

test('a live higher-precedence entry (host) defers a p2p-net claimant without killing anything', async () => {
  await withTempRegistry(async (registryPath) => {
    const winner: RegistryEntry = {
      instanceId: 'host-instance',
      pid: 1111,
      host: '127.0.0.1',
      port: 19527,
      installMode: 'component',
      supervisor: 'host',
      configDir: '/tmp/host-home',
      version: '3.38.2',
      claimedAt: new Date().toISOString(),
    };
    await writeFile(registryPath, JSON.stringify([winner]));
    const deps = makeDeps({ probe: async () => true, pidAlive: () => true });
    const result = await claimInstance(entryInput(), { ...deps, registryPath });
    assert.equal(result.outcome, 'defer');
    assert.equal(result.winner?.instanceId, 'host-instance');
    assert.deepEqual(deps.killed, []);
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1, 'registry must be untouched on defer');
  });
});

test('a live same-precedence entry defers (one live server per supervisor rank)', async () => {
  await withTempRegistry(async (registryPath) => {
    const twin: RegistryEntry = {
      instanceId: 'twin',
      pid: 2222,
      host: '127.0.0.1',
      port: 3001,
      installMode: 'component',
      supervisor: 'p2p-net',
      configDir: '/tmp/dva-test-config',
      version: '3.38.2',
      claimedAt: new Date().toISOString(),
    };
    await writeFile(registryPath, JSON.stringify([twin]));
    const deps = makeDeps({ probe: async () => true, pidAlive: () => true });
    const result = await claimInstance(entryInput(), { ...deps, registryPath });
    assert.equal(result.outcome, 'defer');
    assert.deepEqual(deps.killed, []);
  });
});

test('a live lower-precedence entry is superseded: killed after identity probe, then dropped', async () => {
  await withTempRegistry(async (registryPath) => {
    const loser: RegistryEntry = {
      instanceId: 'standalone-instance',
      pid: 3333,
      host: '127.0.0.1',
      port: 3001,
      installMode: 'component',
      supervisor: 'p2p-net',
      configDir: '/tmp/standalone-home',
      version: '3.38.2',
      claimedAt: new Date().toISOString(),
    };
    await writeFile(registryPath, JSON.stringify([loser]));
    const deps = makeDeps({ probe: async () => true, pidAlive: () => true });
    const result = await claimInstance(
      entryInput({ supervisor: 'host', port: 19527 }),
      { ...deps, registryPath },
    );
    assert.equal(result.outcome, 'claimed');
    assert.deepEqual(deps.killed, [3333], 'the superseded pid must be SIGTERM-ed exactly once');
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].supervisor, 'host');
    assert.equal(entries[0].port, 19527);
  });
});

test('a stale entry (probe fails) is swept before claiming', async () => {
  await withTempRegistry(async (registryPath) => {
    const stale: RegistryEntry = {
      instanceId: 'dead-instance',
      pid: 4444,
      host: '127.0.0.1',
      port: 3001,
      installMode: 'component',
      supervisor: 'host',
      configDir: '/tmp/old-home',
      version: '3.38.0',
      claimedAt: new Date().toISOString(),
    };
    await writeFile(registryPath, JSON.stringify([stale]));
    const deps = makeDeps({ probe: async () => false, pidAlive: () => false });
    const result = await claimInstance(entryInput({ supervisor: 'p2p-net' }), { ...deps, registryPath });
    assert.equal(result.outcome, 'claimed');
    assert.deepEqual(deps.killed, [], 'dead entries are swept, not killed');
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1);
    assert.notEqual(entries[0].instanceId, 'dead-instance', 'the swept entry must be replaced by the new claim');
  });
});

test('a corrupted registry file is treated as empty and reclaimed', async () => {
  await withTempRegistry(async (registryPath) => {
    await writeFile(registryPath, 'not-json{{{');
    const deps = makeDeps();
    const result = await claimInstance(entryInput(), { ...deps, registryPath });
    assert.equal(result.outcome, 'claimed');
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1);
  });
});

test('a lock held by a live pid defers the second claimant; a dead-pid lock is stolen', async () => {
  await withTempRegistry(async (registryPath) => {
    const lockPath = registryPath.replace(/\.json$/, '.lock');
    // Live lock holder: defer (we cannot see the registry while it is being claimed).
    await writeFile(lockPath, JSON.stringify({ pid: 5555 }));
    const deferDeps = makeDeps({ pidAlive: () => true });
    const deferred = await claimInstance(entryInput({ port: 3002 }), { ...deferDeps, registryPath });
    assert.equal(deferred.outcome, 'defer');
    // Dead lock holder: steal and claim.
    const claimDeps = makeDeps({ pidAlive: (pid) => pid !== 5555 && false });
    const claimed = await claimInstance(entryInput({ port: 3003 }), { ...claimDeps, registryPath });
    assert.equal(claimed.outcome, 'claimed');
  });
});

test('releaseInstance removes only the caller entry', async () => {
  await withTempRegistry(async (registryPath) => {
    const deps = makeDeps();
    const first = await claimInstance(entryInput({ port: 3001 }), { ...deps, registryPath });
    assert.equal(first.outcome, 'claimed');
    const second = await claimInstance(
      entryInput({ port: 3002, supervisor: 'host' }),
      { ...makeDeps({ probe: async (e) => e.port === 3001 }), ...{ registryPath } },
    );
    assert.equal(second.outcome, 'claimed', 'different port + higher rank supersedes via probe');
    await releaseInstance((first as { entry: RegistryEntry }).entry.instanceId, registryPath);
    const entries = await readEntries(registryPath);
    assert.equal(entries.length, 1);
    assert.equal(entries[0].port, 3002);
  });
});
