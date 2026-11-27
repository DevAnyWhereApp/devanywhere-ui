import assert from 'node:assert/strict';
import { createServer, type Server } from 'node:http';
import test from 'node:test';

import express from 'express';

import { createP2pNetRouter } from '@/modules/p2p-net/p2p-net.routes.js';
import { createP2pNetService, DaemonUnavailableError } from '@/modules/p2p-net/p2p-net.service.js';

/** Spin a fake daemon on an ephemeral port; returns its port and a seen-log. */
async function fakeDaemon(handler: (method: string, path: string, body: unknown) => { status: number; body: unknown }) {
  const seen: Array<{ method: string; path: string; body: unknown }> = [];
  const srv: Server = createServer((req, res) => {
    void (async () => {
      const chunks: Buffer[] = [];
      for await (const chunk of req) chunks.push(chunk as Buffer);
      const raw = Buffer.concat(chunks).toString('utf8');
      let body: unknown = null;
      try { body = raw ? JSON.parse(raw) : null; } catch { body = null; }
      const reply = handler(req.method ?? 'GET', new URL(req.url ?? '/', 'http://x').pathname, body);
      seen.push({ method: req.method ?? 'GET', path: new URL(req.url ?? '/', 'http://x').pathname, body });
      const payload = JSON.stringify(reply.body);
      res.writeHead(reply.status, { 'content-type': 'application/json' });
      res.end(payload);
    })();
  });
  await new Promise<void>((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(0, '127.0.0.1', resolve);
  });
  const addr = srv.address();
  assert.ok(addr && typeof addr === 'object');
  return { srv, port: addr.port, seen };
}

async function mountApp(port: number) {
  const service = createP2pNetService({ controlPort: port, discoveryPort: port });
  const app = express();
  app.use(express.json());
  app.use('/api/p2p', createP2pNetRouter(service));
  const srv = app.listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => srv.once('listening', resolve));
  const addr = srv.address();
  assert.ok(addr && typeof addr === 'object');
  return { srv, port: addr.port };
}

test('GET /api/p2p/status 透传 daemon 的状态与体', async (t) => {
  const daemon = await fakeDaemon(() => ({ status: 200, body: { uptime: 3, deviceId: 'dev-1' } }));
  t.after(() => daemon.srv.close());
  const app = await mountApp(daemon.port);
  t.after(() => app.srv.close());
  const res = await fetch(`http://127.0.0.1:${app.port}/api/p2p/status`);
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { uptime: 3, deviceId: 'dev-1' });
  assert.deepEqual(daemon.seen, [{ method: 'GET', path: '/status', body: null }]);
});

test('POST /api/p2p/devices/unbind 原样转发载荷与 daemon 错误体（含 400 分型）', async (t) => {
  const daemon = await fakeDaemon((method, path, body) =>
    path === '/devices/unbind' && body && (body as { deviceId?: string }).deviceId === 'dev-9'
      ? { status: 200, body: { ok: true } }
      : { status: 400, body: { error: 'deviceId 必填' } },
  );
  t.after(() => daemon.srv.close());
  const app = await mountApp(daemon.port);
  t.after(() => app.srv.close());
  const ok = await fetch(`http://127.0.0.1:${app.port}/api/p2p/devices/unbind`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ deviceId: 'dev-9' }),
  });
  assert.equal(ok.status, 200);
  assert.deepEqual(await ok.json(), { ok: true });
  assert.equal(daemon.seen[0]?.path, '/devices/unbind');
  assert.deepEqual(daemon.seen[0]?.body, { deviceId: 'dev-9' });
  const bad = await fetch(`http://127.0.0.1:${app.port}/api/p2p/devices/unbind`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({}),
  });
  assert.equal(bad.status, 400, 'daemon 的 400 人话分型原样透传');
  assert.deepEqual(await bad.json(), { error: 'deviceId 必填' });
});

test('daemon 不可达 → 503 人话（引擎未在运行），绝不裸抛', async (t) => {
  const service = createP2pNetService({ controlPort: 1, discoveryPort: 1, timeoutMs: 500 });
  const app = express();
  app.use(express.json());
  app.use('/api/p2p', createP2pNetRouter(service));
  const srv = app.listen(0, '127.0.0.1');
  t.after(() => srv.close());
  await new Promise<void>((resolve) => srv.once('listening', resolve));
  const addr = srv.address();
  assert.ok(addr && typeof addr === 'object');
  const res = await fetch(`http://127.0.0.1:${addr.port}/api/p2p/status`);
  assert.equal(res.status, 503);
  const body = (await res.json()) as { error: string };
  assert.match(body.error, /引擎未在运行/);
});

test('callDaemon 网络失败抛 DaemonUnavailableError（service 层单测）', async () => {
  const service = createP2pNetService({ fetchImpl: async () => { throw new Error('ECONNREFUSED'); } });
  await assert.rejects(service.callDaemon(19727, '/status', { method: 'GET' }), DaemonUnavailableError);
});

test('未登记路径不进路由表（allowlist 即全部）', async (t) => {
  const daemon = await fakeDaemon(() => ({ status: 200, body: {} }));
  t.after(() => daemon.srv.close());
  const app = await mountApp(daemon.port);
  t.after(() => app.srv.close());
  const res = await fetch(`http://127.0.0.1:${app.port}/api/p2p/pair/ticket/raw`, { method: 'POST' });
  assert.equal(res.status, 404);
  assert.equal(daemon.seen.length, 0, '未登记路径绝不触达 daemon');
});
