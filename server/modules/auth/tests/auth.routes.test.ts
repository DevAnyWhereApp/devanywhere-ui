import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express, { type NextFunction, type Request, type RequestHandler, type Response } from 'express';

import { AppError } from '@/shared/utils.js';

import { createAuthRouter } from '../auth.routes.js';
import { createAuthService } from '../auth.service.js';

type AuthDependencies = Parameters<typeof createAuthService>[0];

const unusedAuthenticateToken: RequestHandler = (_req, _res, next) => next();

function createAutoLoginService(overrides: Partial<AuthDependencies> = {}) {
  return createAuthService({
    users: {
      hasUsers: () => true,
      createUser: () => { throw new Error('unused'); },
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
    hashPassword: async () => 'unused',
    comparePassword: async () => false,
    generateToken: () => 'signed-auto-token',
    readAutoLoginToken: () => 'expected-ticket',
    isAuthRequired: () => true,
    ...overrides,
  });
}

async function withAuthServer(
  service: ReturnType<typeof createAuthService>,
  run: (baseUrl: string) => Promise<void>,
): Promise<void> {
  const app = express();
  app.use('/api/auth', createAuthRouter(service, unusedAuthenticateToken));
  // Mirrors the global error middleware in server/index.ts.
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }
    res.status(500).json({
      success: false,
      error: { code: 'INTERNAL_ERROR', message: 'Internal server error' },
    });
  });

  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address() as AddressInfo;
    await run(`http://127.0.0.1:${address.port}`);
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
    });
  }
}

test('auto login route returns HTML that stores the JWT and redirects home', async () => {
  await withAuthServer(createAutoLoginService(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/auto?ticket=expected-ticket`, {
      redirect: 'manual',
    });

    assert.equal(response.status, 200);
    assert.match(response.headers.get('content-type') ?? '', /text\/html/);
    const body = await response.text();
    assert.ok(
      body.includes('localStorage.setItem("auth-token","signed-auto-token")'),
      `HTML should store the signed token, got: ${body}`,
    );
    assert.ok(
      body.includes('location.replace("/")'),
      `HTML should redirect to the home page, got: ${body}`,
    );
    assert.ok(body.includes('<title>DevAnyWhere 免登</title>'));
  });
});

test('auto login route forbids a wrong ticket', async () => {
  await withAuthServer(createAutoLoginService(), async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/auto?ticket=wrong-ticket--`);

    assert.equal(response.status, 403);
  });
});

test('auto login route forbids when the env token is not configured', async () => {
  const service = createAutoLoginService({ readAutoLoginToken: () => undefined });

  await withAuthServer(service, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/auto?ticket=expected-ticket`);

    assert.equal(response.status, 403);
  });
});

test('auto login route reports conflict while no user exists', async () => {
  const service = createAutoLoginService({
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
  });

  await withAuthServer(service, async (baseUrl) => {
    const response = await fetch(`${baseUrl}/api/auth/auto?ticket=expected-ticket`);

    assert.equal(response.status, 409);
  });
});
