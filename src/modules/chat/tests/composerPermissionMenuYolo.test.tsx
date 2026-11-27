import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import '@/modules/i18n';
import ComposerPermissionMenu from '@/modules/chat/composer/ComposerPermissionMenu';
import type { PermissionMode } from '@/shared/types';

// Kimi's permission modes come straight from the backend capability matrix
// ('default' | 'plan' | 'auto' | 'yolo'). The menu renders whatever the matrix
// reports, so with kimi's four modes active all four items must appear — and
// 'yolo', the mode only kimi has, must render as a first-class entry rather
// than the UNKNOWN_MODE fallback.

const renderOpenMenu = async (modes: PermissionMode[], active: PermissionMode = 'default') => {
  render(
    <ComposerPermissionMenu
      permissionMode={active}
      permissionModes={modes}
      onSelectPermissionMode={() => {}}
      providerLabel="Kimi"
    />,
  );
  await act(async () => {
    fireEvent.click(screen.getByRole('button'));
  });
};

describe('the composer permission menu with kimi modes', () => {
  afterEach(() => {
    cleanup();
  });

  it('renders all four kimi modes including yolo with a proper label', async () => {
    await renderOpenMenu(['default', 'plan', 'auto', 'yolo']);

    expect(screen.getAllByRole('menuitemradio').length).toBe(4);
    expect(screen.getByText('YOLO mode')).toBeTruthy();
    expect(screen.queryByText('yolo')).toBeNull();
  });

  it('keeps yolo out of providers that do not list it', async () => {
    await renderOpenMenu(['default', 'acceptEdits', 'bypassPermissions', 'plan']);

    expect(screen.queryByText('YOLO mode')).toBeNull();
  });
});
