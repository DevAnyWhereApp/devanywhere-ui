import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { appConfigDb, closeConnection, initializeDatabase } from '@/modules/database/index.js';
import { authenticateToken, authenticateWebSocket } from '@/modules/auth/auth.middleware.js';

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(tmpdir(), 'auth-mw-'));
  closeConnection();
  process.env.DATABASE_PATH = path.join(tempDirectory, 'auth.db');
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

function makeRes() {
  return {
    statusCode: 0,
    headers: {} as Record<string, string>,
    body: undefined as unknown,
    setHeader(name: string, value: string) { this.headers[name] = value; },
    status(code: number) { this.statusCode = code; return this; },
    json(payload: unknown) { this.body = payload; return this; },
  };
}

test('authenticateToken mounts the local user when login is not required', async () => {
  await withIsolatedDatabase(async () => {
    const req: { headers: Record<string, string>; query: Record<string, string>; user?: unknown } =
      { headers: {}, query: {} };
    const res = makeRes();
    let nextCalled = false;
    await authenticateToken(req as never, res as never, () => { nextCalled = true; });
    assert.equal(nextCalled, true);
    assert.equal((req.user as { username: string }).username, 'local');
  });
});

test('authenticateToken returns 401 without a token once login is required', async () => {
  await withIsolatedDatabase(async () => {
    appConfigDb.setAuthRequired(true);
    const req = { headers: {}, query: {} };
    const res = makeRes();
    let nextCalled = false;
    await authenticateToken(req as never, res as never, () => { nextCalled = true; });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
    assert.equal(res.headers['X-Auth-Error'], 'invalid-token');
  });
});

test('authenticateWebSocket provisions the local user for a null token', async () => {
  await withIsolatedDatabase(() => {
    const user = authenticateWebSocket(null);
    assert.equal(user?.username, 'local');
    assert.equal(typeof user?.userId, 'number');
  });
});

test('authenticateWebSocket returns null for a null token once login is required', async () => {
  await withIsolatedDatabase(() => {
    appConfigDb.setAuthRequired(true);
    assert.equal(authenticateWebSocket(null), null);
  });
});
