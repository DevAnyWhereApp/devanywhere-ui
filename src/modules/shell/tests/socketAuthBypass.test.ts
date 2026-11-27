import assert from 'node:assert/strict';

import { afterEach, test } from 'vitest';

import { getShellWebSocketUrl } from '@/modules/shell/utils/socket';
import { setAuthBypass, storeAuthToken } from '@/shared/authToken';

afterEach(() => {
  localStorage.clear();
  setAuthBypass(false);
});

test('shell ws url is tokenless in login-free mode even with a stale token', () => {
  storeAuthToken('aaa.bbb.ccc');
  setAuthBypass(true);
  const url = getShellWebSocketUrl();
  assert.equal(url?.includes('/shell'), true);
  assert.equal(url?.includes('token='), false);
});

test('shell ws url stays same-origin in tunnel state so the PWA shim bridges it', () => {
  // p2p-net's shim intercepts only same-host WebSockets (measured: an iframe
  // opening wss://<pwa-host>/shell connects through the tunnel), and the
  // parent learns the port from the iframe identity — so the path must stay
  // the host's real /shell, with no __p2pnetBase prefix spliced in.
  (window as unknown as { __p2pnetBase?: string }).__p2pnetBase = '/s/3001';
  try {
    setAuthBypass(true);
    const url = getShellWebSocketUrl();
    assert.ok(url);
    const parsed = new URL(url);
    assert.equal(parsed.host, window.location.host);
    assert.equal(parsed.pathname, '/shell');
  } finally {
    delete (window as unknown as { __p2pnetBase?: string }).__p2pnetBase;
  }
});

test('shell ws url still requires a token when login is required', () => {
  setAuthBypass(false);
  assert.equal(getShellWebSocketUrl(), null); // 无 token → null（既有行为）
  storeAuthToken('aaa.bbb.ccc');
  assert.equal(getShellWebSocketUrl()?.includes('token=aaa.bbb.ccc'), true);
});
