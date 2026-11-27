import assert from 'node:assert/strict';

import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import { AuthProvider, useAuth } from '@/modules/auth/context/AuthContext';
import { i18n } from '@/modules/i18n';
import { isAuthBypass, setAuthBypass } from '@/shared/authToken';

/**
 * The boot decision for login-free mode: when /api/auth/status reports
 * authRequired=false, the workspace must open with the server-provisioned user
 * and WITHOUT the token probe (/api/auth/user) — there is no token to verify.
 * The login-required path is unchanged and covered by the remount regression
 * test alongside.
 */

const seenRequests: string[] = [];
const seenAuthHeaders: Array<string | undefined> = [];

const stubServer = (statusBody: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    seenRequests.push(url);
    seenAuthHeaders.push((init?.headers as Record<string, string>)?.Authorization);
    const body = url === '/api/auth/status' ? statusBody : {};
    return new Response(JSON.stringify(body), { status: 200, headers: { 'Content-Type': 'application/json' } });
  }));
};

function Probe() {
  const { user, needsSetup } = useAuth();
  return (
    <div>
      <span>{user ? `user:${user.username}` : 'no-user'}</span>
      <span>{needsSetup ? 'needs-setup' : 'ready'}</span>
    </div>
  );
}

beforeEach(() => {
  seenRequests.length = 0;
  seenAuthHeaders.length = 0;
  localStorage.clear();
  setAuthBypass(false);
  void i18n;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('boot enters the workspace without any token when authRequired is false', async () => {
  stubServer({ authRequired: false, needsSetup: false, isAuthenticated: true, user: { id: 9, username: 'local' } });
  render(<AuthProvider><Probe /></AuthProvider>);

  await waitFor(() => assert.equal(screen.getByText('user:local').textContent, 'user:local'));
  await waitFor(() => assert.equal(screen.getByText('ready').textContent, 'ready'));
  // 免登录分支不得再探测 /api/auth/user（无 token 可验）。
  assert.equal(seenRequests.includes('/api/auth/user'), false);
  // 取值器已置位：后续请求不带 Authorization。
  assert.equal(seenAuthHeaders.filter(Boolean).length, 0);
  assert.equal(isAuthBypass(), true);
});

test('boot keeps the login path when authRequired is true and no user exists', async () => {
  stubServer({ authRequired: true, needsSetup: true, isAuthenticated: false });
  render(<AuthProvider><Probe /></AuthProvider>);

  await waitFor(() => assert.equal(screen.getByText('needs-setup').textContent, 'needs-setup'));
  assert.equal(screen.getByText('no-user').textContent, 'no-user');
  assert.equal(isAuthBypass(), false);
});
