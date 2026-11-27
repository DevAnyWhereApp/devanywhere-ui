import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  resolveZcodeExecutable,
  zcodeBuiltinProviderEnv,
  type ResolveZcodeExecutableDependencies,
} from '@/shared/zcode-cli-path.js';

const MAC_BUNDLED_CJS = '/Applications/ZCode.app/Contents/Resources/glm/zcode.cjs';
const MAC_BUNDLED_CONFIG = '/Applications/ZCode.app/Contents/Resources/config/provider/zcode-builtin.json';

/** A statSync that only knows about the paths a test declares as real files. */
const statOnly = (realPaths: string[]): typeof fs.statSync => (
  ((candidate: string) => {
    if (!realPaths.includes(candidate)) {
      throw Object.assign(new Error(`ENOENT: ${candidate}`), { code: 'ENOENT' });
    }
    return { isFile: () => true };
  }) as unknown as typeof fs.statSync
);

const existsOnly = (realPaths: string[]): typeof fs.existsSync => (
  (candidate: fs.PathLike) => realPaths.includes(String(candidate))
);

const baseDependencies: ResolveZcodeExecutableDependencies = {
  platform: 'darwin',
  env: {},
  statSync: statOnly([]),
  // Probe-side tests never spawn a real login shell; the shell resolution has
  // its own pins in login-shell-command.test.ts.
  resolveAgentCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
};

test('a zcode on the user PATH wins and needs no builtin-provider environment', () => {
  const resolution = resolveZcodeExecutable({
    ...baseDependencies,
    resolveAgentCommand: () => ({
      executablePath: '/usr/local/bin/zcode',
      childSearchPath: null,
      // A process-PATH hit must still map onto the availability union's
      // login-shell source: the resolver has no finer-grained source to offer.
      source: 'process-path',
    }),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'login-shell',
    executablePath: '/usr/local/bin/zcode',
    ignoredConfiguredPath: null,
    childSearchPath: null,
  });
  assert.deepEqual(zcodeBuiltinProviderEnv('/usr/local/bin/zcode', { existsSync: existsOnly([]) }), {});
});

test('a login-shell hit keeps the childSearchPath the spawn site must hand the child', () => {
  const resolution = resolveZcodeExecutable({
    ...baseDependencies,
    resolveAgentCommand: () => ({
      executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/zcode',
      childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
      source: 'login-shell',
    }),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'login-shell',
    executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/zcode',
    ignoredConfiguredPath: null,
    childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
  });
});

test('the bundled desktop runtime is the fallback when no CLI resolves anywhere', () => {
  const resolution = resolveZcodeExecutable({
    ...baseDependencies,
    statSync: statOnly([MAC_BUNDLED_CJS]),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'bundled',
    executablePath: MAC_BUNDLED_CJS,
    ignoredConfiguredPath: null,
  });
});

test('the bundled fallback follows the Windows install locations', () => {
  const resolution = resolveZcodeExecutable({
    ...baseDependencies,
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' },
    statSync: statOnly(['C:\\Users\\u\\AppData\\Local\\Programs\\ZCode\\resources\\glm\\zcode.cjs']),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'bundled',
    executablePath: 'C:\\Users\\u\\AppData\\Local\\Programs\\ZCode\\resources\\glm\\zcode.cjs',
    ignoredConfiguredPath: null,
  });

  const programFilesResolution = resolveZcodeExecutable({
    ...baseDependencies,
    platform: 'win32',
    env: { LOCALAPPDATA: 'C:\\Users\\u\\AppData\\Local' },
    statSync: statOnly(['C:\\Program Files\\ZCode\\resources\\glm\\zcode.cjs']),
  });
  assert.equal(
    programFilesResolution.available && programFilesResolution.executablePath,
    'C:\\Program Files\\ZCode\\resources\\glm\\zcode.cjs',
  );
});

test('the bundled fallback probes the best-effort Linux locations', () => {
  const resolution = resolveZcodeExecutable({
    ...baseDependencies,
    platform: 'linux',
    env: { HOME: '/home/u' },
    statSync: statOnly(['/opt/ZCodeGLM/resources/glm/zcode.cjs']),
  });

  assert.equal(
    resolution.available && resolution.executablePath,
    '/opt/ZCodeGLM/resources/glm/zcode.cjs',
  );

  const homeResolution = resolveZcodeExecutable({
    ...baseDependencies,
    platform: 'linux',
    env: { HOME: '/home/u' },
    statSync: statOnly(['/home/u/ZCode/resources/glm/zcode.cjs']),
  });
  assert.equal(homeResolution.available && homeResolution.executablePath, '/home/u/ZCode/resources/glm/zcode.cjs');
});

test('nothing resolving anywhere reports a missing engine instead of pretending', () => {
  const resolution = resolveZcodeExecutable(baseDependencies);

  assert.equal(resolution.available, false);
  if (!resolution.available) {
    assert.equal(resolution.reason, 'missing-engine');
    assert.equal(resolution.platformPackage, null);
    assert.match(resolution.detail, /zcode/i);
  }
});

test('a bundled runtime gets the builtin-provider config file adjacent to its bundle root', () => {
  const env = zcodeBuiltinProviderEnv(MAC_BUNDLED_CJS, { existsSync: existsOnly([MAC_BUNDLED_CONFIG]) });

  assert.deepEqual(env, { ZCODE_BUILTIN_PROVIDER_CONFIG_FILE: MAC_BUNDLED_CONFIG });
});

test('a standalone CLI or a bundle without the config file gets an empty environment, never a throw', () => {
  assert.deepEqual(zcodeBuiltinProviderEnv('/usr/local/bin/zcode', { existsSync: existsOnly([]) }), {});
  assert.deepEqual(
    zcodeBuiltinProviderEnv(MAC_BUNDLED_CJS, { existsSync: existsOnly(['/unrelated/file.json']) }),
    {},
  );
  assert.deepEqual(zcodeBuiltinProviderEnv('', { existsSync: existsOnly([]) }), {});
});
