import { describe, expect, it, vi } from 'vitest';
import React from 'react';
import { fireEvent, render, screen } from '@testing-library/react';

import '@/modules/i18n';
import AgentsSettingsTab from '@/modules/settings/tabs/agents-settings/AgentsSettingsTab';
import type {
  AgentSettingsProject,
  CodexPermissionMode,
  ClaudePermissionsState,
  CursorPermissionsState,
  ProviderAuthStatus,
} from '@/shared/types';

// The fifth provider joins the settings tab without inventing a permissions
// page for it: zcode's runtime permission mode is picked in the chat composer
// like every other provider's, so its category row is account/mcp/skills only.
// The cursor exclusion this file pins is the sibling shape — a provider whose
// categories are narrower than claude's keeps rendering without a skills or
// permissions entry appearing unexpectedly.

const idleStatus = (overrides: Partial<ProviderAuthStatus> = {}): ProviderAuthStatus => ({
  installed: true,
  authenticated: false,
  email: null,
  method: null,
  error: null,
  loading: false,
  ...overrides,
});

const providerAuthStatus = {
  claude: idleStatus(),
  cursor: idleStatus(),
  codex: idleStatus(),
  opencode: idleStatus(),
  kimi: idleStatus(),
  zcode: idleStatus(),
};

const claudePermissions = {
  allowedTools: [],
  disallowedTools: [],
  skipPermissions: false,
} as unknown as ClaudePermissionsState;
const cursorPermissions = {} as unknown as CursorPermissionsState;
const codexPermissionMode: CodexPermissionMode = 'default';
const projects: AgentSettingsProject[] = [];

const renderTab = (onProviderLogin = vi.fn()) => {
  render(
    <AgentsSettingsTab
      providerAuthStatus={providerAuthStatus}
      onProviderLogin={onProviderLogin}
      claudePermissions={claudePermissions}
      onClaudePermissionsChange={() => {}}
      cursorPermissions={cursorPermissions}
      onCursorPermissionsChange={() => {}}
      codexPermissionMode={codexPermissionMode}
      onCodexPermissionModeChange={() => {}}
      projects={projects}
    />,
  );
  return onProviderLogin;
};

describe('AgentsSettingsTab fifth provider', () => {
  it('lists ZCode among the agent pills and opens its login flow', () => {
    const onProviderLogin = renderTab();

    fireEvent.click(screen.getByText('ZCode'));

    // The zcode context is wired: the account panel shows ZCode and its login
    // button routes to onProviderLogin('zcode').
    const loginButton = screen.getByRole('button', { name: /login/i });
    fireEvent.click(loginButton);
    expect(onProviderLogin).toHaveBeenCalledWith('zcode');
    expect(screen.getByText('ZCode CLI assistant')).toBeTruthy();
  });

  it('offers zcode account, mcp and skills categories but no permissions page', () => {
    renderTab();

    fireEvent.click(screen.getByText('ZCode'));

    expect(screen.getByRole('tab', { name: 'Account' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'MCP Servers' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Skills' })).toBeTruthy();
    expect(screen.queryByRole('tab', { name: 'Permissions' })).toBeNull();
  });

  it('keeps the opencode skills exclusion intact (no regression on the other providers)', () => {
    renderTab();

    fireEvent.click(screen.getByText('OpenCode'));
    expect(screen.queryByRole('tab', { name: 'Skills' })).toBeNull();
    expect(screen.getByRole('tab', { name: 'Permissions' })).toBeTruthy();

    fireEvent.click(screen.getByText('Claude'));
    expect(screen.getByRole('tab', { name: 'Skills' })).toBeTruthy();
    expect(screen.getByRole('tab', { name: 'Permissions' })).toBeTruthy();
  });
});
