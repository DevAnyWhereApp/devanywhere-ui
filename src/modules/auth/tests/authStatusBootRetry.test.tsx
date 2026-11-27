import assert from 'node:assert/strict';

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import { AuthProvider, useAuth } from '@/modules/auth/context/AuthContext';
import { i18n } from '@/modules/i18n';
import { isAuthBypass, setAuthBypass } from '@/shared/authToken';

/**
 * Boot resilience for the auth status probe: the workspace lives on a local
 * component server that the desktop host supervises, and that server can be
 * mid-restart (watchdog cycle) at the exact moment the webview boots. The probe
 * runs once on mount, so a network-level failure of GET /api/auth/status used
 * to freeze the login screen under a permanent "Failed to check authentication
 * status" banner that only a full host restart could clear. These tests pin the
 * replacement behavior: transient network failures are retried with backoff,
 * the retry count stays bounded, and exhaustion surfaces the existing error
 * instead of hanging.
 */

const statusBody = {
  authRequired: false,
  needsSetup: false,
  isAuthenticated: true,
  user: { id: 1, username: 'local' },
};

function Probe() {
  const { user, error } = useAuth();
  return (
    <div>
      <span>{user ? `user:${user.username}` : 'no-user'}</span>
      <span>{error ? `error:${error}` : 'no-error'}</span>
    </div>
  );
}

const json = (body: Record<string, unknown>) => new Response(JSON.stringify(body), {
  status: 200,
  headers: { 'Content-Type': 'application/json' },
});

beforeEach(() => {
  localStorage.clear();
  setAuthBypass(false);
  void i18n;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('boot retries the status probe across transient network failures', async () => {
  const statusAttempts: number[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/auth/status') {
      statusAttempts.push(1);
      if (statusAttempts.length < 3) {
        throw new TypeError('Failed to fetch');
      }
      return json(statusBody);
    }
    return json({});
  }));

  render(<AuthProvider><Probe /></AuthProvider>);

  await waitFor(
    () => assert.equal(screen.getByText('user:local').textContent, 'user:local'),
    { timeout: 10_000 },
  );
  assert.equal(statusAttempts.length, 3);
  assert.equal(isAuthBypass(), true);
  assert.equal(screen.getByText('no-error').textContent, 'no-error');
});

test('gives up after bounded retries and surfaces the failure instead of hanging', async () => {
  const statusAttempts: number[] = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string) => {
    if (url === '/api/auth/status') {
      statusAttempts.push(1);
      throw new TypeError('Failed to fetch');
    }
    return json({});
  }));

  render(<AuthProvider><Probe /></AuthProvider>);

  // The error banner only renders after the retry schedule is exhausted, so it
  // is the deterministic "gave up" signal - count attempts only after it.
  await waitFor(
    () => assert.match(screen.getByText(/^error:/).textContent ?? '', /Failed to check authentication status/),
    { timeout: 10_000 },
  );
  assert.equal(screen.getByText('no-user').textContent, 'no-user');
  // One initial attempt plus the bounded backoff retries - no infinite loop.
  assert.equal(statusAttempts.length, 3);
  assert.equal(isAuthBypass(), false);
});
