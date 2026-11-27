import assert from 'node:assert/strict';
import test from 'node:test';

import { createAuthService } from '@/modules/auth/auth.service.js';

type StubUser = {
  id: number;
  username: string;
  password_hash: string;
  is_system: number;
};

type UserState = { rows: StubUser[] };

/** 可变桩：模拟 users 表的四种状态流转（空 → 系统 → 认领 → 真实）。 */
function makeUsers(state: UserState) {
  return {
    hasUsers: () => state.rows.length > 0,
    hasRealUsers: () => state.rows.some((row) => row.is_system !== 1),
    getSystemUser: () => state.rows.find((row) => row.is_system === 1),
    getOrCreateLocalUser: () => {
      const real = state.rows.find((row) => row.is_system !== 1);
      if (real) return { id: real.id, username: real.username };
      const sys = state.rows.find((row) => row.is_system === 1);
      if (sys) return { id: sys.id, username: sys.username };
      const created: StubUser = { id: 1, username: 'local', is_system: 1, password_hash: 'local-x' };
      state.rows.push(created);
      return { id: created.id, username: created.username };
    },
    createUser: (username: string, passwordHash: string) => {
      const id = state.rows.length + 1;
      state.rows.push({ id, username, password_hash: passwordHash, is_system: 0 });
      return { id, username };
    },
    getUserByUsername: (username: string) =>
      state.rows.find((row) => row.username === username),
    getFirstUser: () => state.rows[0],
    updateLastLogin: () => undefined,
    claimSystemUser: (userId: number, username: string, passwordHash: string) => {
      const row = state.rows.find((candidate) => candidate.id === userId);
      if (row) {
        row.username = username;
        row.password_hash = passwordHash;
        row.is_system = 0;
      }
    },
  };
}

function makeService(state: UserState, isAuthRequired = false, compareCalls: string[] = []) {
  return createAuthService({
    users: makeUsers(state),
    transaction: { begin: () => undefined, commit: () => undefined, rollback: () => undefined },
    hashPassword: async (password: string) => `$2b$12$hashed-${password}`,
    comparePassword: async (_password: string, hash: string) => {
      compareCalls.push(hash);
      return hash === '$2b$12$hashed-secret';
    },
    generateToken: (user: { username: string }) => `token-${user.username}`,
    readAutoLoginToken: () => undefined,
    isAuthRequired: () => isAuthRequired,
  });
}

test('getStatus in login-free mode provisions the local user and reports it', () => {
  const state: UserState = { rows: [] };
  const status = makeService(state).getStatus();
  assert.deepEqual(status, {
    authRequired: false,
    needsSetup: false,
    isAuthenticated: true,
    user: { id: 1, username: 'local' },
  });
});

test('getStatus in login-required mode reports needsSetup from real users only', () => {
  const state: UserState = { rows: [{ id: 1, username: 'local', is_system: 1, password_hash: 'local-x' }] };
  const status = makeService(state, true).getStatus();
  assert.equal(status.authRequired, true);
  assert.equal(status.needsSetup, true);
});

test('register claims the provisioned system user when it is the only one', async () => {
  const state: UserState = { rows: [] };
  const service = makeService(state);
  service.getStatus(); // 触发系统用户懒创建
  const result = await service.register('alice', 'secret1');
  assert.equal(result.success, true);
  assert.equal(result.user?.username, 'alice');
  const row = state.rows[0];
  assert.equal(row.id, 1); // 认领：同一行
  assert.equal(row.is_system, 0);
  assert.equal(String(row.password_hash).startsWith('$2'), true);
});

test('register still refuses with 403 when a real user exists', async () => {
  const state: UserState = { rows: [{ id: 2, username: 'alice', password_hash: '$2b$12$x', is_system: 0 }] };
  await assert.rejects(
    () => makeService(state).register('bob', 'secret1'),
    (error: { code?: string; statusCode?: number }) => {
      assert.equal(error.code, 'AUTH_USER_ALREADY_CONFIGURED');
      assert.equal(error.statusCode, 403);
      return true;
    },
  );
});

test('login rejects the system user hash without calling comparePassword', async () => {
  const state: UserState = { rows: [{ id: 1, username: 'local', password_hash: 'local-abc', is_system: 1 }] };
  const compareCalls: string[] = [];
  await assert.rejects(
    () => makeService(state, true, compareCalls).login('local', 'whatever'),
    (error: { code?: string; statusCode?: number }) => {
      assert.equal(error.code, 'AUTH_INVALID_CREDENTIALS');
      assert.equal(error.statusCode, 401);
      return true;
    },
  );
  assert.deepEqual(compareCalls, []);
});
