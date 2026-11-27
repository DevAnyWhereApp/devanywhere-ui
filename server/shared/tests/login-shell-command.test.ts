import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';

import {
  applyAgentSearchPath,
  clearAgentCommandCache,
  isAgentCommandRunnable,
  planAgentSpawn,
  resolveAgentCommand,
} from '../login-shell-command.js';

/**
 * Pins for the login-shell command resolver. The failure it exists for: a
 * launchd/systemd service runs with a stripped PATH (no nvm, no Homebrew), so
 * every agent probe (`isCommandRunnable`) and every bare-name spawn missed CLIs
 * the user had installed — chat reported "native binary not found at claude"
 * on a machine where `claude` works fine in a terminal.
 */

const NVM_CLAUDE = '/home/u/.nvm/versions/node/v22.21.1/bin/claude';
const LOGIN_PATH = `/home/u/.nvm/versions/node/v22.21.1/bin:/usr/local/bin:/usr/bin:/bin`;

function loginShellHit(command: string, resolved: string, shellPath: string): string {
  return `__DVA_CMD__${resolved}__DVA_PATH__${shellPath}__DVA_END__`;
}

/** accessSync fake: only the listed absolute paths exist as executables. */
function accessSyncFor(executables: string[]): typeof fs.accessSync {
  return ((candidate: string) => {
    if (!executables.includes(candidate)) {
      throw new Error(`ENOENT: ${candidate}`);
    }
  }) as unknown as typeof fs.accessSync;
}

test('a command on the process PATH resolves there without touching a login shell', () => {
  clearAgentCommandCache();
  let shellCalls = 0;
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin' },
    platform: 'darwin',
    accessSync: accessSyncFor(['/usr/bin/claude']),
    execFileSync: (() => {
      shellCalls += 1;
      throw new Error('must not spawn a shell');
    }) as never,
  });

  assert.equal(resolution.source, 'process-path');
  assert.equal(resolution.executablePath, '/usr/bin/claude');
  // Found on the process PATH: the child inherits the parent env untouched.
  assert.equal(resolution.childSearchPath, null);
  assert.equal(shellCalls, 0);
});

test('a command missing from the service PATH resolves through the user login shell', () => {
  clearAgentCommandCache();
  const scripts: string[] = [];
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin:/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([NVM_CLAUDE]),
    execFileSync: ((file: string, args: string[]) => {
      scripts.push(`${file} ${args.join(' ')}`);
      return loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH);
    }) as never,
  });

  assert.equal(resolution.source, 'login-shell');
  assert.equal(resolution.executablePath, NVM_CLAUDE);
  assert.equal(resolution.childSearchPath, LOGIN_PATH);
  assert.equal(scripts.length, 1);
  assert.match(scripts[0], /\/bin\/zsh .*-lic/);
});

test('interactive-shell noise around the markers does not corrupt the parse', () => {
  clearAgentCommandCache();
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([NVM_CLAUDE]),
    execFileSync: (() => `oh-my-zsh update banner\n${loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH)}\n`) as never,
  });

  assert.equal(resolution.executablePath, NVM_CLAUDE);
  assert.equal(resolution.childSearchPath, LOGIN_PATH);
});

test('a command missing everywhere reports not-found instead of guessing', () => {
  clearAgentCommandCache();
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([]),
    execFileSync: (() => loginShellHit('claude', '', LOGIN_PATH)) as never,
  });

  assert.equal(resolution.source, 'not-found');
  assert.equal(resolution.executablePath, null);
  assert.equal(resolution.childSearchPath, null);
});

test('a resolved path that does not exist is not handed back', () => {
  clearAgentCommandCache();
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([]),
    execFileSync: (() => loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH)) as never,
  });

  assert.equal(resolution.executablePath, null);
});

test('a login shell that errors (timeout, rc failure) is a miss, not a crash', () => {
  clearAgentCommandCache();
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([]),
    execFileSync: (() => {
      throw new Error('timed out');
    }) as never,
  });

  assert.equal(resolution.source, 'not-found');
});

test('a missing login shell falls through to the next candidate', () => {
  clearAgentCommandCache();
  const shells: string[] = [];
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: '/usr/bin' },
    platform: 'linux',
    existsSync: ((candidate: string) => candidate === '/bin/bash') as unknown as typeof fs.existsSync,
    accessSync: accessSyncFor([NVM_CLAUDE]),
    execFileSync: ((file: string) => {
      shells.push(file);
      return loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH);
    }) as never,
  });

  assert.equal(resolution.executablePath, NVM_CLAUDE);
  assert.deepEqual(shells, ['/bin/bash']);
});

test('positive resolutions are cached for the process lifetime', () => {
  clearAgentCommandCache();
  let shellCalls = 0;
  const deps = {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin' as NodeJS.Platform,
    existsSync: () => true,
    accessSync: accessSyncFor([NVM_CLAUDE]),
    execFileSync: (() => {
      shellCalls += 1;
      return loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH);
    }) as never,
  };

  resolveAgentCommand('claude', deps);
  resolveAgentCommand('claude', deps);
  resolveAgentCommand('codex', deps);

  assert.equal(shellCalls, 2);
});

test('a miss is cached briefly, then re-probed so a fresh install is picked up', () => {
  clearAgentCommandCache();
  let shellCalls = 0;
  let now = 1_000;
  const deps = {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin' as NodeJS.Platform,
    existsSync: () => true,
    accessSync: accessSyncFor([]),
    nowMs: () => now,
    execFileSync: (() => {
      shellCalls += 1;
      return loginShellHit('claude', '', LOGIN_PATH);
    }) as never,
  };

  assert.equal(resolveAgentCommand('claude', deps).executablePath, null);
  resolveAgentCommand('claude', deps);
  assert.equal(shellCalls, 1, 'the second probe inside the TTL reuses the miss');

  now += 61_000;
  resolveAgentCommand('claude', deps);
  assert.equal(shellCalls, 2, 'past the TTL the next probe runs the shell again');
});

test('on Windows the persistent user Path from the registry is searched', () => {
  clearAgentCommandCache();
  const userBin = 'C:\\Users\\u\\AppData\\Roaming\\npm';
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: 'C:\\Windows\\System32' },
    platform: 'win32',
    accessSync: accessSyncFor([`${userBin}\\claude.CMD`]),
    execFileSync: ((file: string, args: string[]) => {
      assert.equal(file, 'cmd.exe');
      assert.deepEqual(args.slice(0, 3), ['/d', '/s', '/c']);
      assert.match(args[3], /chcp 65001>nul & reg query HKCU\\Environment \/v Path/);
      return `\r\n    Path    REG_SZ    ${userBin};C:\\Users\\u\\.bin\r\n`;
    }) as never,
  });

  assert.equal(resolution.source, 'windows-user-path');
  assert.equal(resolution.executablePath, `${userBin}\\claude.CMD`);
  assert.equal(
    resolution.childSearchPath,
    `C:\\Windows\\System32;${userBin};C:\\Users\\u\\.bin`,
  );
});

test('on Windows the registry user Path is read as UTF-8 via chcp 65001 so CJK entries survive', () => {
  // reg.exe echoes values in the console OEM codepage (GBK on a Chinese
  // install); decoded as UTF-8 a literal C:\Users\dev entry turned to
  // mojibake and the merged search path pointed at nonexistent directories.
  clearAgentCommandCache();
  const userBin = 'C:\\Users\\dev-user\\AppData\\Roaming\\npm';
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: 'C:\\Windows\\System32' },
    platform: 'win32',
    accessSync: accessSyncFor([`${userBin}\\claude.CMD`]),
    execFileSync: ((file: string, args: string[]) => {
      assert.equal(file, 'cmd.exe');
      assert.deepEqual(args.slice(0, 3), ['/d', '/s', '/c']);
      assert.match(args[3], /chcp 65001>nul & reg query HKCU\\Environment \/v Path/);
      return `\r\n    Path    REG_SZ    ${userBin}\r\n`;
    }) as never,
  });

  assert.equal(resolution.source, 'windows-user-path');
  assert.equal(resolution.executablePath, `${userBin}\\claude.CMD`);
  assert.equal(resolution.childSearchPath, `C:\\Windows\\System32;${userBin}`);
});

test('on Windows a registry read failure is a miss, not a crash', () => {
  clearAgentCommandCache();
  const resolution = resolveAgentCommand('claude', {
    env: { PATH: 'C:\\Windows\\System32' },
    platform: 'win32',
    accessSync: accessSyncFor([]),
    execFileSync: (() => {
      throw new Error('reg.exe failed');
    }) as never,
  });

  assert.equal(resolution.source, 'not-found');
});

test('applyAgentSearchPath writes the PATH under its existing key and never duplicates', () => {
  const env = { PATH: '/usr/bin', HOME: '/home/u' };
  const merged = applyAgentSearchPath(env, LOGIN_PATH);
  assert.equal(merged.PATH, LOGIN_PATH);
  assert.equal(env.PATH, '/usr/bin', 'the input env object is not mutated');

  const windowsEnv = { Path: 'C:\\Windows\\System32', USERPROFILE: 'C:\\Users\\u' };
  const windowsMerged = applyAgentSearchPath(windowsEnv, 'C:\\Users\\u\\.bin');
  assert.equal(windowsMerged.Path, 'C:\\Users\\u\\.bin');
  assert.equal(windowsMerged.PATH, undefined);

  const untouched = applyAgentSearchPath(env, null);
  assert.equal(untouched, env);
});

test('isAgentCommandRunnable verifies the login-shell hit with the login PATH, not the service PATH', () => {
  clearAgentCommandCache();
  const seenEnv: (NodeJS.ProcessEnv | undefined)[] = [];
  const runnable = isAgentCommandRunnable('claude', ['--version'], {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([NVM_CLAUDE]),
    execFileSync: (() => loginShellHit('claude', NVM_CLAUDE, LOGIN_PATH)) as never,
    spawnSync: ((file: string, args: string[], options: { env?: NodeJS.ProcessEnv }) => {
      seenEnv.push(options.env);
      assert.equal(file, NVM_CLAUDE);
      assert.deepEqual(args, ['--version']);
      return { status: 0 };
    }) as never,
  });

  assert.equal(runnable, true);
  assert.equal(seenEnv[0]?.PATH, LOGIN_PATH, 'the probe child runs with the login-shell PATH');
});

test('isAgentCommandRunnable says no when nothing resolves anywhere', () => {
  clearAgentCommandCache();
  const runnable = isAgentCommandRunnable('claude', ['--version'], {
    env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
    platform: 'darwin',
    existsSync: () => true,
    accessSync: accessSyncFor([]),
    execFileSync: (() => loginShellHit('claude', '', LOGIN_PATH)) as never,
    spawnSync: (() => {
      throw new Error('must not spawn');
    }) as never,
  });

  assert.equal(runnable, false);
});

test('planAgentSpawn runs a JavaScript launcher through node, as the SDKs do', () => {
  clearAgentCommandCache();
  const script = '/home/u/.nvm/versions/node/v22.21.1/lib/node_modules/@openai/codex/bin/codex.js';
  const plan = planAgentSpawn('codex', {
    env: { PATH: '/usr/bin' },
    deps: {
      env: { PATH: '/usr/bin', SHELL: '/bin/bash' },
      platform: 'linux',
      existsSync: () => true,
      accessSync: accessSyncFor([script]),
      execFileSync: (() => loginShellHit('codex', script, LOGIN_PATH)) as never,
      execPath: '/usr/local/bin/node',
    },
  });

  assert.equal(plan.found, true);
  assert.equal(plan.file, '/usr/local/bin/node');
  assert.deepEqual(plan.argsPrefix, [script]);
  assert.equal(plan.env.PATH, LOGIN_PATH);
});

test('planAgentSpawn spawns a native resolution directly and passes the bare name through on a miss', () => {
  clearAgentCommandCache();
  const found = planAgentSpawn('opencode', {
    env: { PATH: '/usr/bin' },
    deps: {
      env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
      platform: 'darwin',
      existsSync: () => true,
      accessSync: accessSyncFor(['/opt/homebrew/bin/opencode']),
      execFileSync: (() => loginShellHit('opencode', '/opt/homebrew/bin/opencode', LOGIN_PATH)) as never,
    },
  });
  assert.deepEqual([found.file, found.argsPrefix], ['/opt/homebrew/bin/opencode', []]);

  clearAgentCommandCache();
  const missing = planAgentSpawn('opencode', {
    env: { PATH: '/usr/bin' },
    deps: {
      env: { PATH: '/usr/bin', SHELL: '/bin/zsh' },
      platform: 'darwin',
      existsSync: () => true,
      accessSync: accessSyncFor([]),
      execFileSync: (() => loginShellHit('opencode', '', LOGIN_PATH)) as never,
    },
  });
  assert.equal(missing.found, false);
  assert.equal(missing.file, 'opencode', 'legacy bare-name behavior when nothing resolves');
  assert.equal(missing.env.PATH, '/usr/bin');
});
