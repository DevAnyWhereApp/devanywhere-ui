import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { type TestContext } from 'node:test';

import { Codex } from '@openai/codex-sdk';

import {
  resolveCodexExecutable,
  type CodexPlatformTarget,
  type ResolveCodexExecutableDependencies,
} from '@/shared/codex-cli-path.js';

const DARWIN_TARGET: CodexPlatformTarget = {
  platformPackage: '@openai/codex-darwin-arm64',
  targetTriple: 'aarch64-apple-darwin',
};

/** A statSync that only knows about the paths a test declares as real files. */
const statOnly = (realPaths: string[]): typeof fs.statSync => (
  ((candidate: string) => {
    if (!realPaths.includes(candidate)) {
      throw Object.assign(new Error(`ENOENT: ${candidate}`), { code: 'ENOENT' });
    }
    return { isFile: () => true };
  }) as unknown as typeof fs.statSync
);

const baseDependencies: ResolveCodexExecutableDependencies = {
  platform: 'darwin',
  arch: 'arm64',
  env: {},
  findPackagedBinary: () => null,
  // Probe-side tests never spawn a real login shell; the login-shell path has
  // its own pins below and in login-shell-command.test.ts.
  resolveAgentCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
};

test('resolveCodexExecutable accepts a configured path that exists', () => {
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly(['/opt/codex/bin/codex']),
    env: { DVA_CODEX_PATH: '/opt/codex/bin/codex' },
    findPackagedBinary: () => '/engine/@openai/codex-darwin-arm64/vendor/codex',
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: '/opt/codex/bin/codex',
    ignoredConfiguredPath: null,
  });
});

test('resolveCodexExecutable keeps a bare command name, which the SDK resolves through PATH', () => {
  // Verification is impossible from here on purpose: the SDK spawns this with a
  // raw spawn, so a bare name is a PATH lookup. Rejecting it would break the
  // operator's explicit choice on machines where it works.
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly([]),
    env: { DVA_CODEX_PATH: 'codex' },
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: 'codex',
    ignoredConfiguredPath: null,
  });
});

test('resolveCodexExecutable falls back to the packaged engine and reports the ignored configured path', () => {
  const packagedPath = '/engine/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex';
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly([]),
    env: { DVA_CODEX_PATH: '/missing/codex' },
    findPackagedBinary: (target) => {
      assert.deepEqual(target, DARWIN_TARGET);
      return packagedPath;
    },
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'packaged',
    executablePath: packagedPath,
    ignoredConfiguredPath: '/missing/codex',
  });
});

test('resolveCodexExecutable reports the missing platform package when neither source resolves', () => {
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly([]),
    env: {},
    findPackagedBinary: () => null,
  });

  assert.equal(resolution.available, false);
  assert.deepEqual(resolution, {
    available: false,
    reason: 'missing-engine',
    platformPackage: '@openai/codex-darwin-arm64',
    detail: 'Codex engine is not installed: the optional dependency @openai/codex-darwin-arm64 is missing and no codex CLI was found on PATH (the login shell\'s PATH was checked too).',
  });
});

test('resolveCodexExecutable resolves the user-installed codex through the login shell', () => {
  // The shipped component carries no packaged engine, so under a service the
  // user's own codex (invisible to the stripped service PATH) is the last
  // source; the login shell finds it.
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly([]),
    env: {},
    resolveAgentCommand: () => ({
      executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/codex',
      childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
      source: 'login-shell',
    }),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'login-shell',
    executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/codex',
    ignoredConfiguredPath: null,
    childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
  });
});

/**
 * The dev-win measured failure (e2e-leg-report §7): the Windows resolution
 * lands on npm-global's extension-less shim (`...\npm\codex`), which a direct
 * spawn refuses with ENOENT — the spawnable sibling is `codex.cmd`. These
 * tests build that layout in a temp dir: a statSync maps every win32-style
 * candidate onto the fixture file with the same basename, so the probe order
 * and the no-sibling fallback are pinned without a Windows host.
 */
const WIN32_NPM_CODEX = 'C:\\Users\\u\\AppData\\Roaming\\npm\\codex';

/** statSync that resolves win32 candidates against temp-dir fixtures by basename. */
function statAgainstFixtures(root: string): typeof fs.statSync {
  return ((candidate: string) => fs.statSync(path.join(root, path.win32.basename(candidate)))) as unknown as typeof fs.statSync;
}

function win32Dependencies(overrides: Partial<ResolveCodexExecutableDependencies> = {}): ResolveCodexExecutableDependencies {
  return {
    platform: 'win32',
    arch: 'x64',
    env: {},
    findPackagedBinary: () => null,
    ...overrides,
  };
}

function fixtureRoot(t: TestContext, files: string[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-codex-win32-'));
  for (const file of files) fs.writeFileSync(path.join(root, file), 'shim');
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('win32: an extension-less resolution picks the .cmd sibling (measured dev-win ENOENT)', (t) => {
  const root = fixtureRoot(t, ['codex', 'codex.cmd']);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statAgainstFixtures(root),
    resolveAgentCommand: () => ({
      executablePath: WIN32_NPM_CODEX,
      childSearchPath: 'C:\\Users\\u\\AppData\\Roaming\\npm;C:\\Windows',
      source: 'windows-user-path',
    }),
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'login-shell',
    executablePath: `${WIN32_NPM_CODEX}.cmd`,
    ignoredConfiguredPath: null,
    childSearchPath: 'C:\\Users\\u\\AppData\\Roaming\\npm;C:\\Windows',
  });
});

test('win32: the .exe sibling wins when no .cmd exists (no vendor exe present)', (t) => {
  const root = npmGlobalFixtureRoot(t, []);
  fs.rmSync(path.join(root, win32PathTail(`${WIN32_NPM_CODEX}.cmd`)));
  fs.writeFileSync(path.join(root, win32PathTail(`${WIN32_NPM_CODEX}.exe`)), 'exe');
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statWin32Layout(root),
    resolveAgentCommand: () => ({
      executablePath: WIN32_NPM_CODEX,
      childSearchPath: null,
      source: 'process-path',
    }),
  }));

  assert.equal(resolution.available, true);
  assert.equal(resolution.executablePath, `${WIN32_NPM_CODEX}.exe`);
});

test('win32: a configured DVA_CODEX_PATH extension-less shim gets the same .cmd probe', (t) => {
  const root = fixtureRoot(t, ['codex', 'codex.cmd']);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statAgainstFixtures(root),
    env: { DVA_CODEX_PATH: WIN32_NPM_CODEX },
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: `${WIN32_NPM_CODEX}.cmd`,
    ignoredConfiguredPath: null,
  });
});

test('win32: no .cmd/.exe sibling keeps the original path (behavior does not degrade)', (t) => {
  const root = fixtureRoot(t, ['codex']);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statAgainstFixtures(root),
    resolveAgentCommand: () => ({
      executablePath: WIN32_NPM_CODEX,
      childSearchPath: null,
      source: 'process-path',
    }),
  }));

  assert.equal(resolution.available, true);
  assert.equal(resolution.executablePath, WIN32_NPM_CODEX);
});

test('win32: a candidate that already carries an extension is not re-probed', (t) => {
  // codex.exe resolved from the packaged engine must stay codex.exe even with a
  // codex.cmd next to it — the probe only fires for extension-less candidates.
  const root = fixtureRoot(t, ['codex.cmd']);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statAgainstFixtures(root),
    resolveAgentCommand: () => ({
      executablePath: `${WIN32_NPM_CODEX}.exe`,
      childSearchPath: null,
      source: 'process-path',
    }),
  }));

  assert.equal(resolution.available, true);
  assert.equal(resolution.executablePath, `${WIN32_NPM_CODEX}.exe`);
});

/**
 * The dev-win wave-4 measured failure: `@openai/codex-sdk` spawns its resolved
 * path with a bare `spawn` (no shell), and Node >= 20.12 refuses `.cmd` with
 * EINVAL — so the wave-3 `.cmd` answer is still not spawnable. A global npm
 * install ships the real binary inside the launcher package
 * (`<npmRoot>\node_modules\@openai\codex\node_modules\@openai\codex-win32-x64\
 * vendor\<triple>\bin\codex.exe`), so these fixtures build that full layout in
 * a temp dir and pin: vendor exe wins when present, `.cmd` stays when not, and
 * an explicit DVA_CODEX_PATH never gets the derivation.
 */
const WIN32_NPM_ROOT = 'C:\\Users\\u\\AppData\\Roaming\\npm';
const WIN32_VENDOR_X86 = path.win32.join(
  WIN32_NPM_ROOT, 'node_modules', '@openai', 'codex', 'node_modules', '@openai', 'codex-win32-x64',
  'vendor', 'x86_64-pc-windows-msvc', 'bin', 'codex.exe',
);
const WIN32_VENDOR_ARM64 = path.win32.join(
  WIN32_NPM_ROOT, 'node_modules', '@openai', 'codex', 'node_modules', '@openai', 'codex-win32-x64',
  'vendor', 'aarch64-pc-windows-msvc', 'bin', 'codex.exe',
);

/** statSync that maps a win32 candidate onto the fixture tree by its path tail. */
function statWin32Layout(root: string): typeof fs.statSync {
  return ((candidate: string) => fs.statSync(path.join(root, win32PathTail(candidate)))) as unknown as typeof fs.statSync;
}

/** The path below its drive letter, as posix separators under the fixture root. */
function win32PathTail(candidate: string): string {
  return candidate.replace(/^[A-Za-z]:[\\/]/, '').split(/[\\/]/).join(path.sep);
}

/** Builds the WIN32_NPM_ROOT layout under root; vendorExes are full win32 paths. */
function npmGlobalFixtureRoot(t: TestContext, vendorExes: string[]): string {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-codex-npm-global-'));
  const npmRoot = path.join(root, win32PathTail(WIN32_NPM_ROOT));
  fs.mkdirSync(npmRoot, { recursive: true });
  for (const shim of ['codex', 'codex.cmd']) fs.writeFileSync(path.join(npmRoot, shim), 'shim');
  for (const exe of vendorExes) {
    const exePath = path.join(root, win32PathTail(exe));
    fs.mkdirSync(path.dirname(exePath), { recursive: true });
    fs.writeFileSync(exePath, 'exe');
  }
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  return root;
}

test('win32: an npm-global shim resolves to the vendor codex.exe, not the .cmd (measured dev-win EINVAL)', (t) => {
  const root = npmGlobalFixtureRoot(t, [WIN32_VENDOR_X86]);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statWin32Layout(root),
    resolveAgentCommand: () => ({
      executablePath: WIN32_NPM_CODEX,
      childSearchPath: `${WIN32_NPM_ROOT};C:\\Windows`,
      source: 'windows-user-path',
    }),
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'login-shell',
    executablePath: WIN32_VENDOR_X86,
    ignoredConfiguredPath: null,
    childSearchPath: `${WIN32_NPM_ROOT};C:\\Windows`,
  });
});

test('win32: the aarch64 vendor exe is used when x86_64 is absent', (t) => {
  const root = npmGlobalFixtureRoot(t, [WIN32_VENDOR_ARM64]);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statWin32Layout(root),
    resolveAgentCommand: () => ({
      executablePath: `${WIN32_NPM_CODEX}.cmd`,
      childSearchPath: null,
      source: 'windows-user-path',
    }),
  }));

  assert.equal(resolution.available, true);
  assert.equal(resolution.executablePath, WIN32_VENDOR_ARM64);
});

test('win32: no vendor exe keeps the wave-3 .cmd answer (behavior does not degrade)', (t) => {
  const root = npmGlobalFixtureRoot(t, []);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statWin32Layout(root),
    resolveAgentCommand: () => ({
      executablePath: WIN32_NPM_CODEX,
      childSearchPath: null,
      source: 'windows-user-path',
    }),
  }));

  assert.equal(resolution.available, true);
  assert.equal(resolution.executablePath, `${WIN32_NPM_CODEX}.cmd`);
});

test('win32: an explicit DVA_CODEX_PATH shim never gets the vendor derivation', (t) => {
  const root = npmGlobalFixtureRoot(t, [WIN32_VENDOR_X86]);
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statWin32Layout(root),
    env: { DVA_CODEX_PATH: WIN32_NPM_CODEX },
    resolveAgentCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: `${WIN32_NPM_CODEX}.cmd`,
    ignoredConfiguredPath: null,
  });
});

test('win32: a bare configured command name stays a PATH lookup (no cwd probing)', () => {
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statOnly([]),
    env: { DVA_CODEX_PATH: 'codex' },
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: 'codex',
    ignoredConfiguredPath: null,
  });
});

test('win32: the packaged engine resolution is untouched (already codex.exe)', (t) => {
  const root = fixtureRoot(t, ['codex.cmd']);
  const packagedPath = 'C:\\engine\\@openai\\codex-win32-x64\\vendor\\x86_64-pc-windows-msvc\\bin\\codex.exe';
  const resolution = resolveCodexExecutable(win32Dependencies({
    statSync: statAgainstFixtures(root),
    findPackagedBinary: () => packagedPath,
  }));

  assert.deepEqual(resolution, {
    available: true,
    source: 'packaged',
    executablePath: packagedPath,
    ignoredConfiguredPath: null,
  });
});

test('resolveCodexExecutable names the configured path it could not use', () => {
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    statSync: statOnly([]),
    env: { DVA_CODEX_PATH: '/missing/codex' },
    findPackagedBinary: () => null,
  });

  assert.equal(resolution.available, false);
  assert.equal(
    (resolution as { detail: string }).detail,
    'Codex engine is not installed: DVA_CODEX_PATH points at a missing file (/missing/codex) and @openai/codex-darwin-arm64 is missing.',
  );
});

test('resolveCodexExecutable refuses to claim availability on an unsupported platform', () => {
  const resolution = resolveCodexExecutable({
    ...baseDependencies,
    platform: 'freebsd',
    arch: 'x64',
    env: {},
    statSync: statOnly([]),
  });

  assert.deepEqual(resolution, {
    available: false,
    reason: 'unsupported-platform',
    platformPackage: null,
    detail: 'No Codex engine is published for freebsd-x64.',
  });
});

/**
 * The invariant this module exists for: the answer it gives is the answer the
 * runtime gets. Asserted against the real SDK in both directions, because the
 * failure it guards against is silent - a status card that says "connected"
 * while `new Codex()` throws on the same machine.
 */
test('the resolution agrees with what the Codex SDK does on this machine', () => {
  const resolution = resolveCodexExecutable();
  const constructClient = () => (
    resolution.available && (resolution.source === 'configured' || resolution.source === 'login-shell')
      ? new Codex({ codexPathOverride: resolution.executablePath })
      : new Codex()
  );

  if (resolution.available) {
    assert.doesNotThrow(constructClient, 'the resolver reported an engine the SDK cannot construct a client for');
  } else {
    assert.throws(
      constructClient,
      /Unable to locate Codex CLI binaries|Missing optional dependency/,
      'the resolver reported no engine but the SDK found one',
    );
  }
});
