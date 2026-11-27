import assert from 'node:assert/strict';
import test from 'node:test';

import { createDvaService } from '../dva.service.js';

type DvaDependencies = Parameters<typeof createDvaService>[0];

function createDependencies(overrides: Partial<DvaDependencies> = {}): DvaDependencies {
  return {
    homeDirectory: '/home/tester',
    readDirectoryEntries: async () => [],
    probeTimeoutMs: 20,
    ...overrides,
  };
}

function createPermissionError(code: 'EPERM' | 'EACCES'): Error & { code: string } {
  return Object.assign(new Error(`simulated ${code}`), { code });
}

test('probeDirectory resolves ok when the directory read succeeds', async () => {
  const service = createDvaService(createDependencies());

  assert.equal(await service.probeDirectory('/home/tester/Desktop'), 'ok');
});

test('probeDirectory maps EPERM and EACCES to denied', async () => {
  for (const code of ['EPERM', 'EACCES'] as const) {
    const service = createDvaService(createDependencies({
      readDirectoryEntries: async () => {
        throw createPermissionError(code);
      },
    }));

    assert.equal(await service.probeDirectory('/home/tester/Documents'), 'denied');
  }
});

test('probeDirectory reports other failures as error:<code>', async () => {
  const service = createDvaService(createDependencies({
    readDirectoryEntries: async () => {
      throw Object.assign(new Error('missing'), { code: 'ENOENT' });
    },
  }));

  assert.equal(await service.probeDirectory('/home/tester/Downloads'), 'error:ENOENT');
});

test('probeDirectory falls back to the stringified error when no code exists', async () => {
  const service = createDvaService(createDependencies({
    readDirectoryEntries: async () => {
      // eslint-disable-next-line no-throw-literal
      throw 'raw-failure';
    },
  }));

  assert.equal(await service.probeDirectory('/home/tester/Downloads'), 'error:raw-failure');
});

test('probeDirectory resolves pending while the read stays blocked on a prompt', async () => {
  const service = createDvaService(createDependencies({
    readDirectoryEntries: () => new Promise(() => undefined),
  }));

  assert.equal(await service.probeDirectory('/home/tester/Desktop'), 'pending');
});

test('probeDirectory deduplicates concurrent probes of the same directory', async () => {
  let reads = 0;
  let releaseRead: (entries: string[]) => void = () => undefined;
  const service = createDvaService(createDependencies({
    probeTimeoutMs: 5,
    readDirectoryEntries: () => {
      reads += 1;
      return new Promise<string[]>((resolve) => {
        releaseRead = resolve;
      });
    },
  }));

  const first = service.probeDirectory('/home/tester/Desktop');
  const second = service.probeDirectory('/home/tester/Desktop');

  assert.equal(await first, 'pending');
  assert.equal(await second, 'pending');
  assert.equal(reads, 1);

  releaseRead([]);
  assert.equal(await service.probeDirectory('/home/tester/Desktop'), 'ok');
  assert.equal(reads, 1);
});

test('probeDirectory starts a fresh probe after the previous one settled', async () => {
  let reads = 0;
  const service = createDvaService(createDependencies({
    readDirectoryEntries: async () => {
      reads += 1;
      return [];
    },
  }));

  assert.equal(await service.probeDirectory('/home/tester/Desktop'), 'ok');
  assert.equal(await service.probeDirectory('/home/tester/Desktop'), 'ok');
  assert.equal(reads, 2);
});

test('warmupTccDomains probes the three macOS folder domains under the home directory', async () => {
  const probed: string[] = [];
  const service = createDvaService(createDependencies({
    readDirectoryEntries: async (directoryPath) => {
      probed.push(directoryPath);
      return [];
    },
  }));

  const result = await service.warmupTccDomains();

  assert.deepEqual(probed, [
    '/home/tester/Desktop',
    '/home/tester/Documents',
    '/home/tester/Downloads',
  ]);
  assert.deepEqual(result, {
    ok: true,
    domains: { Desktop: 'ok', Documents: 'ok', Downloads: 'ok' },
  });
});

test('warmupTccDomains reports not-ok when any domain is pending or denied', async () => {
  const service = createDvaService(createDependencies({
    readDirectoryEntries: async (directoryPath) => {
      if (directoryPath.endsWith('/Documents')) {
        throw createPermissionError('EPERM');
      }
      if (directoryPath.endsWith('/Downloads')) {
        return new Promise(() => undefined);
      }
      return [];
    },
  }));

  const result = await service.warmupTccDomains();

  assert.equal(result.ok, false);
  assert.deepEqual(result.domains, { Desktop: 'ok', Documents: 'denied', Downloads: 'pending' });
});
