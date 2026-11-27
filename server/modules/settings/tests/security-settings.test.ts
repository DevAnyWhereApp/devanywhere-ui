import assert from 'node:assert/strict';
import test from 'node:test';

import { createSettingsService } from '@/modules/settings/settings.service.js';

function makeService(stored: { value: boolean }, writes: boolean[]) {
  return createSettingsService({
    credentials: { list: () => [], create: () => ({}), remove: () => true, toggle: () => true },
    notifications: {
      getPreferences: () => undefined,
      updatePreferences: () => undefined,
      createEnabledEvent: () => ({}),
      notifyUser: () => undefined,
    },
    pushSubscriptions: { save: () => undefined, remove: () => undefined },
    getVapidPublicKey: () => null,
    appConfig: {
      getAuthRequired: () => stored.value,
      setAuthRequired: (required: boolean) => { writes.push(required); stored.value = required; },
    },
  });
}

test('updateSecuritySettings rejects a non-boolean with 400', () => {
  const stored = { value: false };
  assert.throws(
    () => makeService(stored, []).updateSecuritySettings({ authRequired: 'yes' }),
    (error: { code?: string; statusCode?: number }) => {
      assert.equal(error.code, 'INVALID_AUTH_REQUIRED');
      assert.equal(error.statusCode, 400);
      return true;
    },
  );
});

test('updateSecuritySettings writes only on change and reports the new value', () => {
  const stored = { value: false };
  const writes: boolean[] = [];
  const service = makeService(stored, writes);
  assert.deepEqual(service.updateSecuritySettings({ authRequired: true }), { success: true, authRequired: true });
  assert.deepEqual(writes, [true]);
  assert.deepEqual(service.updateSecuritySettings({ authRequired: true }), { success: true, authRequired: true });
  assert.deepEqual(writes, [true]); // 幂等重放不落库
});

test('getSecuritySettings reflects the stored value', () => {
  const stored = { value: true };
  assert.deepEqual(makeService(stored, []).getSecuritySettings(), { success: true, authRequired: true });
});
