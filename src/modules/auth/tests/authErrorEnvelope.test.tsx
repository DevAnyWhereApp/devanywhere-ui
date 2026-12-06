import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

import { AuthProvider, useAuth } from '@/modules/auth/context/AuthContext';
import { i18n } from '@/modules/i18n';
import { setAuthBypass } from '@/shared/authToken';

/**
 * CP5 agenda item 11: the backend global error middleware serializes AppError
 * as `{ success: false, error: { code, message, details } }` (server/index.ts),
 * so `payload.error` arrives at resolveApiErrorMessage as an object, not the
 * previously declared string. The login/register error paths must keep
 * yielding a renderable string — an object leaking into setError(...) crashes
 * React rendering in the old-shell LoginForm / SetupForm error alerts.
 */

const stubServer = (endpointBodies: Record<string, { status: number; body: unknown }>) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    const spec = endpointBodies[url] ?? { status: 200, body: {} };
    return new Response(JSON.stringify(spec.body), { status: spec.status, headers: { 'Content-Type': 'application/json' } });
  }));
};

// Renders the context error straight into the DOM: if an envelope object ever
// leaks through, this line throws "Objects are not valid as a React child".
function AuthErrorProbe() {
  const { error } = useAuth();
  return <span data-testid="auth-error">{error ?? ''}</span>;
}

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <AuthProvider>
      <AuthErrorProbe />
      {children}
    </AuthProvider>
  );
}

const mountAuth = async () => {
  const view = renderHook(() => useAuth(), { wrapper: Wrapper });
  await waitFor(() => {
    if (view.result.current.isLoading) {
      throw new Error('auth boot still loading');
    }
  });
  return view;
};

const loginFailure = async (body: unknown) => {
  stubServer({
    '/api/auth/status': { status: 200, body: { authRequired: true, needsSetup: false } },
    '/api/auth/login': { status: 401, body },
  });
  const view = await mountAuth();

  const result = await act(async () => view.result.current.login('alice', 'wrong-password'));
  if (result.success) {
    throw new Error('login unexpectedly succeeded — the stubbed failure body was not honored');
  }
  return result;
};

beforeEach(() => {
  localStorage.clear();
  setAuthBypass(false);
  void i18n;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('api error payload with a plain string error is adopted as-is', async () => {
  const result = await loginFailure({ success: false, error: '用户名或密码无效' });
  expect(result).toStrictEqual({ success: false, error: '用户名或密码无效' });
});

test('api error payload with an AppError envelope object yields its message', async () => {
  const result = await loginFailure({
    success: false,
    error: { code: 'AUTH_INVALID_CREDENTIALS', message: 'Invalid username or password' },
  });
  expect(result.error).toBe('Invalid username or password');
});

test('envelope object without a message falls back to the payload message', async () => {
  const result = await loginFailure({
    success: false,
    error: { code: 'AUTH_RATE_LIMITED', details: { retryAfterSeconds: 30 } },
    message: 'Too many attempts',
  });
  expect(result.error).toBe('Too many attempts');
});

test('envelope object without any usable message falls back to the i18n default', async () => {
  const result = await loginFailure({
    success: false,
    error: { code: 'AUTH_INVALID_CREDENTIALS', details: null },
  });
  expect(result.error).toBe(i18n.t('auth:errors.loginFailed'));
});

test('failing login settles a renderable string into context state and the action result', async () => {
  const result = await loginFailure({
    success: false,
    error: { code: 'AUTH_INVALID_CREDENTIALS', message: 'Invalid username or password' },
  });
  expect(typeof result.error).toBe('string');
  expect(document.querySelector('[data-testid="auth-error"]')?.textContent).toBe('Invalid username or password');
});
