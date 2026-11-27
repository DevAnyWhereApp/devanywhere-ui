import assert from 'node:assert/strict';

import { act, renderHook } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

import { useProviderAuthStatus } from '@/modules/provider-auth/hooks/useProviderAuthStatus';

// The default refresh list drives the settings auth cards: a provider missing
// from it never gets checked, and its card spins in the initial loading state
// forever. kimi must be refreshed like the other CLI providers.

const checkedProviders: string[] = [];

vi.mock('@/shared/api', () => ({
  api: {
    providers: {
      authStatus: async (provider: string) => {
        checkedProviders.push(provider);
        return new Response(
          JSON.stringify({ success: true, data: { installed: true, authenticated: false } }),
          { status: 200, headers: { 'Content-Type': 'application/json' } },
        );
      },
    },
  },
}));

describe('useProviderAuthStatus default refresh list', () => {
  it('checks kimi as part of the default refresh, so its card does not stay loading forever', async () => {
    const { result } = renderHook(() => useProviderAuthStatus());

    assert.equal(result.current.providerAuthStatus.kimi.loading, true);
    await act(async () => {
      await result.current.refreshProviderAuthStatuses();
    });

    expect(checkedProviders).toContain('kimi');
    assert.equal(result.current.providerAuthStatus.kimi.loading, false);
  });
});
