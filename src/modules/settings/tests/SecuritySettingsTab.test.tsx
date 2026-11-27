import assert from 'node:assert/strict';

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import SecuritySettingsTab from '@/modules/settings/tabs/security-settings/SecuritySettingsTab';
import { i18n } from '@/modules/i18n';

let putBodies: unknown[] = [];
let nextStored = false;
let reloadSpy: ReturnType<typeof vi.fn>;

const stubServer = () => {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init?: RequestInit) => {
    if (url === '/api/settings/security' && init?.method === 'PUT') {
      const body = JSON.parse(String(init.body)) as { authRequired: boolean };
      putBodies.push(body);
      nextStored = body.authRequired;
    }
    return new Response(JSON.stringify({ success: true, authRequired: nextStored }), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  }));
};

beforeEach(() => {
  putBodies = [];
  nextStored = false;
  // jsdom 的 location 不可写，覆盖为可断言的桩。
  reloadSpy = vi.fn();
  Object.defineProperty(window, 'location', {
    value: { ...window.location, reload: reloadSpy },
    writable: true,
  });
  void i18n;
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('toggle PUTs the new boolean and reflects the server echo', async () => {
  stubServer();
  render(<SecuritySettingsTab />);

  const toggle = await screen.findByRole('switch');
  // 初始读取回包前开关是禁用的；等它启用后再点。
  await waitFor(() => assert.equal((toggle as HTMLButtonElement).disabled, false));
  fireEvent.click(toggle);

  await waitFor(() => assert.deepEqual(putBodies, [{ authRequired: true }]));
  await waitFor(() => assert.equal(toggle.getAttribute('aria-checked'), 'true'));
});

test('enabling login reloads so the boot probe recomputes needsSetup', async () => {
  stubServer();
  render(<SecuritySettingsTab />);

  const toggle = await screen.findByRole('switch');
  await waitFor(() => assert.equal((toggle as HTMLButtonElement).disabled, false));
  fireEvent.click(toggle);

  // 仅系统用户时开启登录，401 原样处理会停在 needsSetup=false 的 LoginForm
  // 死路（预演实测）；开启成功后必须整页重探测一次。
  await waitFor(() => assert.equal(reloadSpy.mock.calls.length, 1));
});

test('disabling login does not reload the page', async () => {
  nextStored = true;
  stubServer();
  render(<SecuritySettingsTab />);

  const toggle = await screen.findByRole('switch');
  await waitFor(() => assert.equal((toggle as HTMLButtonElement).disabled, false));
  fireEvent.click(toggle);

  await waitFor(() => assert.deepEqual(putBodies, [{ authRequired: false }]));
  await waitFor(() => assert.equal((toggle as HTMLButtonElement).disabled, false));
  assert.equal(reloadSpy.mock.calls.length, 0);
});
