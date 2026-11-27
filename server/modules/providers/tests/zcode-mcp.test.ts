import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ZcodeProviderMcp } from '@/modules/providers/list/zcode/zcode-mcp.provider.js';
import { AppError } from '@/shared/utils.js';

const patchHomeDir = (nextHomeDir: string) => {
  const original = os.homedir;
  (os as any).homedir = () => nextHomeDir;
  return () => {
    (os as any).homedir = original;
  };
};

const readJson = async (filePath: string): Promise<Record<string, unknown>> => {
  const content = await fs.readFile(filePath, 'utf8');
  return JSON.parse(content) as Record<string, unknown>;
};

test('Zcode MCP upserts user and project servers into config.json and reads them back', { concurrency: false }, async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zcode-mcp-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await fs.mkdir(workspacePath, { recursive: true });
  // Pre-existing top-level keys must survive a write untouched and in order.
  await fs.mkdir(path.join(tempRoot, '.zcode', 'cli'), { recursive: true });
  await fs.writeFile(
    path.join(tempRoot, '.zcode', 'cli', 'config.json'),
    `${JSON.stringify({ theme: 'dark', model: 'glm-4.7' }, null, 2)}\n`,
    'utf8',
  );

  const restoreHomeDir = patchHomeDir(tempRoot);
  try {
    const mcp = new ZcodeProviderMcp();

    await mcp.upsertServer({
      name: 'zcode-user-stdio',
      scope: 'user',
      transport: 'stdio',
      command: 'npx',
      args: ['-y', 'my-server'],
      env: { API_KEY: 'secret' },
    });

    await mcp.upsertServer({
      name: 'zcode-project-http',
      scope: 'project',
      transport: 'http',
      url: 'https://example.com/mcp',
      headers: { Authorization: 'Bearer token' },
      workspacePath,
    });

    const grouped = await mcp.listServers({ workspacePath });
    assert.ok(grouped.user.some((server) => server.name === 'zcode-user-stdio' && server.transport === 'stdio'));
    assert.ok(grouped.project.some((server) => server.name === 'zcode-project-http' && server.transport === 'http'));

    // Scope isolation: each config file only carries its own scope's servers.
    assert.ok(!grouped.user.some((server) => server.name === 'zcode-project-http'));
    assert.ok(!grouped.project.some((server) => server.name === 'zcode-user-stdio'));

    const userConfig = await readJson(path.join(tempRoot, '.zcode', 'cli', 'config.json'));
    const userServers = userConfig.mcp as Record<string, unknown>;
    const userStdio = userServers['zcode-user-stdio'] as Record<string, unknown>;
    assert.equal(userStdio.type, 'stdio');
    assert.equal(userStdio.command, 'npx');
    assert.deepEqual(userStdio.args, ['-y', 'my-server']);
    assert.deepEqual(userStdio.env, { API_KEY: 'secret' });
    // Pre-existing keys survive and keep their original positions (保序写).
    assert.deepEqual(Object.keys(userConfig).slice(0, 2), ['theme', 'model']);

    const projectConfig = await readJson(path.join(workspacePath, '.zcode', 'cli', 'config.json'));
    const projectServers = projectConfig.mcp as Record<string, unknown>;
    const projectHttp = projectServers['zcode-project-http'] as Record<string, unknown>;
    assert.equal(projectHttp.type, 'http');
    assert.equal(projectHttp.url, 'https://example.com/mcp');

    // Upserting the same name updates in place instead of duplicating.
    await mcp.upsertServer({
      name: 'zcode-project-http',
      scope: 'project',
      transport: 'http',
      url: 'https://example.com/mcp-v2',
      headers: {},
      workspacePath,
    });
    const updated = await mcp.listServersForScope('project', { workspacePath });
    const updatedHttp = updated.find((server) => server.name === 'zcode-project-http');
    assert.equal(updatedHttp?.url, 'https://example.com/mcp-v2');
    assert.equal(Object.keys((await readJson(path.join(workspacePath, '.zcode', 'cli', 'config.json'))).mcp as Record<string, unknown>).length, 1);
  } finally {
    restoreHomeDir();
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});

test('Zcode MCP rejects the local scope and unsupported servers gracefully', { concurrency: false }, async () => {
  const tempRoot = await fs.mkdtemp(path.join(os.tmpdir(), 'zcode-mcp-reject-'));
  const workspacePath = path.join(tempRoot, 'workspace');
  await fs.mkdir(workspacePath, { recursive: true });

  const restoreHomeDir = patchHomeDir(tempRoot);
  try {
    const mcp = new ZcodeProviderMcp();

    await assert.rejects(
      mcp.upsertServer({
        name: 'zcode-local',
        scope: 'local',
        transport: 'stdio',
        command: 'node',
        workspacePath,
      }),
      (error: unknown) =>
        error instanceof AppError &&
        error.code === 'MCP_SCOPE_NOT_SUPPORTED' &&
        error.statusCode === 400,
    );
  } finally {
    restoreHomeDir();
    await fs.rm(tempRoot, { recursive: true, force: true });
  }
});
