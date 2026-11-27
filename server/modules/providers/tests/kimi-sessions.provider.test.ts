import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection, initializeDatabase, sessionsDb } from '@/modules/database/index.js';
import {
  KimiSessionSynchronizer,
} from '@/modules/providers/list/kimi/kimi-session-synchronizer.provider.js';
import {
  KimiSessionsProvider,
  parseKimiSessionIndex,
} from '@/modules/providers/list/kimi/kimi-sessions.provider.js';

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'kimi-sessions-db-'));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await initializeDatabase();

  try {
    await runTest();
  } finally {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

/**
 * Builds a throwaway `$KIMI_CODE_HOME` with the measured on-disk shape:
 * one `session_index.jsonl` at the home root and one
 * `sessions/wd_<workspace>_<hash>/session_<uuid>/` directory per line,
 * each carrying `state.json` and, when requested, the
 * `agents/main/wire.jsonl` transcript.
 */
async function createKimiHome(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'kimi-sessions-home-'));
}

type FixtureSession = {
  sessionId: string;
  workspaceDirName: string;
  workDir: string;
  title?: string;
  createdAtMs?: number;
  updatedAtMs?: number;
  withTranscript?: boolean;
};

async function writeFixtureSession(kimiHome: string, fixture: FixtureSession): Promise<string> {
  const sessionDir = path.join(kimiHome, 'sessions', fixture.workspaceDirName, fixture.sessionId);
  await mkdir(path.join(sessionDir, 'agents', 'main'), { recursive: true });

  const state = {
    id: fixture.sessionId,
    version: 1,
    cwd: fixture.workDir,
    archived: false,
    agents: {},
    custom: {},
    title: fixture.title ?? '',
    titleKind: 'auto',
    createdAt: fixture.createdAtMs ?? 1_793_208_703_786,
    updatedAt: fixture.updatedAtMs ?? 1_793_208_972_384,
    lastPrompt: fixture.title ?? '',
    lastTurnReason: '',
    isCustomTitle: false,
  };
  await writeFile(path.join(sessionDir, 'state.json'), JSON.stringify(state), 'utf8');

  if (fixture.withTranscript) {
    await writeFile(
      path.join(sessionDir, 'agents', 'main', 'wire.jsonl'),
      [
        JSON.stringify({ type: 'metadata', protocol_version: '1.5', created_at: 1_793_208_704_150 }),
        JSON.stringify({
          message: {
            message: {
              role: 'user',
              content: [{ type: 'text', text: 'Hello kimi, tell me a plan' }],
            },
          },
          type: 'agent.message.appended',
          time: 1_793_208_710_000,
          kind: 'event',
        }),
        JSON.stringify({
          message: {
            message: {
              role: 'assistant',
              content: [
                { type: 'think', think: 'Thinking about the answer.' },
                { type: 'text', text: 'Here is the plan.' },
              ],
            },
          },
          type: 'agent.message.appended',
          time: 1_793_208_720_000,
          kind: 'event',
        }),
        JSON.stringify({
          message: {
            message: {
              role: 'tool',
              content: [{ type: 'text', text: 'tool output' }],
              toolCallId: 'tool_1',
            },
            meta: { source: 'tool' },
          },
          type: 'agent.message.appended',
          time: 1_793_208_725_000,
          kind: 'event',
        }),
        '',
      ].join('\n'),
      'utf8',
    );
  }

  return sessionDir;
}

async function writeIndex(kimiHome: string, lines: string[]): Promise<void> {
  await writeFile(path.join(kimiHome, 'session_index.jsonl'), lines.join('\n'), 'utf8');
}

const indexLineFor = (kimiHome: string, fixture: FixtureSession): string =>
  JSON.stringify({
    sessionId: fixture.sessionId,
    sessionDir: path.join(kimiHome, 'sessions', fixture.workspaceDirName, fixture.sessionId),
    workDir: fixture.workDir,
  });

const WORK_DIR_A = '/tmp/kimi-fixture-project-a';
const WORK_DIR_B = '/tmp/kimi-fixture-project-b';

test('parseKimiSessionIndex reads the measured index line shape', () => {
  const parsed = parseKimiSessionIndex(
    '{"sessionId":"session_58736dd2-c011-4941-bfcb-47077e14ed29","sessionDir":"/home/u/.kimi-code/sessions/wd_nginx-only-dns_afe53796a54e/session_58736dd2-c011-4941-bfcb-47077e14ed29","workDir":"/home/u/Documents/nginx-only-dns"}',
  );

  assert.deepEqual(parsed, {
    sessionId: 'session_58736dd2-c011-4941-bfcb-47077e14ed29',
    sessionDir: '/home/u/.kimi-code/sessions/wd_nginx-only-dns_afe53796a54e/session_58736dd2-c011-4941-bfcb-47077e14ed29',
    workDir: '/home/u/Documents/nginx-only-dns',
  });
});

test('parseKimiSessionIndex returns null for corrupt or incomplete lines', () => {
  const cases: string[] = [
    '',
    'not json at all',
    '{"sessionId":"session_x","sessionDir":"/tmp/s",',
    '[]',
    '"a string"',
    'null',
    // Missing fields.
    '{"sessionId":"session_x"}',
    '{"sessionId":"session_x","sessionDir":"/tmp/s"}',
    // Wrong field types.
    '{"sessionId":42,"sessionDir":"/tmp/s","workDir":"/tmp/w"}',
    '{"sessionId":"session_x","sessionDir":7,"workDir":"/tmp/w"}',
    '{"sessionId":"session_x","sessionDir":"/tmp/s","workDir":null}',
    // A sessionId that is not a kimi session id.
    '{"sessionId":"thread-1","sessionDir":"/tmp/s","workDir":"/tmp/w"}',
    // Empty strings.
    '{"sessionId":"","sessionDir":"/tmp/s","workDir":"/tmp/w"}',
    '{"sessionId":"session_x","sessionDir":" ","workDir":"/tmp/w"}',
  ];

  for (const line of cases) {
    assert.equal(parseKimiSessionIndex(line), null, `expected null for: ${line}`);
  }
});

test('synchronize indexes wd_ sessions with workDir as the project path', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const first: FixtureSession = {
        sessionId: 'session_11111111-1111-4111-8111-111111111111',
        workspaceDirName: 'wd_project-a_1111111111',
        workDir: WORK_DIR_A,
        title: 'First fixture conversation',
        withTranscript: true,
      };
      const second: FixtureSession = {
        sessionId: 'session_22222222-2222-4222-8222-222222222222',
        workspaceDirName: 'wd_project-b_2222222222',
        workDir: WORK_DIR_B,
        title: 'Second fixture conversation',
        withTranscript: true,
      };
      await writeFixtureSession(kimiHome, first);
      await writeFixtureSession(kimiHome, second);
      await writeIndex(kimiHome, [indexLineFor(kimiHome, first), indexLineFor(kimiHome, second)]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const processed = await synchronizer.synchronize();

      assert.equal(processed, 2);

      const firstRow = sessionsDb.getSessionByProviderSessionId(first.sessionId);
      assert.ok(firstRow, 'first session should be indexed');
      assert.equal(firstRow.provider, 'kimi');
      assert.equal(firstRow.provider_session_id, first.sessionId);
      assert.equal(firstRow.project_path, WORK_DIR_A);
      assert.equal(firstRow.custom_name, 'First fixture conversation');
      assert.equal(
        firstRow.jsonl_path,
        path.join(kimiHome, 'sessions', first.workspaceDirName, first.sessionId, 'agents', 'main', 'wire.jsonl'),
      );
      assert.equal(firstRow.created_at, '2026-10-28T17:31:43.786Z');
      assert.equal(firstRow.updated_at, '2026-10-28T17:36:12.384Z');

      const secondRow = sessionsDb.getSessionByProviderSessionId(second.sessionId);
      assert.ok(secondRow, 'second session should be indexed');
      assert.equal(secondRow.project_path, WORK_DIR_B);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronize skips corrupt index lines and keeps indexing the valid ones', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const valid: FixtureSession = {
        sessionId: 'session_33333333-3333-4333-8333-333333333333',
        workspaceDirName: 'wd_project-a_3333333333',
        workDir: WORK_DIR_A,
        title: 'Survivor session',
      };
      await writeFixtureSession(kimiHome, valid);
      await writeIndex(kimiHome, [
        indexLineFor(kimiHome, valid),
        'this line is not json',
        '{"sessionId":"session_broken","sessionDir":"/nowhere"',
        '{"sessionId":"session_incomplete","sessionDir":"/nowhere"}',
        '{"sessionId":"not_a_session","sessionDir":"/nowhere/x","workDir":"/tmp/w"}',
      ]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const processed = await synchronizer.synchronize();

      assert.equal(processed, 1);
      assert.ok(sessionsDb.getSessionByProviderSessionId(valid.sessionId));
      assert.equal(sessionsDb.getSessionByProviderSessionId('session_incomplete'), null);
      assert.equal(sessionsDb.getAllSessions().length, 1);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronize ignores sessions that are not wd_ workspace sessions', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const managed: FixtureSession = {
        sessionId: 'session_44444444-4444-4444-8444-444444444444',
        workspaceDirName: 'wm_66666666-6666-4666-8666-666666666666',
        workDir: WORK_DIR_A,
        title: 'Managed session',
      };
      await writeFixtureSession(kimiHome, managed);
      await writeIndex(kimiHome, [indexLineFor(kimiHome, managed)]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const processed = await synchronizer.synchronize();

      assert.equal(processed, 0);
      assert.equal(sessionsDb.getAllSessions().length, 0);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronize honors the scan boundary by skipping unchanged sessions', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const stale: FixtureSession = {
        sessionId: 'session_55555555-5555-4555-8555-555555555555',
        workspaceDirName: 'wd_project-a_5555555555',
        workDir: WORK_DIR_A,
        title: 'Stale session',
        createdAtMs: 1_793_208_703_786,
        updatedAtMs: 1_793_208_972_384,
      };
      await writeFixtureSession(kimiHome, stale);
      await writeIndex(kimiHome, [indexLineFor(kimiHome, stale)]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });

      assert.equal(await synchronizer.synchronize(new Date('2026-10-28T18:00:00.000Z')), 0);
      assert.equal(await synchronizer.synchronize(new Date('2026-10-28T17:30:00.000Z')), 1);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronizeFile indexes one session from a transcript path without a full scan', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const fixture: FixtureSession = {
        sessionId: 'session_66666666-6666-4666-8666-166666666666',
        workspaceDirName: 'wd_project-a_6666666666',
        workDir: WORK_DIR_A,
        title: 'Watcher-discovered session',
        withTranscript: true,
      };
      const sessionDir = await writeFixtureSession(kimiHome, fixture);
      await writeIndex(kimiHome, [indexLineFor(kimiHome, fixture)]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const indexedId = await synchronizer.synchronizeFile(
        path.join(sessionDir, 'agents', 'main', 'wire.jsonl'),
      );

      assert.equal(indexedId, fixture.sessionId);
      const row = sessionsDb.getSessionByProviderSessionId(fixture.sessionId);
      assert.ok(row);
      assert.equal(row.provider, 'kimi');
      assert.equal(row.project_path, WORK_DIR_A);
      assert.equal(row.custom_name, 'Watcher-discovered session');
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronizeFile returns null for paths outside a wd_ session directory', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });

      assert.equal(
        await synchronizer.synchronizeFile(path.join(kimiHome, 'session_index.jsonl')),
        null,
      );
      assert.equal(
        await synchronizer.synchronizeFile(path.join(kimiHome, 'logs', 'app.log')),
        null,
      );
      assert.equal(
        await synchronizer.synchronizeFile(
          path.join(kimiHome, 'sessions', 'wm_99999999-9999-4999-8999-999999999999', 'state.json'),
        ),
        null,
      );
      assert.equal(sessionsDb.getAllSessions().length, 0);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('synchronize falls back to directory timestamps and no transcript path when state.json is absent', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const sessionId = 'session_77777777-7777-4777-8777-777777777777';
      const sessionDir = path.join(kimiHome, 'sessions', 'wd_project-a_7777777777', sessionId);
      await mkdir(sessionDir, { recursive: true });
      await writeIndex(kimiHome, [
        JSON.stringify({ sessionId, sessionDir, workDir: WORK_DIR_A }),
      ]);

      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const processed = await synchronizer.synchronize();

      assert.equal(processed, 1);
      const row = sessionsDb.getSessionByProviderSessionId(sessionId);
      assert.ok(row);
      assert.equal(row.project_path, WORK_DIR_A);
      assert.equal(row.jsonl_path, null);
      assert.equal(row.custom_name, 'Untitled Kimi Session');
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('fetchHistory reads user and assistant turns from the wire transcript and pairs pagination', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const fixture: FixtureSession = {
        sessionId: 'session_88888888-8888-4888-8888-888888888888',
        workspaceDirName: 'wd_project-a_8888888888',
        workDir: WORK_DIR_A,
        title: 'History fixture',
        withTranscript: true,
      };
      const sessionDir = await writeFixtureSession(kimiHome, fixture);
      const synchronizer = new KimiSessionSynchronizer({ env: { KIMI_CODE_HOME: kimiHome } });
      const appId = await synchronizer.synchronizeFile(
        path.join(sessionDir, 'agents', 'main', 'wire.jsonl'),
      );
      assert.ok(appId);

      const provider = new KimiSessionsProvider();
      const result = await provider.fetchHistory(appId);

      // The tool row is not part of the rendered v1 transcript.
      assert.equal(result.total, 3);
      assert.equal(result.messages[0]?.kind, 'text');
      assert.equal(result.messages[0]?.role, 'user');
      assert.equal(result.messages[0]?.content, 'Hello kimi, tell me a plan');
      assert.equal(result.messages[1]?.kind, 'thinking');
      assert.equal(result.messages[1]?.content, 'Thinking about the answer.');
      assert.equal(result.messages[2]?.kind, 'text');
      assert.equal(result.messages[2]?.role, 'assistant');
      assert.equal(result.messages[2]?.content, 'Here is the plan.');
      assert.equal(result.hasMore, false);

      const page = await provider.fetchHistory(appId, { limit: 1 });
      assert.equal(page.total, 3);
      assert.equal(page.messages.length, 1);
      assert.equal(page.messages[0]?.content, 'Here is the plan.');
      assert.equal(page.hasMore, true);
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('fetchHistory returns an empty page for unknown sessions without throwing', async () => {
  await withIsolatedDatabase(async () => {
    const kimiHome = await createKimiHome();
    try {
      const provider = new KimiSessionsProvider();
      const result = await provider.fetchHistory('session_does-not-exist');

      assert.deepEqual(result, { messages: [], total: 0, hasMore: false, offset: 0, limit: null });
    } finally {
      await rm(kimiHome, { recursive: true, force: true });
    }
  });
});

test('normalizeMessage maps one live wire message event onto the shared transcript shape', () => {
  const provider = new KimiSessionsProvider();

  const user = provider.normalizeMessage(
    {
      message: { message: { role: 'user', content: [{ type: 'text', text: 'live user turn' }] } },
      type: 'agent.message.appended',
      time: 1_793_208_710_000,
      kind: 'event',
    },
    'app-session-1',
  );
  assert.equal(user.length, 1);
  assert.equal(user[0]?.kind, 'text');
  assert.equal(user[0]?.role, 'user');
  assert.equal(user[0]?.content, 'live user turn');
  assert.equal(user[0]?.sessionId, 'app-session-1');
  assert.equal(user[0]?.provider, 'kimi');
  assert.equal(user[0]?.timestamp, '2026-10-28T17:31:50.000Z');

  const assistant = provider.normalizeMessage(
    {
      message: {
        message: {
          role: 'assistant',
          content: [{ type: 'think', think: 'reasoning first' }, { type: 'text', text: 'answer' }],
        },
      },
      type: 'agent.message.appended',
      time: 1_793_208_720_000,
      kind: 'event',
    },
    null,
  );
  assert.equal(assistant.length, 2);
  assert.equal(assistant[0]?.kind, 'thinking');
  assert.equal(assistant[0]?.content, 'reasoning first');
  assert.equal(assistant[1]?.kind, 'text');
  assert.equal(assistant[1]?.role, 'assistant');
  assert.equal(assistant[1]?.content, 'answer');

  // Tool rows and non-message events produce nothing.
  assert.equal(
    provider.normalizeMessage(
      { message: { message: { role: 'tool', content: [{ type: 'text', text: 'x' }] } }, type: 'agent.message.appended' },
      null,
    ).length,
    0,
  );
  assert.equal(provider.normalizeMessage({ type: 'metadata' }, null).length, 0);
  assert.equal(provider.normalizeMessage('not an event', null).length, 0);
});
