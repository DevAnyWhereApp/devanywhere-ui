import assert from 'node:assert/strict';
import test from 'node:test';

import { isCommandRunnable, type CommandRunnableDependencies } from '@/shared/utils.js';

type SpawnResult = ReturnType<NonNullable<CommandRunnableDependencies['spawnSync']>>;

const spawnResult = (overrides: Partial<SpawnResult>): SpawnResult => (
  { error: undefined, status: 0, ...overrides } as SpawnResult
);

/**
 * The regression this helper exists for: a missing binary comes back in the
 * result, not as a throw, so a `try/catch` around `spawn.sync` answers "yes" for
 * a CLI that is not installed. Asserted with a stub that never throws, which is
 * exactly what `cross-spawn` does for ENOENT.
 */
test('isCommandRunnable reports a missing command as not runnable', () => {
  const spawnSync = (() => spawnResult({
    error: Object.assign(new Error('spawn cursor-agent ENOENT'), { code: 'ENOENT' }),
    status: null,
  })) as unknown as NonNullable<CommandRunnableDependencies['spawnSync']>;

  assert.equal(isCommandRunnable('cursor-agent', ['--version'], { spawnSync }), false);
});

test('isCommandRunnable treats a non-zero exit as not runnable', () => {
  const spawnSync = (() => spawnResult({ status: 1 })) as unknown as NonNullable<CommandRunnableDependencies['spawnSync']>;

  assert.equal(isCommandRunnable('cursor-agent', ['--version'], { spawnSync }), false);
});

test('isCommandRunnable accepts a command that answers', () => {
  const spawnSync = (() => spawnResult({})) as unknown as NonNullable<CommandRunnableDependencies['spawnSync']>;

  assert.equal(isCommandRunnable('cursor-agent', ['--version'], { spawnSync }), true);
});

test('isCommandRunnable runs a JavaScript launcher through node, as the SDKs do', () => {
  // A `.js` path is not executable on Windows and has no shebang guarantee on
  // Unix, so the probe has to mirror the SDK: node <script> --version.
  const seen: Array<{ file: string; args: string[] }> = [];
  const spawnSync = ((file: string, args: string[]) => {
    seen.push({ file, args });
    return spawnResult({});
  }) as unknown as NonNullable<CommandRunnableDependencies['spawnSync']>;

  assert.equal(
    isCommandRunnable('/opt/claude/bin/claude.js', ['--version'], { spawnSync, execPath: '/usr/bin/node' }),
    true,
  );
  assert.deepEqual(seen, [{ file: '/usr/bin/node', args: ['/opt/claude/bin/claude.js', '--version'] }]);
});

test('isCommandRunnable reports a throwing spawn as not runnable', () => {
  const spawnSync = (() => {
    throw new Error('EACCES');
  }) as unknown as NonNullable<CommandRunnableDependencies['spawnSync']>;

  assert.equal(isCommandRunnable('cursor-agent', ['--version'], { spawnSync }), false);
});
