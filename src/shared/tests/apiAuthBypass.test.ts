import assert from 'node:assert/strict';

import { afterEach, beforeEach, test, vi } from 'vitest';

/**
 * Login-free mode skips the bearer header even when a token is stored.
 * Mirrors authenticatedFetch.test.ts's fresh-module pattern: IS_PLATFORM is
 * build-time module state and the authBypass flag is runtime module state, so
 * each test loads fresh copies and drives the flag through the same authToken
 * instance api.ts imports.
 */

const loadModules = async (isPlatform: boolean) => {
  vi.stubEnv('VITE_IS_PLATFORM', isPlatform ? 'true' : 'false');
  vi.resetModules();
  const authToken = await import('@/shared/authToken');
  const api = await import('@/shared/api');
  return { authToken, api };
};

const makeToken = (payload: Record<string, unknown>) => {
  const encode = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url');
  return `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode(payload)}.signature`;
};

const liveToken = () => {
  const now = Math.floor(Date.now() / 1000);
  return makeToken({ iat: now, exp: now + 600 });
};

let lastInit: RequestInit | undefined;

const respondWith = () => {
  const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => {
    lastInit = init;
    return new Response('{}', { status: 200 });
  });
  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
};

const sentHeaders = () => (lastInit?.headers ?? {}) as Record<string, string>;

beforeEach(() => {
  localStorage.clear();
  lastInit = undefined;
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

test('Authorization is skipped in login-free mode even with a stored token', async () => {
  const { authToken, api } = await loadModules(false);
  authToken.storeAuthToken(liveToken());
  authToken.setAuthBypass(true);
  respondWith();

  await api.api.user.preferences();

  assert.equal('Authorization' in sentHeaders(), false);
});

test('Authorization is attached when login is required', async () => {
  const { authToken, api } = await loadModules(false);
  const token = liveToken();
  authToken.storeAuthToken(token);
  respondWith();

  await api.api.user.preferences();

  assert.equal(sentHeaders().Authorization, `Bearer ${token}`);
});
