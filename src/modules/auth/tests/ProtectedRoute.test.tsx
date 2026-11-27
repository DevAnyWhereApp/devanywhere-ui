import assert from 'node:assert/strict';

import { render, screen } from '@testing-library/react';
import { test, vi } from 'vitest';

const authState = vi.hoisted(() => ({
  user: { username: 'alice' },
  isLoading: false,
  needsSetup: false,
}));

vi.mock('@/modules/auth/context/AuthContext', () => ({
  useAuth: () => authState,
}));

import ProtectedRoute from '@/modules/auth/ProtectedRoute';

/**
 * A signed-in user reaches the workspace on first launch: there is no
 * onboarding status to wait for and no onboarding gate to pass, so the route
 * must render its children as soon as auth has a user.
 */

test('a signed-in user renders the workspace', () => {
  render(
    <ProtectedRoute>
      <div>workspace</div>
    </ProtectedRoute>,
  );

  assert.ok(screen.getByText('workspace'));
});
