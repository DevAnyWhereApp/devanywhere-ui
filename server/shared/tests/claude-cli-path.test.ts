import assert from 'node:assert/strict';
import test from 'node:test';

import {
  resolveClaudeCodeExecutablePath,
  resolveClaudeCodeLaunch,
  resolveClaudeRuntime,
  type ResolveClaudeCodeExecutablePathDependencies,
} from '@/shared/claude-cli-path.js';

/** Every probe-side test injects this so no real login shell is ever spawned. */
const NOTHING_RESOLVES = () => ({ executablePath: null, childSearchPath: null, source: 'not-found' as const });

test('resolveClaudeCodeExecutablePath resolves the npm Claude wrapper to its native exe on Windows', () => {
  const wrapperDir = 'C:\\nvm4w\\nodejs';
  const nativePath = `${wrapperDir}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`;
  const execFileSync =
    (() => `${wrapperDir}\\claude\r\n${wrapperDir}\\claude.cmd\r\n`) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];
  const readFileSync = (() => '') as unknown as ResolveClaudeCodeExecutablePathDependencies['readFileSync'];

  const resolved = resolveClaudeCodeExecutablePath('claude', {
    platform: 'win32',
    execFileSync,
    existsSync: (candidate) => candidate === nativePath,
    readFileSync,
  });

  assert.equal(resolved, nativePath);
});

test('resolveClaudeCodeExecutablePath keeps an explicit JavaScript launcher path unchanged', () => {
  const scriptPath = 'C:\\tools\\claude.js';

  const resolved = resolveClaudeCodeExecutablePath(scriptPath, {
    platform: 'win32',
  });

  assert.equal(resolved, scriptPath);
});

test('resolveClaudeCodeExecutablePath can parse a wrapper file path containing letters r and n before claude.exe', () => {
  const wrapperPath = 'C:\\tools\\claude';
  const nativePath = 'C:\\tools\\custom\\bin\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe';
  const readFileSync = (() => `exec "$basedir/custom/bin/node_modules/@anthropic-ai/claude-code/bin/claude.exe" "$@"`) as unknown as ResolveClaudeCodeExecutablePathDependencies['readFileSync'];

  const resolved = resolveClaudeCodeExecutablePath(wrapperPath, {
    platform: 'win32',
    existsSync: (candidate) => candidate === nativePath,
    readFileSync,
  });

  assert.equal(resolved, nativePath);
});

test('resolveClaudeCodeExecutablePath keeps an explicitly configured command when PATH lookup fails', () => {
  const execFileSync = (() => {
    throw new Error('not found');
  }) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];

  const resolved = resolveClaudeCodeExecutablePath('claude', {
    platform: 'win32',
    execFileSync,
  });

  assert.equal(resolved, 'claude');
});

test('resolveClaudeCodeExecutablePath returns undefined on Windows when the default resolves to nothing', () => {
  // The SDK spawns this path directly, so a bare `claude` would fail with
  // "native binary not found at claude"; undefined means "use your own binary".
  const execFileSync = (() => {
    throw new Error('not found');
  }) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];

  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'win32',
    execFileSync,
  });

  assert.equal(resolved, undefined);
});

test('resolveClaudeCodeExecutablePath returns undefined when every wrapper on PATH is a JavaScript launcher', () => {
  // An older global install ships cli.js and no bin/claude.exe, so nothing on
  // PATH maps to a native binary the SDK can spawn.
  const wrapperDir = 'C:\\Users\\dev\\AppData\\Roaming\\npm';
  const execFileSync =
    (() => `${wrapperDir}\\claude\r\n${wrapperDir}\\claude.cmd\r\n`) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];
  const readFileSync = (() => 'exec node "$basedir/node_modules/@anthropic-ai/claude-code/cli.js" "$@"') as unknown as ResolveClaudeCodeExecutablePathDependencies['readFileSync'];

  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'win32',
    execFileSync,
    existsSync: () => false,
    readFileSync,
  });

  assert.equal(resolved, undefined);
});

test('resolveClaudeCodeExecutablePath still resolves the native exe when both installs are on PATH', () => {
  const staleDir = 'C:\\Users\\dev\\AppData\\Roaming\\npm';
  const nativeDir = 'C:\\nvm4w\\nodejs';
  const nativePath = `${nativeDir}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`;
  const execFileSync =
    (() => `${staleDir}\\claude\r\n${nativeDir}\\claude\r\n`) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];
  const readFileSync = (() => 'exec node "$basedir/node_modules/@anthropic-ai/claude-code/cli.js" "$@"') as unknown as ResolveClaudeCodeExecutablePathDependencies['readFileSync'];

  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'win32',
    execFileSync,
    existsSync: (candidate) => candidate === nativePath,
    readFileSync,
  });

  assert.equal(resolved, nativePath);
});

test('resolveClaudeCodeExecutablePath reads where.exe output as UTF-8 via chcp 65001 so CJK profile dirs survive', () => {
  // where.exe writes in the console OEM codepage (GBK on a Chinese install);
  // a bare execFileSync decodes it as UTF-8, so C:\Users\dev came back as
  // mojibake and every wrapper probe ran against a path that does not exist.
  // The lookup must go through cmd's chcp 65001 so where emits UTF-8.
  const npmGlobal = 'C:\\Users\\dev-user\\AppData\\Roaming\\npm';
  const nativePath = `${npmGlobal}\\node_modules\\@anthropic-ai\\claude-code\\bin\\claude.exe`;
  const probed: string[] = [];
  const execFileSync = ((file: string, args: string[]) => {
    assert.equal(file, 'cmd.exe');
    assert.deepEqual(args.slice(0, 3), ['/d', '/s', '/c']);
    // The pattern must stay unquoted: where.exe treats a quoted argument as a
    // literal pattern, so `where "claude"` finds nothing on a real machine
    // (【实测】dev-win: where "claude" fails / where claude succeeds). The
    // configured value here is a bare command name — no space scenario.
    assert.match(args[3], /chcp 65001>nul & where claude\b/);
    assert.ok(!args[3].includes('"'), 'where pattern must carry no quotes');
    return `${npmGlobal}\\claude\r\n${npmGlobal}\\claude.cmd\r\n`;
  }) as unknown as ResolveClaudeCodeExecutablePathDependencies['execFileSync'];

  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'win32',
    execFileSync,
    existsSync: (candidate) => {
      probed.push(String(candidate));
      return candidate === nativePath;
    },
    readFileSync: (() => 'exec node "$basedir/node_modules/@anthropic-ai/claude-code/cli.js" "$@"') as unknown as ResolveClaudeCodeExecutablePathDependencies['readFileSync'],
  });

  assert.equal(resolved, nativePath);
  assert.ok(probed.includes(nativePath), 'the native exe is probed verbatim, no mojibake');
});

test('resolveClaudeCodeExecutablePath resolves the bare default through the user PATH on Unix', () => {
  // Under launchd/systemd the process PATH has no nvm entry; the login shell's
  // does. The bare `claude` must resolve there instead of being handed to the
  // SDK to die with "native binary not found at claude".
  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'darwin',
    resolveAgentCommand: () => ({
      executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/claude',
      childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
      source: 'login-shell',
    }),
  });

  assert.equal(resolved, '/Users/u/.nvm/versions/node/v22.21.1/bin/claude');
});

test('resolveClaudeCodeExecutablePath returns undefined on Unix when the default resolves nowhere', () => {
  // undefined means "SDK, use your own bundled binary" — the same contract the
  // Windows branch already had for an unresolved default.
  const resolved = resolveClaudeCodeExecutablePath(undefined, {
    platform: 'linux',
    resolveAgentCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
  });

  assert.equal(resolved, undefined);
});

test('resolveClaudeCodeExecutablePath keeps an explicitly configured bare command on a Unix miss', () => {
  const resolved = resolveClaudeCodeExecutablePath('claude', {
    platform: 'linux',
    resolveAgentCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
  });

  assert.equal(resolved, 'claude');
});

test('resolveClaudeCodeExecutablePath leaves an explicit path untouched', () => {
  const resolved = resolveClaudeCodeExecutablePath('/opt/claude/bin/claude', {
    platform: 'linux',
    resolveAgentCommand: () => {
      throw new Error('an explicit path must not trigger a lookup');
    },
  });

  assert.equal(resolved, '/opt/claude/bin/claude');
});

test('resolveClaudeCodeLaunch carries the login-shell PATH for the spawned child', () => {
  const launch = resolveClaudeCodeLaunch(undefined, {
    platform: 'darwin',
    resolveAgentCommand: () => ({
      executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/claude',
      childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
      source: 'login-shell',
    }),
  });

  assert.deepEqual(launch, {
    executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/claude',
    childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
  });
});

// The launch resolver hands back undefined for an unresolved default, so "a
// path came back" is not evidence by itself; the probe must actually run the
// resolved CLI. These cases pin the whole answer the auth status reads.
test('resolveClaudeRuntime accepts a configured CLI that launches', () => {
  const resolution = resolveClaudeRuntime({
    platform: 'linux',
    env: { CLAUDE_CLI_PATH: '/opt/claude/bin/claude' },
    isRunnable: () => true,
    resolvePackagedBinary: () => '/sdk/@anthropic-ai/claude-agent-sdk-linux-x64/claude',
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: '/opt/claude/bin/claude',
    ignoredConfiguredPath: null,
  });
});

test('resolveClaudeRuntime falls back to the SDK binary and reports the CLI it could not launch', () => {
  const packagedPath = '/sdk/@anthropic-ai/claude-agent-sdk-linux-x64/claude';
  const resolution = resolveClaudeRuntime({
    platform: 'linux',
    env: { CLAUDE_CLI_PATH: '/opt/claude/bin/claude' },
    isRunnable: () => false,
    resolvePackagedBinary: () => packagedPath,
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'packaged',
    executablePath: packagedPath,
    ignoredConfiguredPath: '/opt/claude/bin/claude',
  });
});

test('resolveClaudeRuntime reports the missing platform package when neither source launches', () => {
  const resolution = resolveClaudeRuntime({
    platform: 'linux',
    arch: 'x64',
    env: {},
    isRunnable: () => false,
    resolvePackagedBinary: () => null,
    resolveAgentCommand: NOTHING_RESOLVES,
  });

  assert.deepEqual(resolution, {
    available: false,
    reason: 'missing-engine',
    platformPackage: '@anthropic-ai/claude-agent-sdk-linux-x64',
    detail: 'Claude engine is not installed: @anthropic-ai/claude-agent-sdk-linux-x64 is missing and no claude CLI was found on PATH (the login shell\'s PATH was checked too).',
  });
});

test('resolveClaudeRuntime probes the login-shell-resolved CLI with the login-shell PATH', () => {
  // The service-mode happy path: claude is not on the stripped service PATH,
  // the user's login shell resolves it, and the probe must run it with that
  // PATH (the npm launcher's `env node` shebang needs it).
  const probed: { command: string; env?: NodeJS.ProcessEnv }[] = [];
  const resolution = resolveClaudeRuntime({
    platform: 'darwin',
    env: { PATH: '/usr/bin:/bin' },
    isRunnable: (command: string, env?: NodeJS.ProcessEnv) => {
      probed.push({ command, env });
      return true;
    },
    resolvePackagedBinary: () => null,
    resolveAgentCommand: () => ({
      executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/claude',
      childSearchPath: '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin',
      source: 'login-shell' as const,
    }),
  });

  assert.deepEqual(resolution, {
    available: true,
    source: 'configured',
    executablePath: '/Users/u/.nvm/versions/node/v22.21.1/bin/claude',
    ignoredConfiguredPath: null,
  });
  assert.equal(probed.length, 1);
  assert.equal(probed[0].command, '/Users/u/.nvm/versions/node/v22.21.1/bin/claude');
  assert.equal(probed[0].env?.PATH, '/Users/u/.nvm/versions/node/v22.21.1/bin:/usr/bin:/bin');
});

test('resolveClaudeRuntime names an explicitly configured CLI that is gone', () => {
  const resolution = resolveClaudeRuntime({
    platform: 'linux',
    arch: 'arm64',
    env: { CLAUDE_CLI_PATH: '/gone/claude' },
    isRunnable: () => false,
    resolvePackagedBinary: () => null,
    resolveAgentCommand: NOTHING_RESOLVES,
  });

  assert.equal(resolution.available, false);
  assert.equal(
    (resolution as { detail: string }).detail,
    'Claude engine is not installed: no runnable Claude CLI was found (tried /gone/claude) and @anthropic-ai/claude-agent-sdk-linux-arm64 is missing.',
  );
});
