import assert from 'node:assert/strict';

import { afterEach, test } from 'vitest';

import { buildDesktopNotificationsUrl } from '@/modules/settings/hooks/useDesktopNotifications';
import { setAuthBypass, storeAuthToken } from '@/shared/authToken';

afterEach(() => {
  localStorage.clear();
  setAuthBypass(false);
});

test('desktop-notifications url is tokenless in login-free mode even with a stale token', () => {
  storeAuthToken('aaa.bbb.ccc');
  setAuthBypass(true);
  const url = buildDesktopNotificationsUrl('aaa.bbb.ccc');
  assert.equal(url?.includes('/desktop-notifications'), true);
  assert.equal(url?.includes('token='), false);
});

test('desktop-notifications url still requires a token when login is required', () => {
  setAuthBypass(false);
  assert.equal(buildDesktopNotificationsUrl(null), null); // 无 token → null（既有行为）
  const url = buildDesktopNotificationsUrl('aaa.bbb.ccc');
  assert.equal(url?.includes('token=aaa.bbb.ccc'), true);
});
