import assert from 'node:assert/strict';
import test from 'node:test';

import { verifyWebSocketClient } from '@/modules/websocket/services/websocket-auth.service.js';

function makeInfo(url: string, authorization?: string) {
  return {
    req: {
      url,
      headers: authorization ? { authorization } : {},
    },
  } as Parameters<typeof verifyWebSocketClient>[0];
}

test('upgrade ignores a garbage token and accepts in login-free mode', () => {
  // The stub accepts ONLY the null-token lookup: if the service fell through
  // to the normal path it would pass 'garbage' and be rejected, so reaching
  // user=local proves the login-free branch ran.
  const info = makeInfo('/ws?token=garbage');
  const deps = {
    isPlatform: false,
    isAuthRequired: () => false,
    authenticateWebSocket: (token: string | null) =>
      token === null ? { userId: 1, username: 'local' } : null,
  };
  assert.equal(verifyWebSocketClient(info, deps as never), true);
  assert.equal((info.req as { user?: { username: string } }).user?.username, 'local');
});

test('upgrade without a token is rejected once login is required', () => {
  const info = makeInfo('/ws');
  const deps = {
    isPlatform: false,
    isAuthRequired: () => true,
    authenticateWebSocket: () => null,
  };
  assert.equal(verifyWebSocketClient(info, deps as never), false);
});
