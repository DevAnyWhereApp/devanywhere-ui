import assert from 'node:assert/strict';
import test from 'node:test';

import { providerCapabilitiesService } from '@/modules/providers/services/provider-capabilities.service.js';

// The frontend renders fork affordances purely from the capability matrix, so
// the matrix must distinguish two fork flavours: whole-session branching
// (sidebar fork) and anchored branching ("fork from here", which copies the
// transcript up to a chosen message). Kimi's native session/fork copies the
// whole conversation — it has no pruning primitive, so a requested anchor is
// silently ignored — and must therefore advertise session forking without
// anchored forking (T6 review hook ②).

test('the kimi capability row keeps yolo in its mode cycle and forking flags split', () => {
  const kimi = providerCapabilitiesService.getProviderCapabilities('kimi');

  assert.deepEqual(kimi.permissionModes, ['default', 'plan', 'auto', 'yolo']);
  assert.equal(kimi.defaultPermissionMode, 'default');
  assert.equal(kimi.supportsSessionForking, true);
  assert.equal(kimi.supportsAnchoredForking, false);
  assert.equal(kimi.supportsPermissionRequests, true);
  assert.equal(kimi.supportsTokenUsage, false);
  assert.equal(kimi.supportsEffort, false);
});

test('anchored forking tracks the runtimes that honour upToAnchorId', () => {
  const anchored = providerCapabilitiesService
    .listAllProviderCapabilities()
    .filter((row) => row.supportsAnchoredForking)
    .map((row) => row.provider);

  assert.deepEqual(anchored.sort(), ['claude', 'codex']);
});
