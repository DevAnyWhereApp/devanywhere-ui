import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import '@/modules/i18n';
import AgentsSettingsTab from '@/modules/settings/tabs/agents-settings/AgentsSettingsTab';
import type { ProviderAuthStatus } from '@/shared/types';

// Kimi is the fifth agent card (spec decision: 国产主力补齐). Its card must
// behave like the other four — selectable, with Login wired to its provider id —
// while the skills category stays hidden (spec decision 9, same as opencode:
// v1 ships no skills management surface for kimi).

const disconnected = (): ProviderAuthStatus => ({
  installed: true,
  authenticated: false,
  email: null,
  method: null,
  error: null,
  loading: false,
});

const renderAgentsTab = () => {
  const onProviderLogin = vi.fn();
  // The account panel reads the model-source registry; an empty list keeps
  // every status line out of the way of what the assertions target.
  vi.stubGlobal('fetch', vi.fn(async () => new Response(
    JSON.stringify({ success: true, data: { sources: [] } }),
    { status: 200, headers: { 'Content-Type': 'application/json' } },
  )));
  render(
    <AgentsSettingsTab
      providerAuthStatus={{
        claude: disconnected(),
        cursor: disconnected(),
        codex: disconnected(),
        opencode: disconnected(),
        kimi: disconnected(),
        zcode: disconnected(),
      }}
      onProviderLogin={onProviderLogin}
      claudePermissions={{ skipPermissions: false, allowedTools: [], disallowedTools: [] }}
      onClaudePermissionsChange={() => {}}
      cursorPermissions={{ skipPermissions: false, allowedCommands: [], disallowedCommands: [] }}
      onCursorPermissionsChange={() => {}}
      codexPermissionMode="default"
      onCodexPermissionModeChange={() => {}}
      projects={[]}
    />,
  );
  return { onProviderLogin };
};

describe('the agents settings tab kimi card', () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it('lists Kimi as the fifth selectable agent', () => {
    renderAgentsTab();

    expect(screen.getByRole('button', { name: /Kimi/ })).toBeTruthy();
  });

  it('hides the skills category for kimi while claude keeps it', () => {
    renderAgentsTab();

    fireEvent.click(screen.getByRole('button', { name: /Kimi/ }));
    const categoryNames = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(categoryNames).toContain('Account');
    expect(categoryNames).toContain('Permissions');
    expect(categoryNames).toContain('MCP Servers');
    expect(categoryNames).not.toContain('Skills');

    cleanup();
    renderAgentsTab();
    const claudeCategories = screen.getAllByRole('tab').map((tab) => tab.textContent);
    expect(claudeCategories).toContain('Skills');
  });

  it('routes the kimi Login button through the kimi provider id', () => {
    const { onProviderLogin } = renderAgentsTab();

    fireEvent.click(screen.getByRole('button', { name: /Kimi/ }));
    act(() => {
      fireEvent.click(screen.getByRole('button', { name: 'Login' }));
    });

    expect(onProviderLogin).toHaveBeenCalledWith('kimi');
  });
});
