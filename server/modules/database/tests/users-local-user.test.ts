import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection } from '@/modules/database/connection.js';
import { initializeDatabase } from '@/modules/database/init-db.js';
import { userDb } from '@/modules/database/repositories/users.js';

async function withIsolatedDatabase(runTest: () => void | Promise<void>): Promise<void> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(tmpdir(), 'users-db-'));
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

test('getOrCreateLocalUser provisions exactly one system user and reuses it', async () => {
  await withIsolatedDatabase(() => {
    const first = userDb.getOrCreateLocalUser();
    const second = userDb.getOrCreateLocalUser();
    assert.equal(first.username, 'local');
    assert.equal(Number(first.id), Number(second.id));
    const row = userDb.getSystemUser();
    assert.equal(row?.is_system, 1);
    // 故意非 bcrypt 前缀：登录侧的哈希格式守卫据此拒绝它（Task 2）。
    assert.ok(!row?.password_hash.startsWith('$2'));
  });
});

test('getOrCreateLocalUser prefers a real user over the system user', async () => {
  await withIsolatedDatabase(() => {
    const local = userDb.getOrCreateLocalUser();
    userDb.createUser('alice', '$2b$12$realhash');
    const picked = userDb.getOrCreateLocalUser();
    assert.equal(picked.username, 'alice');
    assert.notEqual(Number(picked.id), Number(local.id));
  });
});

test('claimSystemUser promotes the system user in place, keeping its id', async () => {
  await withIsolatedDatabase(() => {
    const local = userDb.getOrCreateLocalUser();
    userDb.claimSystemUser(Number(local.id), 'alice', '$2b$12$claimed');
    assert.equal(userDb.getSystemUser(), undefined);
    assert.equal(userDb.hasRealUsers(), true);
    const claimed = userDb.getUserByUsername('alice');
    assert.equal(Number(claimed?.id), Number(local.id));
  });
});

test('hasRealUsers ignores a provisioned system user', async () => {
  await withIsolatedDatabase(() => {
    assert.equal(userDb.hasRealUsers(), false);
    userDb.getOrCreateLocalUser();
    assert.equal(userDb.hasRealUsers(), false);
  });
});
