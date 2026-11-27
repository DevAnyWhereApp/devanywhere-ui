import assert from 'node:assert/strict';
import fsSync from 'node:fs';
import { mkdir, mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import Database from 'better-sqlite3';

import { closeConnection, initializeDatabase, sessionsDb } from '@/modules/database/index.js';
import { ZcodeSessionSynchronizer } from '@/modules/providers/list/zcode/zcode-session-synchronizer.provider.js';
import { ZcodeProviderSessions } from '@/modules/providers/list/zcode/zcode-sessions.provider.js';
import { getZcodeDatabasePath } from '@/shared/utils.js';

const patchHomeDir = (nextHomeDir: string) => {
  const original = os.homedir;
  (os as any).homedir = () => nextHomeDir;
  return () => {
    (os as any).homedir = original;
  };
};

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'zcode-provider-db-'));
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

// 【实测】2026-11-07: column names/types transcribed from readonly
// `PRAGMA table_info` against the live `~/.zcode/cli/db/db.sqlite`. Official
// zcode docs declare this schema NOT a stable API, so the fixture rebuilds
// each table from live PRAGMA output when the real database is present (drift
// between this transcription and the current zcode build then shows up here
// instead of in production); machines without zcode fall back to these
// transcribed columns. Tests never open the user's real database for data.
const TRANSSCRIBED_ZCODE_COLUMNS: Record<string, Array<{ name: string; type: string }>> = {
  session: [
    { name: 'id', type: 'TEXT' },
    { name: 'project_id', type: 'TEXT' },
    { name: 'directory', type: 'TEXT' },
    { name: 'path', type: 'TEXT' },
    { name: 'title', type: 'TEXT' },
    { name: 'parent_id', type: 'TEXT' },
    { name: 'time_created', type: 'INTEGER' },
    { name: 'time_updated', type: 'INTEGER' },
    { name: 'time_archived', type: 'INTEGER' },
    { name: 'time_deleted', type: 'INTEGER' },
  ],
  message: [
    { name: 'id', type: 'TEXT' },
    { name: 'session_id', type: 'TEXT' },
    { name: 'time_created', type: 'INTEGER' },
    { name: 'time_updated', type: 'INTEGER' },
    { name: 'data', type: 'TEXT' },
  ],
  part: [
    { name: 'id', type: 'TEXT' },
    { name: 'message_id', type: 'TEXT' },
    { name: 'session_id', type: 'TEXT' },
    { name: 'time_created', type: 'INTEGER' },
    { name: 'time_updated', type: 'INTEGER' },
    { name: 'data', type: 'TEXT' },
  ],
  session_entry: [
    { name: 'id', type: 'TEXT' },
    { name: 'session_id', type: 'TEXT' },
    { name: 'type', type: 'TEXT' },
    { name: 'time_created', type: 'INTEGER' },
    { name: 'time_updated', type: 'INTEGER' },
    { name: 'data', type: 'TEXT' },
  ],
  turn_usage: [
    { name: 'session_id', type: 'TEXT' },
    { name: 'turn_id', type: 'TEXT' },
    { name: 'input_tokens', type: 'INTEGER' },
    { name: 'output_tokens', type: 'INTEGER' },
    { name: 'reasoning_tokens', type: 'INTEGER' },
    { name: 'cache_creation_input_tokens', type: 'INTEGER' },
    { name: 'cache_read_input_tokens', type: 'INTEGER' },
  ],
};

const REAL_DB_PATH = process.env.ZCODE_SESSION_DB_PATH?.trim()
  || path.join(os.homedir(), '.zcode', 'cli', 'db', 'db.sqlite');

const readRealZcodeColumns = (): Record<string, Array<{ name: string; type: string }>> | null => {
  if (!fsSync.existsSync(REAL_DB_PATH)) {
    return null;
  }

  let db: Database.Database | null = null;
  try {
    db = new Database(REAL_DB_PATH, { readonly: true, fileMustExist: true });
    const columns: Record<string, Array<{ name: string; type: string }>> = {};
    for (const table of Object.keys(TRANSSCRIBED_ZCODE_COLUMNS)) {
      columns[table] = (db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string; type: string }>)
        .map((column) => ({ name: column.name, type: column.type || 'TEXT' }));
    }
    return columns;
  } catch {
    return null;
  } finally {
    db?.close();
  }
};

const REAL_COLUMNS = readRealZcodeColumns();

const fixtureColumns = (table: string): Array<{ name: string; type: string }> => {
  const needed = TRANSSCRIBED_ZCODE_COLUMNS[table];
  const real = REAL_COLUMNS?.[table];
  if (real && needed.every((column) => real.some((candidate) => candidate.name === column.name))) {
    return real;
  }
  return needed;
};

const createTableStatement = (table: string, primaryKey?: string): string => {
  const columns = fixtureColumns(table)
    .map((column) => `${column.name} ${column.type}`)
    .join(',\n  ');
  const key = primaryKey ? `,\n  PRIMARY KEY (${primaryKey})` : '';
  return `CREATE TABLE ${table} (\n  ${columns}${key}\n)`;
};

const createZcodeDatabase = async (
  homeDir: string,
  workspacePath: string,
  variant: 'full' | 'minimal' | 'messages-only' = 'full',
  options: { includeExtraSessions?: boolean } = {},
): Promise<string> => {
  const includeExtraSessions = options.includeExtraSessions ?? true;
  const dbDir = path.join(homeDir, '.zcode', 'cli', 'db');
  await mkdir(dbDir, { recursive: true });
  const dbPath = path.join(dbDir, 'db.sqlite');

  const db = new Database(dbPath);
  try {
    if (variant === 'full') {
      db.exec(`
        ${createTableStatement('session', 'id')};
        ${createTableStatement('message', 'id')};
        ${createTableStatement('part', 'id')};
        ${createTableStatement('session_entry', 'id')};
        ${createTableStatement('turn_usage')};
      `);

      const insertSession = db.prepare(`
        INSERT INTO session (id, project_id, directory, path, title, parent_id, time_created, time_updated, time_archived, time_deleted)
        VALUES (?, 'project-1', ?, ?, ?, ?, ?, ?, ?, ?)
      `);
      insertSession.run('zcode-session-1', workspacePath, workspacePath, 'ZCode indexed title', '', 1_700_000_000_000, 1_700_000_004_000, '', '');
      if (includeExtraSessions) {
        insertSession.run('zcode-session-2', workspacePath, workspacePath, 'Second ZCode Session', '', 1_700_000_005_000, 1_700_000_005_000, '', '');
        insertSession.run('zcode-notitle-1', workspacePath, workspacePath, '', '', 1_700_000_006_000, 1_700_000_006_000, '', '');
        insertSession.run('zcode-child-1', workspacePath, workspacePath, 'ZCode child session', 'zcode-session-1', 1_700_000_002_000, 1_700_000_005_000, '', '');
        insertSession.run('zcode-archived-1', workspacePath, workspacePath, 'ZCode archived session', '', 1_700_000_003_000, 1_700_000_006_000, 1_700_000_006_500, '');
        insertSession.run('zcode-deleted-1', workspacePath, workspacePath, 'ZCode deleted session', '', 1_700_000_003_500, 1_700_000_007_000, '', 1_700_000_007_500);
      }

      db.prepare(`
        INSERT INTO message (id, session_id, time_created, time_updated, data)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        'message-user',
        'zcode-session-1',
        1_700_000_001_000,
        1_700_000_001_000,
        JSON.stringify({ role: 'user', time: { created: 1_700_000_001_000 } }),
      );
      db.prepare(`
        INSERT INTO message (id, session_id, time_created, time_updated, data)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        'message-assistant',
        'zcode-session-1',
        1_700_000_002_000,
        1_700_000_003_000,
        JSON.stringify({
          role: 'assistant',
          time: { created: 1_700_000_002_000, completed: 1_700_000_003_000 },
          modelID: 'GLM-5.3',
          providerID: 'builtin:bigmodel-coding-plan',
          tokens: { input: 10, output: 20, reasoning: 7, cache: { read: 3, write: 2 } },
        }),
      );

      const insertPart = db.prepare(`
        INSERT INTO part (id, message_id, session_id, time_created, time_updated, data)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      // 【实测】2026-11-07: zcode text/reasoning parts store the payload as a
      // plain string (unlike opencode's JSON string literals).
      insertPart.run('part-user-text', 'message-user', 'zcode-session-1', 1_700_000_001_000, 1_700_000_001_000,
        JSON.stringify({ type: 'text', text: 'Build the ZCode integration.', time: { start: 1_700_000_001_000, end: 1_700_000_001_000 } }));
      insertPart.run('part-user-file', 'message-user', 'zcode-session-1', 1_700_000_001_100, 1_700_000_001_100,
        JSON.stringify({ type: 'file', mime: 'image/png', url: 'zcode-artifact://sess_x/tool-result-1' }));
      insertPart.run('part-step-start', 'message-assistant', 'zcode-session-1', 1_700_000_002_000, 1_700_000_002_000,
        JSON.stringify({ type: 'step-start' }));
      insertPart.run('part-reasoning', 'message-assistant', 'zcode-session-1', 1_700_000_002_100, 1_700_000_002_100,
        JSON.stringify({ type: 'reasoning', text: 'I will inspect the runtime first.', time: { start: 1_700_000_002_100, end: 1_700_000_002_900 } }));
      insertPart.run('part-assistant-text', 'message-assistant', 'zcode-session-1', 1_700_000_002_500, 1_700_000_002_500,
        JSON.stringify({ type: 'text', text: 'The runtime is wired.', time: { start: 1_700_000_002_500, end: 1_700_000_002_500 } }));
      insertPart.run('part-tool', 'message-assistant', 'zcode-session-1', 1_700_000_003_000, 1_700_000_003_000,
        JSON.stringify({ type: 'tool', callID: 'call-1', tool: 'Bash', state: { status: 'completed', input: { command: 'npm test' }, output: 'ok' } }));
      insertPart.run('part-step-finish', 'message-assistant', 'zcode-session-1', 1_700_000_003_500, 1_700_000_003_500,
        JSON.stringify({ type: 'step-finish' }));
      insertPart.run('part-corrupt', 'message-assistant', 'zcode-session-1', 1_700_000_003_600, 1_700_000_003_600,
        'not-json{');

      if (includeExtraSessions) {
        db.prepare(`
          INSERT INTO message (id, session_id, time_created, time_updated, data)
          VALUES ('message-notitle-user', 'zcode-notitle-1', 1_700_000_006_100, 1_700_000_006_100, ?)
        `).run(JSON.stringify({ role: 'user', time: { created: 1_700_000_006_100 } }));
        db.prepare(`
          INSERT INTO part (id, message_id, session_id, time_created, time_updated, data)
          VALUES ('part-notitle-text', 'message-notitle-user', 'zcode-notitle-1', 1_700_000_006_100, 1_700_000_006_100, ?)
        `).run(JSON.stringify({ type: 'text', text: 'Name me from first prompt.' }));
      }

      db.prepare(`
        INSERT INTO session_entry (id, session_id, type, time_created, time_updated, data)
        VALUES ('entry-1', 'zcode-session-1', 'runtime/model_selection', 1_700_000_000_500, 1_700_000_000_500, ?)
      `).run(JSON.stringify({ modelId: 'GLM-5.3', providerId: 'builtin:bigmodel-coding-plan' }));

      db.prepare(`
        INSERT INTO turn_usage (session_id, turn_id, input_tokens, output_tokens, reasoning_tokens, cache_creation_input_tokens, cache_read_input_tokens)
        VALUES ('zcode-session-1', 'turn-1', 100, 200, 7, 3, 2)
      `).run();
    }

    if (variant === 'minimal') {
      db.exec(`
        ${createTableStatement('session', 'id')};
        ${createTableStatement('message', 'id')};
        ${createTableStatement('part', 'id')};
      `);

      db.prepare(`
        INSERT INTO session (id, project_id, directory, path, title, parent_id, time_created, time_updated, time_archived, time_deleted)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run('zcode-minimal-1', 'project-1', workspacePath, workspacePath, 'Minimal title', '', 1_700_000_000_000, 1_700_000_000_000, '', '');
      db.prepare(`
        INSERT INTO message (id, session_id, time_created, time_updated, data)
        VALUES (?, ?, ?, ?, ?)
      `).run(
        'minimal-message-assistant',
        'zcode-minimal-1',
        1_700_000_001_000,
        1_700_000_001_000,
        JSON.stringify({
          role: 'assistant',
          time: { created: 1_700_000_001_000 },
          tokens: { input: 5, output: 6, reasoning: 0, cache: { read: 0, write: 0 } },
        }),
      );
      const insertMinimalPart = db.prepare(`
        INSERT INTO part (id, message_id, session_id, time_created, time_updated, data)
        VALUES (?, ?, ?, ?, ?, ?)
      `);
      insertMinimalPart.run(
        'minimal-part-corrupt',
        'minimal-message-assistant',
        'zcode-minimal-1',
        1_700_000_001_100,
        1_700_000_001_100,
        '{{{broken',
      );
      insertMinimalPart.run(
        'minimal-part-text',
        'minimal-message-assistant',
        'zcode-minimal-1',
        1_700_000_001_200,
        1_700_000_001_200,
        JSON.stringify({ type: 'text', text: 'Fallback still works.' }),
      );
    }

    if (variant === 'messages-only') {
      db.exec(`${createTableStatement('message', 'id')};`);
    }
  } finally {
    db.close();
  }

  return dbPath;
};

test('getZcodeDatabasePath honours ZCODE_SESSION_DB_PATH and defaults to the zcode home', () => {
  const previous = process.env.ZCODE_SESSION_DB_PATH;
  try {
    delete process.env.ZCODE_SESSION_DB_PATH;
    const restoreHomeDir = patchHomeDir('/tmp/fake-home');
    try {
      assert.equal(getZcodeDatabasePath(), path.join('/tmp/fake-home', '.zcode', 'cli', 'db', 'db.sqlite'));
    } finally {
      restoreHomeDir();
    }

    process.env.ZCODE_SESSION_DB_PATH = '/tmp/redirected/db.sqlite';
    assert.equal(getZcodeDatabasePath(), '/tmp/redirected/db.sqlite');
  } finally {
    if (previous === undefined) {
      delete process.env.ZCODE_SESSION_DB_PATH;
    } else {
      process.env.ZCODE_SESSION_DB_PATH = previous;
    }
  }
});

test('ZCode sessions provider assembles sqlite history with tolerant ordering and turn token usage', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-history-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await mkdir(workspacePath, { recursive: true });
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await createZcodeDatabase(tempRoot, workspacePath);
    const provider = new ZcodeProviderSessions();
    const history = await provider.fetchHistory('zcode-session-1');

    // user text, thinking, assistant text, tool_use, stream_end — file parts
    // and corrupt rows are skipped in v1.
    assert.equal(history.total, 5);
    assert.equal(history.messages[0]?.kind, 'text');
    assert.equal(history.messages[0]?.role, 'user');
    assert.equal(history.messages[0]?.content, 'Build the ZCode integration.');
    assert.equal(history.messages[1]?.kind, 'thinking');
    assert.equal(history.messages[1]?.content, 'I will inspect the runtime first.');
    assert.equal(history.messages[2]?.kind, 'text');
    assert.equal(history.messages[2]?.role, 'assistant');
    assert.equal(history.messages[2]?.content, 'The runtime is wired.');
    assert.equal(history.messages[3]?.kind, 'tool_use');
    assert.equal(history.messages[3]?.toolName, 'Bash');
    assert.equal(history.messages[3]?.toolId, 'call-1');
    assert.deepEqual(history.messages[3]?.toolInput, { command: 'npm test' });
    assert.deepEqual(history.messages[3]?.toolResult, { content: 'ok', isError: false });
    assert.equal(history.messages[4]?.kind, 'stream_end');
    assert.ok(history.messages.every((message) => message.provider === 'zcode'));
    assert.ok(history.messages.every((message) => message.sessionId === 'zcode-session-1'));

    assert.deepEqual(history.tokenUsage, {
      used: 312,
      inputTokens: 105,
      outputTokens: 200,
      breakdown: {
        input: 105,
        output: 200,
      },
    });

    const paged = await provider.fetchHistory('zcode-session-1', { limit: 2, offset: 0 });
    assert.equal(paged.total, 5);
    assert.equal(paged.messages.length, 2);
    assert.equal(paged.hasMore, true);
    // Tail paging serves the newest two rows first.
    assert.equal(paged.messages[0]?.kind, 'tool_use');
    assert.equal(paged.messages[1]?.kind, 'stream_end');
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('ZCode sessions provider degrades to empty results on missing tables, files, and corrupt rows', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-tolerant-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await mkdir(workspacePath, { recursive: true });
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await createZcodeDatabase(tempRoot, workspacePath, 'minimal');
    const provider = new ZcodeProviderSessions();

    // No turn_usage table: token usage falls back to assistant message JSON.
    const fallback = await provider.fetchHistory('zcode-minimal-1');
    assert.equal(fallback.total, 1);
    assert.equal(fallback.messages[0]?.kind, 'text');
    assert.equal(fallback.messages[0]?.content, 'Fallback still works.');
    assert.deepEqual(fallback.tokenUsage, {
      used: 11,
      inputTokens: 5,
      outputTokens: 6,
      breakdown: {
        input: 5,
        output: 6,
      },
    });

    // Unknown session id: empty page, never a throw.
    const unknown = await provider.fetchHistory('missing-session');
    assert.deepEqual(unknown.messages, []);
    assert.equal(unknown.total, 0);

    // Database file entirely absent: empty page, never a throw.
    const otherRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-absent-'));
    try {
      const restoreOtherHome = patchHomeDir(otherRoot);
      try {
        const absent = await provider.fetchHistory('zcode-minimal-1');
        assert.deepEqual(absent.messages, []);
        assert.equal(absent.total, 0);
        assert.equal(absent.hasMore, false);
      } finally {
        restoreOtherHome();
      }
    } finally {
      await rm(otherRoot, { recursive: true, force: true });
    }
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('ZCode sessions provider returns empty history when the part table is missing', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-notables-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await mkdir(workspacePath, { recursive: true });
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await createZcodeDatabase(tempRoot, workspacePath, 'messages-only');
    const provider = new ZcodeProviderSessions();
    const history = await provider.fetchHistory('anything');

    assert.deepEqual(history.messages, []);
    assert.equal(history.total, 0);
    assert.equal(history.hasMore, false);
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('ZCode sessions provider normalizes raw stream-json runtime events', () => {
  const provider = new ZcodeProviderSessions();

  const result = provider.normalizeMessage({
    type: 'result',
    sessionId: 'zcode-live-1',
    response: 'final answer',
  }, null);
  assert.equal(result.length, 1);
  assert.equal(result[0]?.kind, 'text');
  assert.equal(result[0]?.role, 'assistant');
  assert.equal(result[0]?.content, 'final answer');
  assert.equal(result[0]?.sessionId, 'zcode-live-1');
  assert.equal(result[0]?.provider, 'zcode');

  const structured = provider.normalizeMessage({
    type: 'result',
    response: { content: [{ type: 'text', text: 'structured answer' }] },
  }, 'zcode-live-1');
  assert.equal(structured.length, 1);
  assert.equal(structured[0]?.content, 'structured answer');

  const failed = provider.normalizeMessage({
    type: 'turn.failed',
    payload: { error: { message: 'boom' } },
  }, 'zcode-live-1');
  assert.equal(failed.length, 1);
  assert.equal(failed[0]?.kind, 'error');
  assert.equal(failed[0]?.content, 'boom');

  const unknownError = provider.normalizeMessage({
    type: 'unknown_error',
    payload: { error: { message: 'boom 2' } },
  }, 'zcode-live-1');
  assert.equal(unknownError.length, 1);
  assert.equal(unknownError[0]?.kind, 'error');

  assert.deepEqual(provider.normalizeMessage({ type: 'session.updated' }, 'zcode-live-1'), []);
  assert.deepEqual(provider.normalizeMessage(null, 'zcode-live-1'), []);
  assert.deepEqual(provider.normalizeMessage('a string', 'zcode-live-1'), []);
});

test('ZCode session synchronizer indexes sessions and skips child, archived, and deleted rows', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-sync-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await mkdir(workspacePath, { recursive: true });
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await createZcodeDatabase(tempRoot, workspacePath);
    await withIsolatedDatabase(() => {
      // A child row indexed by an older app version must be reconciled away.
      sessionsDb.createSession('zcode-child-1', 'zcode', workspacePath, 'Stale child');

      const synchronizer = new ZcodeSessionSynchronizer();
      return Promise.resolve(synchronizer.synchronize()).then((processed) => {
        assert.equal(processed, 3);

        const indexed = sessionsDb.getSessionById('zcode-session-1');
        assert.equal(indexed?.provider, 'zcode');
        assert.equal(indexed?.project_path, workspacePath);
        assert.equal(indexed?.custom_name, 'ZCode indexed title');
        assert.equal(indexed?.jsonl_path, null);

        assert.equal(sessionsDb.getSessionById('zcode-child-1'), null);
        assert.equal(sessionsDb.getSessionById('zcode-archived-1'), null);
        assert.equal(sessionsDb.getSessionById('zcode-deleted-1'), null);
        assert.ok(sessionsDb.getSessionById('zcode-session-2'));

        // A session without a stored title falls back to its first user text.
        assert.equal(
          sessionsDb.getSessionById('zcode-notitle-1')?.custom_name,
          'Name me from first prompt.',
        );

        // `since` narrows the next scan to rows touched after the cursor:
        // zcode-session-2 and zcode-notitle-1 are updated after it.
        return synchronizer.synchronize(new Date(1_700_000_004_500)).then((narrowed) => {
          assert.equal(narrowed, 2);
        });
      });
    });
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('ZCode session synchronizer adopts pending app sessions and preserves custom names', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-sync-race-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await mkdir(workspacePath, { recursive: true });
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await createZcodeDatabase(tempRoot, workspacePath, 'full', { includeExtraSessions: false });
    await withIsolatedDatabase(async () => {
      sessionsDb.createAppSession('app-session-1', 'zcode', workspacePath, 'DevAnyWhere title');

      const synchronizer = new ZcodeSessionSynchronizer();
      const sessionId = await synchronizer.synchronizeFile(path.join(tempRoot, '.zcode', 'cli', 'db', 'db.sqlite'));

      assert.equal(sessionId, 'app-session-1');
      assert.equal(sessionsDb.getSessionById('app-session-1')?.provider_session_id, 'zcode-session-1');
      assert.equal(sessionsDb.getSessionById('app-session-1')?.custom_name, 'DevAnyWhere title');

      // A watcher event for another provider's file must be ignored.
      const ignored = await synchronizer.synchronizeFile(path.join(tempRoot, 'unrelated.jsonl'));
      assert.equal(ignored, null);
    });
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('ZCode session synchronizer returns zero without a database file', { concurrency: false }, async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-session-sync-absent-'));
  const restoreHomeDir = patchHomeDir(tempRoot);

  try {
    await withIsolatedDatabase(async () => {
      const synchronizer = new ZcodeSessionSynchronizer();
      assert.equal(await synchronizer.synchronize(), 0);
      assert.equal(await synchronizer.synchronizeFile(path.join(tempRoot, '.zcode', 'cli', 'db', 'db.sqlite')), null);
    });
  } finally {
    restoreHomeDir();
    await rm(tempRoot, { recursive: true, force: true });
  }
});
