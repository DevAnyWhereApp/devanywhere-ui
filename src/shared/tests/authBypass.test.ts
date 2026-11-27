import assert from 'node:assert/strict';

import { afterEach, test } from 'vitest';

import { isAuthBypass, setAuthBypass } from '@/shared/authToken';

afterEach(() => {
  setAuthBypass(false);
});

test('authBypass defaults to false and round-trips', () => {
  assert.equal(isAuthBypass(), false);
  setAuthBypass(true);
  assert.equal(isAuthBypass(), true);
  setAuthBypass(false);
  assert.equal(isAuthBypass(), false);
});
