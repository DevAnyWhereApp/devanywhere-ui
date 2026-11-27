import assert from 'node:assert/strict';
import test from 'node:test';

import { providerCapabilitiesService } from '@/modules/providers/services/provider-capabilities.service.js';
import { providerRegistry } from '@/modules/providers/provider.registry.js';

/**
 * Task 6 assembly gate: the registry resolves 'zcode' to a fully wired
 * AbstractProvider instance. Every facet the generic REST routes and the chat
 * websocket reach for must exist on the resolved object — a missing facet
 * would only surface as a runtime TypeError on the first request.
 */
test("providerRegistry resolves 'zcode' with all seven facets", () => {
  const provider = providerRegistry.resolveProvider('zcode');

  assert.equal(provider.id, 'zcode');
  assert.ok(provider.runtime, 'runtime facet missing');
  assert.ok(typeof provider.runtime.run === 'function', 'runtime.run missing');
  assert.ok(typeof provider.runtime.abort === 'function', 'runtime.abort missing');
  assert.ok(provider.models, 'models facet missing');
  assert.ok(provider.mcp, 'mcp facet missing');
  assert.ok(provider.auth, 'auth facet missing');
  assert.ok(provider.skills, 'skills facet missing');
  assert.ok(provider.sessions, 'sessions facet missing');
  assert.ok(provider.sessionSynchronizer, 'sessionSynchronizer facet missing');
  assert.equal((provider as { fork?: unknown }).fork, undefined, 'zcode has no fork facet in v1');
});

test('the registry lists zcode among the providers', () => {
  const ids = providerRegistry.listProviders().map((provider) => provider.id);
  assert.ok(ids.includes('zcode'), `zcode missing from registry ids: ${ids.join(', ')}`);
});

test('zcode capabilities forbid attachments and message editing in v1', () => {
  const capabilities = providerCapabilitiesService.getProviderCapabilities('zcode');

  assert.equal(capabilities.provider, 'zcode');
  // The zcode runtime argv contract has no attachment flags in v1: an entry
  // point the UI offered here would be a live silent-drop path.
  assert.equal(capabilities.supportsImages, false);
  assert.equal(capabilities.supportsFiles, false);
  // No resolveEditAnchor/rewindSession and no fork facet: editing is out of scope for v1.
  assert.equal(capabilities.supportsMessageEditing, false);
  assert.equal(capabilities.supportsSessionForking, false);
  assert.equal(capabilities.supportsPermissionRequests, false);
  // The runtime implements abort and maps every picker mode onto a --mode value.
  assert.equal(capabilities.supportsAbort, true);
  // Usage rides the live token_budget event and the history aggregation; the
  // session token-usage endpoint reports unsupported (like Cursor's).
  assert.equal(capabilities.supportsTokenUsage, false);
  assert.equal(capabilities.supportsEffort, false);
  assert.deepEqual(
    capabilities.permissionModes,
    ['default', 'acceptEdits', 'bypassPermissions', 'plan'],
  );
});
