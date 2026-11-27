import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection } from '@/modules/database/connection.js';
import { appConfigDb } from '@/modules/database/repositories/app-config.js';
import { initializeDatabase } from '@/modules/database/init-db.js';

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(tmpdir(), 'app-config-db-'));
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

test('authRequired defaults to false when the key is absent', async () => {
  await withIsolatedDatabase(() => {
    assert.equal(appConfigDb.getAuthRequired(), false);
  });
});

test('authRequired round-trips through set', async () => {
  await withIsolatedDatabase(() => {
    appConfigDb.setAuthRequired(true);
    assert.equal(appConfigDb.getAuthRequired(), true);
    appConfigDb.setAuthRequired(false);
    assert.equal(appConfigDb.getAuthRequired(), false);
  });
});
