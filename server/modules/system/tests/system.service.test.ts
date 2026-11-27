import assert from 'node:assert/strict';
import test from 'node:test';

import { createSystemUpdateService } from '../system.service.js';

type SystemUpdateDependencies = Parameters<typeof createSystemUpdateService>[0];

const INSTALLED_COMPONENT = {
  version: '3.1.0',
  dir: '/home/devanywhere/.devanywhere/server/3.1.0',
  entry: '/home/devanywhere/.devanywhere/server/3.1.0/dist-server/server/index.js',
};

function createDependencies(
  overrides: Partial<SystemUpdateDependencies> = {},
): SystemUpdateDependencies {
  return {
    updateOwner: 'self',
    runUpdate: async () => ({ status: 'not-due' }),
    logInfo: () => undefined,
    ...overrides,
  };
}

test('a standalone install downloads the published component and reports the switch', async () => {
  const forced: boolean[] = [];
  const service = createSystemUpdateService(createDependencies({
    runUpdate: async ({ force }) => {
      forced.push(force);
      return {
        status: 'updated',
        version: '3.1.0',
        previous: '3.0.0',
        component: INSTALLED_COMPONENT,
      };
    },
  }));

  const result = await service.updateSystem();

  // An explicit request is never subject to the background rate limit.
  assert.deepEqual(forced, [true]);
  assert.deepEqual(result, {
    success: true,
    code: 'updated',
    version: '3.1.0',
    message: 'Updated to 3.1.0. It takes effect the next time the server starts.',
  });
});

test('a standalone install that is already current installs nothing', async () => {
  const service = createSystemUpdateService(createDependencies({
    runUpdate: async () => ({ status: 'current', version: '3.0.0' }),
  }));

  assert.deepEqual(await service.updateSystem(), {
    success: true,
    code: 'current',
    version: '3.0.0',
    message: 'Already on the latest version (3.0.0).',
  });
});

test('an unreadable channel is reported as unavailable, not as a failed install', async () => {
  const service = createSystemUpdateService(createDependencies({
    runUpdate: async () => ({ status: 'unknown', reason: 'HTTP 404 while reading manifest' }),
  }));

  assert.deepEqual(await service.updateSystem(), {
    success: false,
    code: 'unreachable',
    error: 'Could not read the component manifest: HTTP 404 while reading manifest',
  });
});

test('a failed install carries the reason the installer gave', async () => {
  const service = createSystemUpdateService(createDependencies({
    runUpdate: async () => ({ status: 'failed', message: 'Checksum mismatch — refusing to install' }),
  }));

  assert.deepEqual(await service.updateSystem(), {
    success: false,
    code: 'failed',
    error: 'Checksum mismatch — refusing to install',
  });
});

test('a component owned by the desktop app refuses to update itself', async () => {
  let updateAttempts = 0;
  const service = createSystemUpdateService(createDependencies({
    updateOwner: 'host',
    runUpdate: async () => {
      updateAttempts += 1;
      return { status: 'not-due' };
    },
  }));

  const result = await service.updateSystem();

  assert.equal(updateAttempts, 0);
  assert.deepEqual(result, {
    success: false,
    code: 'unsupported',
    error: 'This installation is managed by DevAnyWhere Desktop, which performs component updates itself.',
  });
});

test('a development checkout refuses to install over itself', async () => {
  const service = createSystemUpdateService(createDependencies({ updateOwner: 'dev' }));

  const result = await service.updateSystem();

  assert.deepEqual(result, {
    success: false,
    code: 'unsupported',
    error: 'This is a development checkout; update it with git rather than from the download channel.',
  });
});

test('an unexpected skipped attempt is reported rather than read as up to date', async () => {
  // `runUpdate` is forced here, so "not-due" can only mean the wiring is wrong.
  // Returning success would present a bug as a working update check.
  const service = createSystemUpdateService(createDependencies());

  assert.deepEqual(await service.updateSystem(), {
    success: false,
    code: 'failed',
    error: 'Update was not attempted.',
  });
});
