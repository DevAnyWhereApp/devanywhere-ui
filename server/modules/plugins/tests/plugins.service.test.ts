import assert from 'node:assert/strict';
import test from 'node:test';

import { createPluginsService } from '../plugins.service.js';

type Dependencies = Parameters<typeof createPluginsService>[0];

function dependencies(overrides: Partial<Dependencies> = {}): Dependencies {
  return {
    scanPlugins: () => [], readConfig: () => ({}), saveConfig: () => undefined,
    getPluginDirectory: () => null, getPluginsDirectory: () => '/plugins',
    resolveAsset: () => null, assetIsFile: () => false, contentType: () => 'text/plain',
    uninstall: async () => undefined, startServer: async () => 4000,
    stopServer: async () => undefined, getServerPort: () => undefined,
    isServerRunning: () => false, joinPath: (...parts) => parts.join('/'),
    logError: () => undefined, ...overrides,
  };
}

test('setEnabled persists configuration and starts an enabled plugin server', async () => {
  const operations: string[] = [];
  const service = createPluginsService(dependencies({
    scanPlugins: () => [{ name: 'demo', dirName: 'demo', server: { entry: 'server.js' } }],
    getPluginDirectory: () => '/plugins/demo',
    saveConfig: () => operations.push('save'),
    startServer: async () => { operations.push('start'); return 4000; },
  }));
  await service.setEnabled('demo', true);
  assert.deepEqual(operations, ['save', 'start']);
});

// X1-412 第 6 期任务 6（DEC-10）的转发路径钉测：Stats 第一方表面的取数走既有 rpc 代理
// `GET /api/plugins/:name/rpc/stats?path=…`（plugins.routes.ts 的 router.all('/:name/rpc/*')），
// 命中插件自起 HTTP 服务的 `GET /stats`。本用例把假插件服务钉在随机端口、经 prepareRpc 的
// getServerPort 通道直连，钉住两件事：/rpc/stats 转发可达、query（path）原样透传。
// 只加测试，不改路由（子计划口径：若现有 rpc 代理已覆盖则只加测试）。
test('rpc proxy forwards /:name/rpc/stats to the plugin server /stats with the query intact', async () => {
  const http = await import('node:http');
  const express = (await import('express')).default;
  const { createPluginsRouter } = await import('../plugins.routes.js');

  // 假插件服务（project-stats dist/server.js 的 /stats 契约最小化身）：应答里回显 path query。
  const pluginServer = http.createServer((req, res) => {
    res.setHeader('Content-Type', 'application/json');
    const url = new URL(req.url ?? '/', 'http://localhost');
    if (req.method === 'GET' && url.pathname === '/stats') {
      res.end(JSON.stringify({ totalFiles: 3, totalLines: 42, totalSize: 7, byExtension: [], largest: [], recent: [], echoedPath: url.searchParams.get('path') }));
      return;
    }
    res.writeHead(404);
    res.end(JSON.stringify({ error: 'Not found' }));
  });
  await new Promise<void>((resolve) => pluginServer.listen(0, '127.0.0.1', () => resolve()));
  const pluginPort = (pluginServer.address() as import('node:net').AddressInfo).port;

  const service = createPluginsService(dependencies({
    scanPlugins: () => [{ name: 'project-stats', dirName: 'project-stats', server: { entry: 'server.js' } }],
    // getServerPort 命中 → prepareRpc 直连假插件服务（不触发 startServer/manifest 链）。
    getServerPort: (name) => (name === 'project-stats' ? pluginPort : undefined),
    readConfig: () => ({}),
  }));
  const app = express();
  app.use('/api/plugins', createPluginsRouter(service));
  const host = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => host.once('listening', () => resolve()));
  const hostPort = (host.address() as import('node:net').AddressInfo).port;
  try {
    const response = await fetch(`http://127.0.0.1:${hostPort}/api/plugins/project-stats/rpc/stats?path=${encodeURIComponent('/repo/dir')}`);
    assert.equal(response.status, 200);
    const body = (await response.json()) as { totalFiles: number; echoedPath: string | null };
    assert.equal(body.totalFiles, 3, '转发命中插件 /stats');
    assert.equal(body.echoedPath, '/repo/dir', 'query（path）原样透传');
  } finally {
    await new Promise<void>((resolve) => host.close(() => resolve()));
    await new Promise<void>((resolve) => pluginServer.close(() => resolve()));
  }
});
