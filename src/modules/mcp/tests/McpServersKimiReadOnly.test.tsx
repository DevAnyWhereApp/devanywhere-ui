import assert from 'node:assert/strict';

import { render } from '@testing-library/react';
import { test, vi } from 'vitest';

import type { ProviderMcpServer } from '@/shared/types';
import McpServers from '@/modules/mcp/McpServers';

// The kimi MCP facet is read-only by design: `kimi acp` loads ~/.kimi-code/mcp.json
// itself and the app's facet never writes it (write methods answer UNIMPLEMENTED).
// The settings UI must therefore hide the add/edit/delete affordances for kimi
// while still listing configured servers for visibility.

vi.mock('react-i18next', () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

const server: ProviderMcpServer = {
  provider: 'kimi',
  scope: 'user',
  workspacePath: null,
  name: 'ctx7',
  transport: 'stdio',
  command: 'npx',
  args: ['-y', '@ctx7/mcp'],
  env: {},
  cwd: null,
  url: null,
} as unknown as ProviderMcpServer;

vi.mock('@/modules/mcp/hooks/useMcpServers', () => ({
  useMcpServers: () => ({
    servers: [server],
    isLoading: false,
    isLoadingProjectScopes: false,
    loadError: null,
    deleteError: null,
    saveStatus: null,
    serverForm: null,
    openForm: () => {},
    openGlobalForm: () => {},
    closeForm: () => {},
    submitForm: async () => {},
    submitGlobalForm: async () => {},
    deleteServer: async () => {},
  }),
}));

test('kimi lists its MCP servers read-only: no add menu, no edit/delete actions', () => {
  const { queryByText, queryByTitle, getByText } = render(
    <McpServers selectedProvider="kimi" currentProjects={[]} />,
  );

  // The configured server stays visible…
  assert.ok(getByText('ctx7'));
  // …but nothing that would write mcp.json is offered.
  assert.equal(queryByText('mcpServersAdd.menuLabel'), null, 'the add menu must be hidden for kimi');
  assert.equal(queryByTitle('mcpServers.actions.edit'), null, 'the edit action must be hidden for kimi');
  assert.equal(queryByTitle('mcpServers.actions.delete'), null, 'the delete action must be hidden for kimi');
});

test('other providers keep their MCP write affordances (contrast arm)', () => {
  const { getByText, getByTitle } = render(
    <McpServers selectedProvider="claude" currentProjects={[]} />,
  );

  assert.ok(getByText('mcpServersAdd.menuLabel'));
  assert.ok(getByTitle('mcpServers.actions.edit'));
  assert.ok(getByTitle('mcpServers.actions.delete'));
});
