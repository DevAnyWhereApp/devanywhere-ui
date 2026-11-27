import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  KimiProviderMcp,
  parseKimiMcpServers,
} from '@/modules/providers/list/kimi/kimi-mcp.provider.js';
import type { McpScope, ProviderMcpServer } from '@/shared/types.js';

/**
 * Real-world shape of `$KIMI_CODE_HOME/mcp.json` (【实测】 the developer
 * machine's file, URLs redacted): one `mcpServers` envelope, stdio entries
 * carry `command`/`args` with no `type` field, http entries carry
 * `type: "http"` plus `url` and optional `headers`.
 */
const KIMI_MCP_JSON = {
  mcpServers: {
    'chrome-devtools': {
      command: '/usr/local/bin/node',
      args: ['chrome-devtools-mcp', '--port=9222'],
    },
    stripe: {
      type: 'http',
      url: 'https://mcp.example.com/mcp',
      headers: { Authorization: 'Bearer redacted' },
    },
    legacy: {
      type: 'sse',
      url: 'https://sse.example.com/sse',
    },
    broken: { notes: 'neither command nor url' },
  },
};

const serverByName = (servers: ProviderMcpServer[]) =>
  new Map(servers.map((server) => [server.name, server]));

// --------------------------- parseKimiMcpServers ---------------------------

test('parseKimiMcpServers maps stdio entries without a type field (measured real shape)', () => {
  const servers = parseKimiMcpServers(KIMI_MCP_JSON, 'user');
  const entry = serverByName(servers).get('chrome-devtools');
  assert.deepEqual(entry, {
    provider: 'kimi',
    name: 'chrome-devtools',
    scope: 'user',
    transport: 'stdio',
    command: '/usr/local/bin/node',
    args: ['chrome-devtools-mcp', '--port=9222'],
    env: {},
  } satisfies ProviderMcpServer);
});

test('parseKimiMcpServers maps http and sse entries by their type field', () => {
  const byName = serverByName(parseKimiMcpServers(KIMI_MCP_JSON, 'user'));
  assert.deepEqual(byName.get('stripe'), {
    provider: 'kimi',
    name: 'stripe',
    scope: 'user',
    transport: 'http',
    url: 'https://mcp.example.com/mcp',
    headers: { Authorization: 'Bearer redacted' },
  } satisfies ProviderMcpServer);
  assert.deepEqual(byName.get('legacy'), {
    provider: 'kimi',
    name: 'legacy',
    scope: 'user',
    transport: 'sse',
    url: 'https://sse.example.com/sse',
    headers: {},
  } satisfies ProviderMcpServer);
});

test('parseKimiMcpServers drops entries that name neither command nor url', () => {
  const servers = parseKimiMcpServers(KIMI_MCP_JSON, 'user');
  assert.equal(serverByName(servers).has('broken'), false);
  assert.equal(servers.length, 3);
});

test('parseKimiMcpServers yields nothing for a missing or non-object mcpServers envelope', () => {
  assert.deepEqual(parseKimiMcpServers({}, 'project'), []);
  assert.deepEqual(parseKimiMcpServers({ mcpServers: 'nope' }, 'project'), []);
  assert.deepEqual(parseKimiMcpServers({ mcpServers: { x: 'string-entry' } }, 'project'), []);
  assert.deepEqual(parseKimiMcpServers(null, 'project'), []);
});

// --------------------------- listServers composition ---------------------------

test('listServers reads the kimi home mcp.json as user scope', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-mcp-home-'));
  try {
    await writeFile(path.join(kimiHome, 'mcp.json'), JSON.stringify(KIMI_MCP_JSON), 'utf8');
    const mcp = new KimiProviderMcp({ env: { KIMI_CODE_HOME: kimiHome } });

    const grouped = await mcp.listServers();
    assert.equal(grouped.user.length, 3);
    assert.deepEqual(grouped.local, []);
    assert.deepEqual(grouped.project, []);
    assert.equal(serverByName(grouped.user).get('stripe')?.scope, 'user');
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('listServers reads <workspacePath>/.kimi-code/mcp.json as project scope', async () => {
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'kimi-mcp-ws-'));
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-mcp-home-'));
  try {
    await mkdir(path.join(workspace, '.kimi-code'), { recursive: true });
    await writeFile(
      path.join(workspace, '.kimi-code', 'mcp.json'),
      JSON.stringify({ mcpServers: { 'ws-only': { command: 'echo' } } }),
      'utf8',
    );
    const mcp = new KimiProviderMcp({ env: { KIMI_CODE_HOME: kimiHome } });

    const grouped = await mcp.listServers({ workspacePath: workspace });
    assert.deepEqual(grouped.user, []);
    assert.deepEqual(grouped.local, []);
    assert.deepEqual(
      grouped.project.map((server) => server.name),
      ['ws-only'],
    );
    assert.equal(serverByName(grouped.project).get('ws-only')?.scope, 'project');

    // listServersForScope resolves the same file for the explicit scope ask.
    const projectOnly = await mcp.listServersForScope('project' as McpScope, { workspacePath: workspace });
    assert.deepEqual(projectOnly.map((server) => server.name), ['ws-only']);
  } finally {
    await rm(workspace, { recursive: true, force: true });
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('dirty JSON degrades to an empty scope instead of throwing', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-mcp-home-'));
  const workspace = await mkdtemp(path.join(os.tmpdir(), 'kimi-mcp-ws-'));
  try {
    await writeFile(path.join(kimiHome, 'mcp.json'), '{ not json at all', 'utf8');
    const mcp = new KimiProviderMcp({ env: { KIMI_CODE_HOME: kimiHome } });

    const grouped = await mcp.listServers({ workspacePath: workspace });
    assert.deepEqual(grouped.user, []);
    assert.deepEqual(await mcp.listServersForScope('user' as McpScope), []);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
    await rm(workspace, { recursive: true, force: true });
  }
});

test('a missing mcp.json (no kimi home configured) is an empty scope, never a throw', async () => {
  const mcp = new KimiProviderMcp({ env: {}, homedir: () => '/nonexistent-kimi-home' });
  const grouped = await mcp.listServers();
  assert.deepEqual(grouped, { user: [], local: [], project: [] });
});

// --------------------------- write surface ---------------------------

test('upsertServer throws KIMI_MCP_READ_ONLY (501): kimi acp loads mcp.json natively, v1 never writes it', async () => {
  const mcp = new KimiProviderMcp({ env: {} });
  await assert.rejects(
    mcp.upsertServer({ name: 'x', transport: 'stdio', command: 'echo' }),
    (error: unknown) => {
      assert.ok(error instanceof Error);
      assert.equal((error as { code?: string }).code, 'KIMI_MCP_READ_ONLY');
      assert.equal((error as { statusCode?: number }).statusCode, 501);
      return true;
    },
  );
});

test('removeServer throws KIMI_MCP_READ_ONLY (501)', async () => {
  const mcp = new KimiProviderMcp({ env: {} });
  await assert.rejects(
    mcp.removeServer({ name: 'x' }),
    (error: unknown) => {
      assert.equal((error as { code?: string }).code, 'KIMI_MCP_READ_ONLY');
      assert.equal((error as { statusCode?: number }).statusCode, 501);
      return true;
    },
  );
});
