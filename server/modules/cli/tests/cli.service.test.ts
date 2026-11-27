import assert from 'node:assert/strict';
import test from 'node:test';

import type { CliEnvironment, CliOutput, ComponentUpdateCapability } from '@/shared/types.js';

import { createCliService } from '../cli.service.js';

const INSTALLED_COMPONENT = {
  version: '9.9.9',
  dir: '/home/user/.devanywhere/server/9.9.9',
  entry: '/home/user/.devanywhere/server/9.9.9/dist-server/server/index.js',
};

/**
 * The component-update boundary, stubbed.
 *
 * The service's job is to render outcomes, not to produce them, so the default
 * stub answers with the least interesting case of each shape and every test that
 * cares overrides exactly one method.
 */
function createComponentUpdate(overrides: Partial<ComponentUpdateCapability> = {}): ComponentUpdateCapability {
  return {
    owner: 'self',
    check: async () => ({ status: 'current', version: '1.2.3' }),
    runUpdate: async () => ({ status: 'not-due' }),
    resolveActivated: () => null,
    handOver: async () => 0,
    ...overrides,
  };
}

function createHarness(overrides: Partial<Parameters<typeof createCliService>[0]> = {}) {
  const logMessages: string[] = [];
  const errorMessages: string[] = [];
  const environment: CliEnvironment = {};
  const output: CliOutput = {
    log: (message = '') => logMessages.push(message),
    error: (message = '') => errorMessages.push(message),
  };
  let serverStarts = 0;
  const componentUpdate = createComponentUpdate();
  const service = createCliService({
    applicationRoot: '/application',
    defaultDatabasePath: '/home/user/.devanywhere/auth.db',
    homeDirectory: '/home/user',
    packageMetadata: {
      version: '1.2.3',
      homepage: 'https://devanywhere.example',
      bugsUrl: 'https://devanywhere.example/issues',
    },
    environment,
    fileSystem: {
      pathExists: () => false,
      getFileStats: () => ({ size: 0, modifiedAt: new Date(0) }),
    },
    output,
    componentUpdate,
    startServer: async () => {
      serverStarts += 1;
    },
    ...overrides,
  });

  return {
    service,
    environment,
    logMessages,
    errorMessages,
    getServerStarts: () => serverStarts,
    getLogs: () => stripStyles(logMessages.join('\n')),
    getErrors: () => stripStyles(errorMessages.join('\n')),
  };
}

// The CLI styles its output unconditionally, so assertions read the text a
// terminal would show rather than the escape sequences that surround it.
function stripStyles(value: string): string {
  return value.replace(/\u001b\[[0-9;]*m/g, '');
}

/**
 * A `runUpdate` stub that counts its own calls.
 *
 * The counter is carried with the stub rather than with the harness, because
 * every test that cares about the update path replaces the harness's capability —
 * and a counter that is replaced along with the thing it counts asserts nothing.
 */
function createUpdateAttemptCounter() {
  let attempts = 0;
  return {
    runUpdate: async () => {
      attempts += 1;
      return { status: 'not-due' } as const;
    },
    getAttempts: () => attempts,
  };
}

test('applies CLI options to the injected environment before starting the server', async () => {
  const harness = createHarness();

  const exitCode = await harness.service.run([
    '--port',
    '8080',
    '--database-path=/data/app.db',
  ]);

  assert.equal(exitCode, 0);
  assert.equal(harness.environment.SERVER_PORT, '8080');
  assert.equal(harness.environment.DATABASE_PATH, '/data/app.db');
  assert.equal(harness.getServerStarts(), 1);
});

test('returns a failure code for an unknown command without exiting the process', async () => {
  const harness = createHarness();

  const exitCode = await harness.service.run(['unknown']);

  assert.equal(exitCode, 1);
  assert.match(harness.errorMessages[0], /Unknown command: unknown/);
});

test('update reports an unreadable manifest instead of claiming the install is current', async () => {
  // An unreachable download channel means availability is unknown. Reporting
  // "already on the latest version" there is the silent failure this replaces.
  const harness = createHarness({
    componentUpdate: createComponentUpdate({ runUpdate: async () => ({ status: 'unknown' }) }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 0);
  assert.match(harness.getLogs(), /Could not read the component manifest/);
  assert.doesNotMatch(harness.getLogs(), /Already on the latest version/);
});

test('update installs the published version when the manifest reports a newer one', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      runUpdate: async () => ({
        status: 'updated',
        version: '9.9.9',
        previous: '1.2.3',
        component: INSTALLED_COMPONENT,
      }),
    }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 0);
  assert.match(harness.getLogs(), /Updated 1\.2\.3 → 9\.9\.9/);
  // The user has to know when the new version takes over, because this process is
  // still the old one.
  assert.match(harness.getLogs(), /takes effect the next time/);
});

test('update reports a current install without installing anything', async () => {
  let updateAttempts = 0;
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      runUpdate: async () => {
        updateAttempts += 1;
        return { status: 'current', version: '1.2.3' };
      },
    }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 0);
  assert.equal(updateAttempts, 1);
  assert.match(harness.getLogs(), /Already on the latest version \(1\.2\.3\)/);
});

test('update exits non-zero when the install itself failed', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      runUpdate: async () => ({ status: 'failed', message: 'Checksum mismatch — refusing to install' }),
    }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 1);
  assert.match(harness.errorMessages.join('\n'), /Update failed: Checksum mismatch/);
});

test('update reports who owns updates instead of installing when embedded in the host', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({ owner: 'host' }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 0);
  assert.match(harness.getLogs(), /managed by DevAnyWhere Desktop/);
});

test('update reports a development checkout rather than downloading over it', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({ owner: 'dev' }),
  });

  const exitCode = await harness.service.run(['update']);

  assert.equal(exitCode, 0);
  assert.match(harness.getLogs(), /development checkout/);
});

test('start skips the silent update check when --no-update-check is passed', async () => {
  const counter = createUpdateAttemptCounter();
  const harness = createHarness({ componentUpdate: createComponentUpdate({ runUpdate: counter.runUpdate }) });

  const exitCode = await harness.service.run(['start', '--no-update-check']);

  assert.equal(exitCode, 0);
  assert.equal(harness.getServerStarts(), 1);
  assert.equal(counter.getAttempts(), 0);
});

test('start skips the silent update check when DVA_NO_UPDATE_CHECK=1', async () => {
  const counter = createUpdateAttemptCounter();
  const harness = createHarness({ componentUpdate: createComponentUpdate({ runUpdate: counter.runUpdate }) });
  harness.environment.DVA_NO_UPDATE_CHECK = '1';

  const exitCode = await harness.service.run(['start']);

  assert.equal(exitCode, 0);
  assert.equal(harness.getServerStarts(), 1);
  assert.equal(counter.getAttempts(), 0);
});

test('start still performs the silent update check when no opt-out is given', async () => {
  const counter = createUpdateAttemptCounter();
  const harness = createHarness({ componentUpdate: createComponentUpdate({ runUpdate: counter.runUpdate }) });

  const exitCode = await harness.service.run(['start']);

  assert.equal(exitCode, 0);
  assert.equal(harness.getServerStarts(), 1);
  await new Promise((resolve) => setImmediate(resolve));
  assert.equal(counter.getAttempts(), 1);
});

test('update --check --json prints exactly one machine-readable fact line', async () => {
  let updateAttempts = 0;
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      check: async () => ({ status: 'available', version: '9.9.9' }),
      runUpdate: async () => {
        updateAttempts += 1;
        return { status: 'not-due' };
      },
    }),
  });

  const exitCode = await harness.service.run(['update', '--check', '--json']);

  assert.equal(exitCode, 0);
  assert.equal(harness.logMessages.length, 1);
  assert.deepEqual(JSON.parse(harness.logMessages[0]), {
    current: '1.2.3',
    available: true,
    latest: '9.9.9',
    context: 'standalone',
    actionRequired: 'self',
    reason: 'component manifest lists newer version 9.9.9 (installed: 1.2.3)',
  });
  // The machine-readable fact declares; it must never install as a side effect.
  assert.equal(updateAttempts, 0);
});

test('update --check --json reports the host context and host action when embedded', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      owner: 'host',
      check: async () => ({ status: 'available', version: '9.9.9' }),
    }),
  });
  harness.environment.DVA_COMPONENT_HOST = '1';

  const exitCode = await harness.service.run(['update', '--check', '--json']);

  assert.equal(exitCode, 0);
  // Even with a manifest reporting a newer version, the host owns the update in
  // this context — actionRequired must not flip back to "self".
  assert.deepEqual(JSON.parse(harness.logMessages[0]), {
    current: '1.2.3',
    available: true,
    latest: '9.9.9',
    context: 'host',
    actionRequired: 'host',
    reason: 'component manifest lists newer version 9.9.9 (installed: 1.2.3)',
  });
});

test('update --check --json treats DVA_COMPONENT_HOST values other than 1 as standalone', async () => {
  const harness = createHarness();
  harness.environment.DVA_COMPONENT_HOST = '0';

  const exitCode = await harness.service.run(['update', '--check', '--json']);

  assert.equal(exitCode, 0);
  const fact = JSON.parse(harness.logMessages[0]);
  assert.equal(fact.context, 'standalone');
  assert.equal(fact.actionRequired, 'self');
});

test('update --check --json reports unknown availability when the manifest is unreachable', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({ check: async () => ({ status: 'unknown' }) }),
  });

  const exitCode = await harness.service.run(['update', '--check', '--json']);

  assert.equal(exitCode, 0);
  assert.equal(harness.logMessages.length, 1);
  const fact = JSON.parse(harness.logMessages[0]) as { available: boolean | null; reason: string };
  // null, not false: an unreachable manifest means "could not find out".
  // Reporting `false` here would render as a false "up to date".
  assert.equal(fact.available, null);
  assert.match(fact.reason, /unreachable/);
  assert.match(fact.reason, /unknown/);
  assert.doesNotMatch(fact.reason, /matches the component manifest/);
});

test('update --check --json reports a current install without inventing an update', async () => {
  const counter = createUpdateAttemptCounter();
  const harness = createHarness({ componentUpdate: createComponentUpdate({ runUpdate: counter.runUpdate }) });

  const exitCode = await harness.service.run(['update', '--check', '--json']);

  assert.equal(exitCode, 0);
  const fact = JSON.parse(harness.logMessages[0]) as { available: boolean | null; latest: string | null };
  assert.equal(fact.available, false);
  assert.equal(fact.latest, '1.2.3');
  assert.equal(counter.getAttempts(), 0);
});

test('a newer installed component receives the arguments and its exit code', async () => {
  const handOvers: Array<{ component: unknown; argumentsList: string[] }> = [];
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      resolveActivated: () => INSTALLED_COMPONENT,
      handOver: async (component, argumentsList) => {
        handOvers.push({ component, argumentsList });
        return 7;
      },
    }),
  });

  const exitCode = await harness.service.run(['start', '--port', '8080']);

  assert.equal(exitCode, 7);
  assert.deepEqual(handOvers, [{ component: INSTALLED_COMPONENT, argumentsList: ['start', '--port', '8080'] }]);
  // The launcher must not also start its own server: exactly one version runs.
  assert.equal(harness.getServerStarts(), 0);
  // And it must add nothing to stdout, which may be a machine-readable fact.
  assert.deepEqual(harness.logMessages, []);
});

test('an embedded component never hands over to an installed version', async () => {
  const harness = createHarness({
    componentUpdate: createComponentUpdate({
      owner: 'host',
      // A host-context installation must not even look: activation is the host's.
      resolveActivated: () => {
        throw new Error('resolveActivated must not be called in host context');
      },
    }),
  });
  harness.environment.DVA_COMPONENT_HOST = '1';

  const exitCode = await harness.service.run(['status']);

  assert.equal(exitCode, 0);
});
