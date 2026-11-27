import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { KimiForkProvider } from '@/modules/providers/list/kimi/kimi-fork.provider.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const FIXTURE_PATH = fileURLToPath(new URL('./fixtures/fake-kimi-acp.mjs', import.meta.url));
const HANGING_FIXTURE_PATH = fileURLToPath(new URL('./fixtures/hanging-kimi-fork.mjs', import.meta.url));

const SCRIPT_FIXTURE_RUNTIME: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: FIXTURE_PATH,
  ignoredConfiguredPath: null,
  childSearchPath: '/fixture/login-shell/bin',
};

const BINARY_FIXTURE_RUNTIME: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: '/usr/local/bin/kimi',
  ignoredConfiguredPath: null,
  childSearchPath: '/fixture/login-shell/bin',
};

const UNAVAILABLE_KIMI: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: null,
  detail: 'Kimi Code is not installed: no kimi CLI was found on PATH.',
};

type CommandCall = {
  file: string;
  args: string[];
  options: { cwd: string; env: Record<string, string | undefined> };
};

type CommandResult = { code: number | null; stdout: string; stderr: string };

const success = (stdout = 'Forked to session_fork-1 ("Fork: t") in 12ms'): CommandResult => ({
  code: 0,
  stdout,
  stderr: '',
});

type FixtureContext = {
  provider: KimiForkProvider;
  calls: CommandCall[];
  kimiHome: string;
  results: CommandResult[];
};

async function withForkProvider(
  run: (context: FixtureContext) => Promise<void>,
  options: { availability?: ProviderRuntimeAvailability; results?: CommandResult[] } = {},
): Promise<void> {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-fork-home-'));
  const calls: CommandCall[] = [];
  const results = options.results ?? [success()];
  const provider = new KimiForkProvider({
    resolveKimiRuntime: () => options.availability ?? BINARY_FIXTURE_RUNTIME,
    runCommand: async (file, args, forkOptions) => {
      calls.push({ file, args, options: forkOptions });
      return results[calls.length - 1] ?? { code: 0, stdout: '', stderr: '' };
    },
    env: { KIMI_CODE_HOME: kimiHome },
  });

  try {
    await run({ provider, calls, kimiHome, results });
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
}

/** Writes the index entry and copied transcript a real CLI fork leaves behind. */
async function writeForkedSessionArtifacts(kimiHome: string, forkedSessionId: string): Promise<string> {
  const sessionDir = path.join(kimiHome, 'sessions', 'wd_proj_ab12', forkedSessionId);
  const transcriptPath = path.join(sessionDir, 'agents', 'main', 'wire.jsonl');
  await mkdir(path.dirname(transcriptPath), { recursive: true });
  await writeFile(transcriptPath, '{}\n', 'utf8');
  await writeFile(
    path.join(kimiHome, 'session_index.jsonl'),
    `${JSON.stringify({
      sessionId: forkedSessionId,
      sessionDir,
      workDir: '/proj',
    })}\n`,
    'utf8',
  );
  return transcriptPath;
}

const FORK_INPUT = {
  providerSessionId: 'session_source-1',
  jsonlPath: '/somewhere/source/agents/main/wire.jsonl',
  projectPath: '/proj',
};

// --------------------------- spawn decision ---------------------------

test('fork spawns the kimi CLI with the measured argument shape, not the ACP client', async () => {
  await withForkProvider(async ({ provider, calls, kimiHome }) => {
    const transcript = await writeForkedSessionArtifacts(kimiHome, 'session_fork-1');
    const forked = await provider.forkSession(FORK_INPUT);

    assert.deepEqual(forked, { providerSessionId: 'session_fork-1', jsonlPath: transcript });
    assert.equal(calls.length, 1);
    const call = calls[0]!;
    assert.equal(call.file, '/usr/local/bin/kimi');
    assert.deepEqual(call.args, ['fork', 'session_source-1', '--cwd', '/proj', '-y']);
    assert.equal(call.options.cwd, '/proj');
    // The child must see the same kimi home the facet reads its index from,
    // or the CLI would fork a session from the user's real home.
    assert.equal(call.options.env.KIMI_CODE_HOME, kimiHome);
  });
});

test('a script-launcher kimi binary runs through the current node with the launcher prefix', async () => {
  await withForkProvider(
    async ({ provider, calls, kimiHome }) => {
      await writeForkedSessionArtifacts(kimiHome, 'session_fork-1');
      await provider.forkSession(FORK_INPUT);
      assert.equal(calls[0]?.file, process.execPath);
      assert.deepEqual(calls[0]?.args, [FIXTURE_PATH, 'fork', 'session_source-1', '--cwd', '/proj', '-y']);
    },
    { availability: SCRIPT_FIXTURE_RUNTIME },
  );
});

test('a user anchor never reaches the CLI: kimi has no prefix-cut primitive, the whole conversation forks', async () => {
  await withForkProvider(async ({ provider, calls, kimiHome }) => {
    await writeForkedSessionArtifacts(kimiHome, 'session_fork-1');
    await provider.forkSession({ ...FORK_INPUT, upToAnchorId: 'msg-anchor-42' });

    const flattened = (calls[0]?.args ?? []).join(' ');
    assert.equal(flattened.includes('msg-anchor-42'), false);
  });
});

// --------------------------- result resolution ---------------------------

test('the forked transcript path comes from session_index.jsonl, confirmed on disk', async () => {
  await withForkProvider(async ({ provider, kimiHome }) => {
    const transcript = await writeForkedSessionArtifacts(kimiHome, 'session_fork-1');
    const forked = await provider.forkSession(FORK_INPUT);
    assert.equal(forked.jsonlPath, transcript);
  });
});

test('a fork the CLI did not report fails loudly instead of inventing an id', async () => {
  await withForkProvider(
    async ({ provider }) => {
      await assert.rejects(
        provider.forkSession(FORK_INPUT),
        (error: unknown) => {
          assert.equal((error as { code?: string }).code, 'FORK_FAILED');
          return true;
        },
      );
    },
    { results: [{ code: 0, stdout: 'something went oddly well', stderr: '' }] },
  );
});

test('a non-zero CLI exit surfaces the stderr tail as FORK_FAILED', async () => {
  await withForkProvider(
    async ({ provider }) => {
      await assert.rejects(
        provider.forkSession(FORK_INPUT),
        (error: unknown) => {
          const appError = error as { code?: string; message?: string };
          assert.equal(appError.code, 'FORK_FAILED');
          assert.match(appError.message ?? '', /session not found/);
          return true;
        },
      );
    },
    { results: [{ code: 1, stdout: '', stderr: 'kimi: session not found' }] },
  );
});

test('a fork without an indexed session directory fails rather than guessing a transcript path', async () => {
  await withForkProvider(async ({ provider }) => {
    // No session_index.jsonl / no session directory written.
    await assert.rejects(
      provider.forkSession(FORK_INPUT),
      (error: unknown) => {
        assert.equal((error as { code?: string }).code, 'FORK_FAILED');
        return true;
      },
    );
  });
});

// --------------------------- availability ---------------------------

test('a missing kimi binary fails before spawning anything', async () => {
  await withForkProvider(
    async ({ provider, calls }) => {
      await assert.rejects(
        provider.forkSession(FORK_INPUT),
        (error: unknown) => {
          const appError = error as { code?: string; message?: string };
          assert.equal(appError.code, 'FORK_FAILED');
          assert.match(appError.message ?? '', /not installed/);
          return true;
        },
      );
      assert.equal(calls.length, 0);
    },
    { availability: UNAVAILABLE_KIMI },
  );
});

// --------------------------- real spawn path ---------------------------

test('the real spawn path kills a hung fork CLI at the timeout instead of wedging the caller', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-fork-home-'));
  // The default spawn resolves the child's cwd, so this one needs a real one.
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'kimi-fork-ws-'));
  try {
    const provider = new KimiForkProvider({
      resolveKimiRuntime: () => ({
        available: true,
        source: 'login-shell',
        executablePath: HANGING_FIXTURE_PATH,
        ignoredConfiguredPath: null,
        childSearchPath: null,
      }),
      forkCommandTimeoutMs: 300,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    await assert.rejects(
      provider.forkSession({ ...FORK_INPUT, projectPath: workspace }),
      (error: unknown) => {
        const appError = error as { code?: string; message?: string };
        assert.equal(appError.code, 'FORK_FAILED');
        assert.match(appError.message ?? '', /timed out after 300ms/);
        return true;
      },
    );
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
    await rm(workspace, { recursive: true, force: true });
  }
});
