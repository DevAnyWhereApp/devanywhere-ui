import assert from 'node:assert/strict';
import test from 'node:test';

import { OpenCodeProviderAuth } from '@/modules/providers/list/opencode/opencode-auth.provider.js';

/**
 * OpenCode's availability probe already inspected the spawn result, but a missing
 * CLI surfaced as "not configured" - the credential message - which points the
 * user at a login that cannot fix the problem.
 */
test('OpenCode auth names a missing CLI as not installed', async () => {
  const auth = new OpenCodeProviderAuth({ isCommandRunnable: () => false });

  const status = await auth.getStatus();

  assert.equal(status.installed, false);
  assert.equal(status.authenticated, false);
  assert.equal(status.error, 'OpenCode CLI is not installed');
});

test('OpenCode auth still reports the credential state when the CLI is present', async () => {
  const auth = new OpenCodeProviderAuth({ isCommandRunnable: () => true });

  const status = await auth.getStatus();

  assert.equal(status.installed, true);
});
