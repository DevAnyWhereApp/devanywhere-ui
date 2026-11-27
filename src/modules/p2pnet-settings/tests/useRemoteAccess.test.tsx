import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import { test, vi } from 'vitest';

/**
 * Drives the remote-access hook through the daemon-proxy seams: every phase
 * transition (daemon down / logged out / outdated engine / ready) is decided
 * by the proxy's HTTP status, so the fakes answer with bare Response objects.
 *
 * 每个用例需要不同的状态码矩阵，故用 vi.resetModules + doMock + 动态 import
 * 逐用例换 fake（本仓 settings 控制器的单例 vi.mock 模式在此不适用）。
 */

type FakeBag = {
  health: () => Promise<Response>;
  status: () => Promise<Response>;
  services: () => Promise<Response>;
  account: () => Promise<Response>;
  devices: () => Promise<Response>;
  login: ReturnType<typeof vi.fn>;
  logout: ReturnType<typeof vi.fn>;
  issuePairTicket: ReturnType<typeof vi.fn>;
  unbindDevice: ReturnType<typeof vi.fn>;
  restartService: ReturnType<typeof vi.fn>;
};

const jsonRes = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

function mockApi(overrides: Partial<FakeBag> = {}): FakeBag {
  return {
    health: () => Promise.resolve(jsonRes({ status: 'ok', version: '0.9.16', installMode: 'npm' })),
    status: () => Promise.resolve(jsonRes({ version: '0.9.16', mode: 'foreground' })),
    services: () => Promise.resolve(jsonRes({ services: [{ name: 'workbench', url: '/s/3001/' }] })),
    account: () => Promise.resolve(jsonRes({ email: 'a@b.c', plan: 'pro', currentPeriodEnd: null, isOwner: false })),
    devices: () => Promise.resolve(jsonRes({ devices: [{ deviceId: 'd1', hostname: 'mac', role: 'desktop', online: true, lastSeenAt: 't' }], selfDeviceId: 'd1' })),
    login: vi.fn(() => Promise.resolve(jsonRes({ ok: true }))),
    logout: vi.fn(() => Promise.resolve(jsonRes({ ok: true }))),
    issuePairTicket: vi.fn(() => Promise.resolve(jsonRes({ url: 'https://x/?ticket=1', expiresAt: '2030-01-01T00:00:00Z' }))),
    unbindDevice: vi.fn(() => Promise.resolve(jsonRes({ ok: true }))),
    restartService: vi.fn(() => Promise.resolve(jsonRes({ ok: true, restarting: true }))),
    ...overrides,
  };
}

async function renderHookWith(fake: FakeBag) {
  vi.resetModules();
  vi.doMock('@/shared/api', () => ({ api: { p2pNet: fake } }));
  const mod = await import('@/modules/p2pnet-settings/useRemoteAccess');
  return renderHook(() => mod.useRemoteAccess());
}

test('daemon 健康检查失败 → daemon-down 引导态', async () => {
  const { result } = await renderHookWith(mockApi({ health: () => Promise.reject(new Error('down')) }));
  await waitFor(() => assert.equal(result.current.state.phase, 'daemon-down'));
});

test('全绿 → ready：账号/设备/网络/服务四区各自落位', async () => {
  const { result } = await renderHookWith(mockApi());
  await waitFor(() => assert.equal(result.current.state.phase, 'ready'));
  assert.equal(result.current.state.account?.email, 'a@b.c');
  assert.equal(result.current.state.devices[0]?.deviceId, 'd1');
  assert.equal(result.current.state.selfDeviceId, 'd1');
  assert.equal(result.current.state.services[0]?.name, 'workbench');
  assert.equal(result.current.state.loggedOut, false);
  assert.equal(result.current.state.engineOutdated, false);
});

test('账号面 401 → loggedOut（切登录卡）；404 → engineOutdated（降级不炸页）', async () => {
  const loggedOut = await renderHookWith(mockApi({ account: () => Promise.resolve(jsonRes({ error: '未登录' }, 401)) }));
  await waitFor(() => assert.equal(loggedOut.result.current.state.phase, 'ready'));
  assert.equal(loggedOut.result.current.state.loggedOut, true);
  assert.equal(loggedOut.result.current.state.engineOutdated, false);

  const outdated = await renderHookWith(mockApi({
    account: () => Promise.resolve(jsonRes({ error: 'not found' }, 404)),
    devices: () => Promise.resolve(jsonRes({ error: 'not found' }, 404)),
  }));
  await waitFor(() => assert.equal(outdated.result.current.state.phase, 'ready'));
  assert.equal(outdated.result.current.state.engineOutdated, true);
  assert.equal(outdated.result.current.state.loggedOut, false);
});

test('login 动作调代理并触发重载；失败进入 error 态且不清数据', async () => {
  const fake = mockApi();
  const { result } = await renderHookWith(fake);
  await waitFor(() => assert.equal(result.current.state.phase, 'ready'));
  await act(() => result.current.login('a@b.c', 'pw'));
  assert.equal(fake.login.mock.calls.length, 1);
  assert.deepEqual(fake.login.mock.calls[0], ['a@b.c', 'pw']);

  fake.login.mockImplementation(() => Promise.resolve(jsonRes({ error: '登录失败：密码错误' }, 400)));
  let ok = true;
  await act(async () => {
    ok = await result.current.login('a@b.c', 'wrong');
  });
  assert.equal(ok, false);
  assert.match(result.current.state.error ?? '', /登录失败/);
});

test('unbind 动作透传 deviceId；issuePairTicket 把票留在屏上', async () => {
  const fake = mockApi();
  const { result } = await renderHookWith(fake);
  await waitFor(() => assert.equal(result.current.state.phase, 'ready'));
  await act(() => result.current.unbindDevice('d-x'));
  assert.deepEqual(fake.unbindDevice.mock.calls[0], ['d-x']);
  await act(() => result.current.issuePairTicket());
  assert.equal(result.current.state.pairTicket?.url, 'https://x/?ticket=1');
  act(() => result.current.dismissPairTicket());
  assert.equal(result.current.state.pairTicket, null);
});

test('restartEngine：重启后等到 pid 换代才回（旧进程 250ms 内仍在应答，防假回）', async () => {
  let pid = 100;
  const fake = mockApi({
    status: () => Promise.resolve(jsonRes({ pid, version: '0.9.16', mode: 'foreground' })),
    restartService: vi.fn(() => {
      pid = 200;
      return Promise.resolve(jsonRes({ ok: true, restarting: true }));
    }),
  });
  const { result } = await renderHookWith(fake);
  await waitFor(() => assert.equal(result.current.state.phase, 'ready'));
  assert.equal(result.current.state.status?.pid, 100);
  await act(() => result.current.restartEngine());
  assert.equal(result.current.state.restarting, false, '回来后 restarting 复位');
  assert.equal(result.current.state.status?.pid, 200, '回来的是新一代进程');
});

test('restartEngine：daemon 回 409（前台未托管）→ 人话错误且不进入 restarting 卡死', async () => {
  const fake = mockApi({
    restartService: vi.fn(() => Promise.resolve(jsonRes({ error: '前台运行的引擎不支持远程重启：请在本机终端重启（devanywhere start）' }, 409))),
  });
  const { result } = await renderHookWith(fake);
  await waitFor(() => assert.equal(result.current.state.phase, 'ready'));
  let ok = true;
  await act(async () => {
    ok = await result.current.restartEngine();
  });
  assert.equal(ok, false);
  assert.equal(result.current.state.restarting, false);
  assert.match(result.current.state.error ?? '', /终端重启/);
});
