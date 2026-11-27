import assert from 'node:assert/strict';
import test from 'node:test';

import { CodexProviderAuth } from '@/modules/providers/list/codex/codex-auth.provider.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const MISSING_ENGINE: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: '@openai/codex-darwin-arm64',
  detail: 'Codex engine is not installed: the optional dependency @openai/codex-darwin-arm64 is missing.',
};

const INSTALLED_ENGINE: ProviderRuntimeAvailability = {
  available: true,
  source: 'packaged',
  executablePath: '/components/3.37.3/node_modules/@openai/codex-darwin-arm64/vendor/aarch64-apple-darwin/bin/codex',
  ignoredConfiguredPath: null,
};

/**
 * The status card renders `installed` and `error`; the bug this replaces was a
 * `codex --version` PATH probe, which reports "connected" on machines where the
 * SDK cannot find a binary at all. The credential half is deliberately not
 * mocked: the engine fact must win regardless of what ~/.codex contains, which
 * is exactly what the first test pins.
 */
test('Codex auth reports a missing engine as not installed even when credentials are readable', async () => {
  const auth = new CodexProviderAuth({ resolveCodexExecutable: () => MISSING_ENGINE });

  const status = await auth.getStatus();

  assert.equal(status.installed, false);
  assert.equal(status.error, MISSING_ENGINE.detail);
});

test('Codex auth does not report an engine problem once the engine resolves', async () => {
  const auth = new CodexProviderAuth({ resolveCodexExecutable: () => INSTALLED_ENGINE });

  const status = await auth.getStatus();

  assert.equal(status.installed, true);
  assert.notEqual(status.error, MISSING_ENGINE.detail);
});
