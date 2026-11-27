import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { chmodSync, existsSync, readFileSync, statSync } from 'node:fs';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import test from 'node:test';
import type { TestContext } from 'node:test';

import type { ModelSourceRow } from '@/modules/database/index.js';
import { dvaEnsureCodexShim } from '@/modules/dva/codex-shim.js';
import type { DvaEnsureCodexShimDeps } from '@/modules/dva/codex-shim.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const execFileAsync = promisify(execFile);

/**
 * Codex shell shim（Task 8，决策 7-A）。
 *
 * Contract under test (task-8 brief):
 *  - `dvaEnsureCodexShim()` returns `{ shimDir }` with shimDir = `<stateRoot>/bin`
 *    when a default openai-family source (is_default_openai) with an openai
 *    base URL exists AND a real codex binary resolves; otherwise `{ shimDir: null }`
 *    and the previously generated `bin/codex` / `bin/codex.cmd` are removed.
 *  - Both files embed the REAL binary path resolved at generation time (never a
 *    bare command — a bare DVA_CODEX_PATH is resolved to an absolute path first,
 *    so a PATH-first shim dir can never recurse into itself) plus the exact
 *    `--config` set the chat path uses (codex-runtime.provider.js registry
 *    branch, serialized the way @openai/codex-sdk flattens `options.config`).
 *  - The api key never appears in the files: the provider table references
 *    env_key only, and that key is the same one Task 7's defaultEnvForFamily
 *    injects into the PTY env.
 *  - Idempotent: unchanged inputs do not rewrite the file; changed resolution
 *    (user upgraded codex) is picked up on the next call.
 *
 * Isolation: a tmp state root injected via deps — the shim dir is a runtime
 * artifact and never touches the real config root.
 */

function makeRow(overrides: Partial<ModelSourceRow> = {}): ModelSourceRow {
  return {
    id: 3,
    label: 'Moonshot Gateway',
    anthropic_base_url: null,
    openai_base_url: 'https://api.moonshot.cn/v1',
    anthropic_models: '[]',
    openai_models: '["kimi-k3"]',
    api_key: 'sk-registry-secret',
    token_key: 'ANTHROPIC_AUTH_TOKEN',
    openai_wire_api: 'chat',
    is_default_anthropic: 0,
    is_default_openai: 1,
    created_at: '2026-11-05T00:00:00.000Z',
    updated_at: '2026-11-05T00:00:00.000Z',
    ...overrides,
  };
}

function availableAt(executablePath: string): ProviderRuntimeAvailability {
  return { available: true, source: 'packaged', executablePath, ignoredConfiguredPath: null };
}

function makeDeps(home: string, overrides: DvaEnsureCodexShimDeps = {}): DvaEnsureCodexShimDeps {
  return {
    stateRoot: home,
    listModelSources: () => [makeRow()],
    defaultEnvForFamily: (family): Record<string, string> =>
      family === 'openai' ? { DVA_SRC_3_KEY: 'sk-registry-secret' } : {},
    resolveCodex: () => availableAt('/opt/dva/bin/codex'),
    resolveCommand: () => ({ executablePath: null, childSearchPath: null, source: 'not-found' }),
    ...overrides,
  };
}

async function tempStateRoot(t: TestContext): Promise<string> {
  const home = await mkdtemp(path.join(os.tmpdir(), 'dva-codex-shim-'));
  t.after(async () => {
    await rm(home, { recursive: true, force: true });
  });
  return home;
}

/** The exact `--config` argv tokens Task 5's registry branch produces. */
const EXPECTED_TOKENS = [
  'model_provider="dva_src_3"',
  'model_providers.dva_src_3.name="Moonshot Gateway"',
  'model_providers.dva_src_3.base_url="https://api.moonshot.cn/v1"',
  'model_providers.dva_src_3.env_key="DVA_SRC_3_KEY"',
  'model_providers.dva_src_3.wire_api="chat"',
];

test('generates bin/codex and bin/codex.cmd with the real path and the Task 5 --config set', async (t) => {
  const home = await tempStateRoot(t);

  const result = dvaEnsureCodexShim(makeDeps(home));

  assert.deepEqual(result, { shimDir: path.join(home, 'bin') });
  const shimPath = path.join(home, 'bin', 'codex');
  const cmdPath = path.join(home, 'bin', 'codex.cmd');
  assert.ok(existsSync(shimPath), 'POSIX shim written');
  assert.ok(existsSync(cmdPath), 'Windows shim written');
  assert.notEqual(statSync(shimPath).mode & 0o111, 0, 'POSIX shim must be executable');

  const posix = readFileSync(shimPath, 'utf8');
  const win = readFileSync(cmdPath, 'utf8');
  assert.ok(posix.startsWith('#!/bin/sh\n'), 'POSIX shim is a shell script');
  assert.ok(win.startsWith('@echo off\r\n') || win.startsWith('@echo off\n'), 'Windows shim is a batch file');

  // Both files embed the real binary resolved at generation time…
  assert.ok(posix.includes('"/opt/dva/bin/codex"'));
  assert.ok(win.includes('"C:\\opt\\dva\\bin\\codex.exe"') || win.includes('"/opt/dva/bin/codex"'));

  // …append the chat path's --config set (SDK flattening: dotted keys, JSON-quoted values)…
  for (const token of EXPECTED_TOKENS) {
    assert.ok(posix.includes(`--config '${token}'`), `POSIX shim carries ${token}`);
  }
  for (const token of EXPECTED_TOKENS) {
    // cmd layer: embedded quotes are doubled (""), so a token without quotes stays readable.
    const rendered = token.replace(/"/g, '""');
    assert.ok(win.includes(`--config "${rendered}"`), `cmd shim carries ${token}`);
  }

  // …forward user arguments…
  assert.ok(posix.includes('"$@"'));
  assert.ok(win.includes('%*'));

  // api_key 三不：the key travels only as the PTY env value Task 7 injects,
  // never inside the shim files — the provider table references env_key only.
  assert.ok(!posix.includes('sk-registry-secret'), 'api key must not appear in the POSIX shim');
  assert.ok(!win.includes('sk-registry-secret'), 'api key must not appear in the cmd shim');
});

test('the generated POSIX shim really forwards the --config set and user arguments to the real binary', async (t) => {
  const home = await tempStateRoot(t);
  const realDir = await mkdtemp(path.join(os.tmpdir(), 'dva-shim-real-codex-'));
  t.after(async () => {
    await rm(realDir, { recursive: true, force: true });
  });
  const realCodex = path.join(realDir, 'codex');
  await writeFile(realCodex, '#!/bin/sh\nfor arg in "$@"; do printf \'<%s>\\n\' "$arg"; done\n');
  chmodSync(realCodex, 0o755);

  dvaEnsureCodexShim(makeDeps(home, { resolveCodex: () => availableAt(realCodex) }));

  const shimPath = path.join(home, 'bin', 'codex');
  const { stdout } = await execFileAsync('sh', [shimPath, 'user-arg']);
  const forwarded = stdout.split('\n').filter(Boolean);
  for (const token of EXPECTED_TOKENS) {
    assert.ok(forwarded.includes(`<${token}>`), `real binary received --config token: ${token}`);
  }
  assert.ok(forwarded.includes('<user-arg>'), 'user arguments are forwarded after the --config set');
  // Flag/value pairing: every --config is immediately followed by its token.
  for (let i = 0; i < forwarded.length; i += 1) {
    if (forwarded[i] === '<--config>') {
      assert.ok(i + 1 < forwarded.length && forwarded[i + 1].startsWith('<model_'));
    }
  }
});

test('carries the source wire_api into the --config set (codex ≥ chat-drop needs responses)', async (t) => {
  // codex 0.166.0 refuses `wire_api = "chat"` at config load (measured dry-run,
  // e2e-leg-report §3.2), so a source registered for the Responses API must
  // reach the shim's --config tokens as `wire_api="responses"` — the exact
  // string @openai/codex-sdk flattens onto `-c model_providers.<id>.wire_api=`.
  const home = await tempStateRoot(t);

  dvaEnsureCodexShim(makeDeps(home, {
    listModelSources: () => [makeRow({ openai_wire_api: 'responses' })],
  }));

  const posix = readFileSync(path.join(home, 'bin', 'codex'), 'utf8');
  assert.ok(
    posix.includes(`--config 'model_providers.dva_src_3.wire_api="responses"'`),
    'shim must carry the responses wire api token',
  );
  assert.ok(!posix.includes('wire_api="chat"'), 'the chat pin must be gone for a responses source');

  dvaEnsureCodexShim(makeDeps(home, {
    listModelSources: () => [makeRow({ openai_wire_api: 'chat' })],
  }));
  assert.ok(
    readFileSync(path.join(home, 'bin', 'codex'), 'utf8').includes(`--config 'model_providers.dva_src_3.wire_api="chat"'`),
    'a chat source keeps the chat wire api token',
  );
});

test('regenerates when the resolved binary changes, so a user upgrade is never stale', async (t) => {
  const home = await tempStateRoot(t);

  dvaEnsureCodexShim(makeDeps(home, { resolveCodex: () => availableAt('/opt/dva/bin/codex') }));
  dvaEnsureCodexShim(makeDeps(home, { resolveCodex: () => availableAt('/usr/local/bin/codex') }));

  const posix = readFileSync(path.join(home, 'bin', 'codex'), 'utf8');
  assert.ok(!posix.includes('"/opt/dva/bin/codex"'), 'old binary path must be gone');
  assert.ok(posix.includes('"/usr/local/bin/codex"'), 'new binary path embedded');
});

test('is idempotent: unchanged inputs do not rewrite the files', async (t) => {
  const home = await tempStateRoot(t);
  const deps = makeDeps(home);

  dvaEnsureCodexShim(deps);
  const shimPath = path.join(home, 'bin', 'codex');
  const firstMtime = statSync(shimPath).mtimeMs;

  dvaEnsureCodexShim(deps);
  assert.equal(statSync(shimPath).mtimeMs, firstMtime, 'unchanged body must skip the write');
});

test('resolves a bare configured command to an absolute path at generation time', async (t) => {
  const home = await tempStateRoot(t);

  const result = dvaEnsureCodexShim(
    makeDeps(home, {
      resolveCodex: () => ({ available: true, source: 'configured', executablePath: 'codex', ignoredConfiguredPath: null }),
      resolveCommand: () => ({ executablePath: '/usr/local/bin/codex', childSearchPath: null, source: 'login-shell' }),
    }),
  );

  assert.deepEqual(result, { shimDir: path.join(home, 'bin') });
  const posix = readFileSync(path.join(home, 'bin', 'codex'), 'utf8');
  assert.ok(posix.includes('"/usr/local/bin/codex"'), 'bare command resolved to an absolute path');
  assert.ok(!/exec\s+codex[\s"]/.test(posix), 'shim must never exec a bare command (PATH-first self-recursion)');
});

test('returns null and cleans up when there is no default openai source', async (t) => {
  const home = await tempStateRoot(t);
  dvaEnsureCodexShim(makeDeps(home));
  assert.ok(existsSync(path.join(home, 'bin', 'codex')));

  const withoutDefault = makeDeps(home, {
    listModelSources: () => [makeRow({ is_default_openai: 0 })],
    defaultEnvForFamily: () => ({}),
  });
  const result = dvaEnsureCodexShim(withoutDefault);

  assert.deepEqual(result, { shimDir: null });
  assert.ok(!existsSync(path.join(home, 'bin', 'codex')), 'stale POSIX shim removed');
  assert.ok(!existsSync(path.join(home, 'bin', 'codex.cmd')), 'stale cmd shim removed');
  assert.ok(!existsSync(path.join(home, 'bin')), 'shim dir removed once empty');
});

test('returns null when no openai-family source exists at all', async (t) => {
  const home = await tempStateRoot(t);

  const result = dvaEnsureCodexShim(
    makeDeps(home, { listModelSources: () => [], defaultEnvForFamily: () => ({}) }),
  );

  assert.deepEqual(result, { shimDir: null });
  assert.ok(!existsSync(path.join(home, 'bin')), 'shim dir never created without sources');
});

test('returns null when the default source has no openai base url', async (t) => {
  const home = await tempStateRoot(t);

  const result = dvaEnsureCodexShim(
    makeDeps(home, { listModelSources: () => [makeRow({ openai_base_url: null })] }),
  );

  assert.deepEqual(result, { shimDir: null });
  assert.ok(!existsSync(path.join(home, 'bin', 'codex')));
});

test('returns null and cleans up when no codex engine is available', async (t) => {
  const home = await tempStateRoot(t);
  dvaEnsureCodexShim(makeDeps(home));

  const unavailable: ProviderRuntimeAvailability = {
    available: false,
    reason: 'missing-engine',
    platformPackage: '@openai/codex-darwin-arm64',
    detail: 'Codex engine is not installed.',
  };
  const result = dvaEnsureCodexShim(makeDeps(home, { resolveCodex: () => unavailable }));

  assert.deepEqual(result, { shimDir: null });
  assert.ok(!existsSync(path.join(home, 'bin', 'codex')), 'stale shim removed when the engine disappeared');
});

test('returns null when a bare configured command cannot be resolved to a path', async (t) => {
  const home = await tempStateRoot(t);

  const result = dvaEnsureCodexShim(
    makeDeps(home, {
      resolveCodex: () => ({ available: true, source: 'configured', executablePath: 'codex', ignoredConfiguredPath: null }),
    }),
  );

  assert.deepEqual(result, { shimDir: null });
});

test('aborts to null when the injected env key does not belong to the default row (defensive mismatch)', async (t) => {
  const home = await tempStateRoot(t);

  // defaultEnvForFamily (Task 7's injection) is the single source of truth for
  // the env_key name; if it disagrees with the default row, the shim would
  // reference an env var the PTY never sets — refuse instead.
  const result = dvaEnsureCodexShim(
    makeDeps(home, { defaultEnvForFamily: () => ({ DVA_SRC_9_KEY: 'sk-registry-secret' }) }),
  );

  assert.deepEqual(result, { shimDir: null });
  assert.ok(!existsSync(path.join(home, 'bin')));
});

test('escapes quotes, spaces and percent for both shell dialects', async (t) => {
  const home = await tempStateRoot(t);
  const winPath = 'C:\\Program Files\\codex\\codex.exe';

  dvaEnsureCodexShim(
    makeDeps(home, {
      resolveCodex: () => ({ available: true, source: 'configured', executablePath: winPath, ignoredConfiguredPath: null }),
      listModelSources: () => [makeRow({ label: 'it"s "x" 100%', openai_base_url: 'https://gw.example.com/v1%2Fbeta' })],
    }),
  );

  const posix = readFileSync(path.join(home, 'bin', 'codex'), 'utf8');
  // sh single-quoting: a literal ' becomes '\''; the JSON-escaped quotes (\")
  // pass through single quotes untouched.
  assert.ok(posix.includes(`--config 'model_providers.dva_src_3.name="it\\"s \\"x\\" 100%"'`));
  assert.ok(posix.includes(`--config 'model_providers.dva_src_3.base_url="https://gw.example.com/v1%2Fbeta"'`));
  assert.ok(posix.includes('"C:\\\\Program Files\\\\codex\\\\codex.exe"'), 'POSIX doubles backslashes inside double quotes');

  const win = readFileSync(path.join(home, 'bin', 'codex.cmd'), 'utf8');
  // cmd layer: literal quotes double (""), a JSON \" becomes \\" + "", and %
  // doubles for the batch parser (%%). Verified by content assert; real
  // Windows execution is Task 12's job.
  assert.ok(win.includes(`--config "model_providers.dva_src_3.name=""it\\\\""s \\\\""x\\\\"" 100%%"""`));
  assert.ok(win.includes(`--config "model_providers.dva_src_3.base_url=""https://gw.example.com/v1%%2Fbeta"""`));
  assert.ok(win.includes('"C:\\Program Files\\codex\\codex.exe"'));
});

test('never throws: broken inputs degrade to { shimDir: null }', async (t) => {
  const home = await tempStateRoot(t);

  assert.doesNotThrow(() =>
    dvaEnsureCodexShim(makeDeps(home, { listModelSources: () => { throw new Error('db gone'); } })),
  );
  assert.deepEqual(
    dvaEnsureCodexShim(makeDeps(home, { listModelSources: () => { throw new Error('db gone'); } })),
    { shimDir: null },
  );
  assert.deepEqual(
    dvaEnsureCodexShim(makeDeps(home, { defaultEnvForFamily: () => { throw new Error('registry gone'); } })),
    { shimDir: null },
  );
  assert.deepEqual(
    dvaEnsureCodexShim(makeDeps(home, { resolveCodex: () => { throw new Error('resolver gone'); } })),
    { shimDir: null },
  );

  // State root path blocked by a regular file → bin/ mkdir fails → null, not a crash.
  const blocked = path.join(home, 'blocked-root');
  await writeFile(blocked, 'not a directory');
  assert.deepEqual(dvaEnsureCodexShim(makeDeps(blocked)), { shimDir: null });
});

test('leaves a non-empty bin directory in place when cleaning up (installer-owned dir)', async (t) => {
  const home = await tempStateRoot(t);
  const binDir = path.join(home, 'bin');
  // Stand-in for the installer's launcher assets living in the same bin dir:
  // cleanup must remove only the files this module owns.
  await mkdir(binDir);
  await writeFile(path.join(binDir, 'launcher'), '#!/bin/sh\n');

  const result = dvaEnsureCodexShim(
    makeDeps(home, { listModelSources: () => [], defaultEnvForFamily: () => ({}) }),
  );

  assert.deepEqual(result, { shimDir: null });
  assert.ok(existsSync(path.join(binDir, 'launcher')), 'files that are not ours are never removed');
  assert.ok(!existsSync(path.join(binDir, 'codex')));
  assert.ok(!existsSync(path.join(binDir, 'codex.cmd')));
});
