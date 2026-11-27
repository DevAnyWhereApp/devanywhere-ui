import assert from 'node:assert/strict';
import test from 'node:test';

import { AppError } from '@/shared/utils.js';

import { createAuthService } from '../auth.service.js';

type AuthDependencies = Parameters<typeof createAuthService>[0];

function createDependencies(overrides: Partial<AuthDependencies> = {}): AuthDependencies {
  return {
    users: {
      hasUsers: () => false,
      createUser: (username, passwordHash) => ({ id: 1, username, password_hash: passwordHash }),
      getUserByUsername: () => undefined,
      getFirstUser: () => ({ id: 1, username: 'alice' }),
      updateLastLogin: () => undefined,
      getSystemUser: () => undefined,
      hasRealUsers: () => false,
      claimSystemUser: () => undefined,
      getOrCreateLocalUser: () => ({ id: 1, username: 'local' }),
    },
    transaction: {
      begin: () => undefined,
      commit: () => undefined,
      rollback: () => undefined,
    },
    hashPassword: async () => 'hashed-password',
    comparePassword: async () => false,
    generateToken: () => 'signed-token',
    readAutoLoginToken: () => 'expected-ticket',
    isAuthRequired: () => true,
    ...overrides,
  };
}

test('register hashes credentials and commits through injected dependencies', async () => {
  const operations: string[] = [];
  const service = createAuthService(createDependencies({
    transaction: {
      begin: () => operations.push('begin'),
      commit: () => operations.push('commit'),
      rollback: () => operations.push('rollback'),
    },
    hashPassword: async (password) => {
      operations.push(`hash:${password}`);
      return 'hash';
    },
    users: {
      hasUsers: () => false,
      createUser: (username, passwordHash) => {
        operations.push(`create:${username}:${passwordHash}`);
        return { id: 1, username, password_hash: passwordHash };
      },
      getUserByUsername: () => undefined,
      getFirstUser: () => ({ id: 1, username: 'alice' }),
      updateLastLogin: (userId) => operations.push(`login:${userId}`),
      getSystemUser: () => undefined,
      hasRealUsers: () => false,
      claimSystemUser: () => undefined,
      getOrCreateLocalUser: () => ({ id: 1, username: 'local' }),
    },
  }));

  const result = await service.register('alice', 'secret12');

  assert.equal(result.token, 'signed-token');
  assert.deepEqual(operations, ['begin', 'hash:secret12', 'create:alice:hash', 'commit', 'login:1']);
});

test('login rejects an invalid password without issuing a token', async () => {
  let tokenIssued = false;
  const service = createAuthService(createDependencies({
    users: {
      hasUsers: () => true,
      createUser: () => { throw new Error('unused'); },
      getUserByUsername: () => ({ id: 1, username: 'alice', password_hash: 'hash' }),
      getFirstUser: () => ({ id: 1, username: 'alice' }),
      updateLastLogin: () => undefined,
      getSystemUser: () => undefined,
      hasRealUsers: () => true,
      claimSystemUser: () => undefined,
      getOrCreateLocalUser: () => ({ id: 1, username: 'local' }),
    },
    comparePassword: async () => false,
    generateToken: () => {
      tokenIssued = true;
      return 'token';
    },
  }));

  await assert.rejects(
    service.login('alice', 'wrong-password'),
    (error: unknown) => error instanceof AppError && error.code === 'AUTH_INVALID_CREDENTIALS',
  );
  assert.equal(tokenIssued, false);
});

test('refreshSession issues a replacement token for the authenticated user', () => {
  let tokenUser: { id: number | bigint; username: string } | undefined;
  const service = createAuthService(createDependencies({
    generateToken: (user) => {
      tokenUser = user;
      return 'replacement-token';
    },
  }));

  const result = service.refreshSession({ id: 7, username: 'alice' });

  assert.deepEqual(result, { token: 'replacement-token' });
  assert.deepEqual(tokenUser, { id: 7, username: 'alice' });
});

test('loginWithTicket issues a token for the first user when the ticket matches', () => {
  let tokenUser: { id: number | bigint; username: string } | undefined;
  const service = createAuthService(createDependencies({
    users: {
      hasUsers: () => true,
      createUser: () => { throw new Error('unused'); },
      getUserByUsername: () => undefined,
      getFirstUser: () => ({ id: 3, username: 'bob' }),
      updateLastLogin: () => undefined,
      getSystemUser: () => undefined,
      hasRealUsers: () => true,
      claimSystemUser: () => undefined,
      getOrCreateLocalUser: () => ({ id: 1, username: 'local' }),
    },
    generateToken: (user) => {
      tokenUser = user;
      return 'auto-login-token';
    },
  }));

  const result = service.loginWithTicket('expected-ticket');

  assert.deepEqual(result, { token: 'auto-login-token' });
  assert.deepEqual(tokenUser, { id: 3, username: 'bob' });
});

test('loginWithTicket always forbids when the env token is not configured', () => {
  const service = createAuthService(createDependencies({
    readAutoLoginToken: () => undefined,
  }));

  assert.throws(
    () => service.loginWithTicket('expected-ticket'),
    (error: unknown) => error instanceof AppError
      && error.statusCode === 403
      && error.message === 'Forbidden',
  );
});

test('loginWithTicket rejects a mismatched ticket of equal length', () => {
  const service = createAuthService(createDependencies());

  assert.throws(
    () => service.loginWithTicket('expected-tickeX'),
    (error: unknown) => error instanceof AppError && error.statusCode === 403,
  );
});

test('loginWithTicket rejects a ticket of different length without comparing', () => {
  const service = createAuthService(createDependencies());

  assert.throws(
    () => service.loginWithTicket('short'),
    (error: unknown) => error instanceof AppError && error.statusCode === 403,
  );
});

test('loginWithTicket reports no_user when the database has no account yet', () => {
  const service = createAuthService(createDependencies({
    users: {
      hasUsers: () => false,
      createUser: () => { throw new Error('unused'); },
      getUserByUsername: () => undefined,
      getFirstUser: () => undefined,
      updateLastLogin: () => undefined,
      getSystemUser: () => undefined,
      hasRealUsers: () => false,
      claimSystemUser: () => undefined,
      getOrCreateLocalUser: () => ({ id: 1, username: 'local' }),
    },
  }));

  assert.throws(
    () => service.loginWithTicket('expected-ticket'),
    (error: unknown) => error instanceof AppError
      && error.statusCode === 409
      && error.message === 'no_user',
  );
});
