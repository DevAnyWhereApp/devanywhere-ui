import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import express from 'express';

import { listDiscoveredShells, resolveInteractiveShellRequest } from '@/modules/websocket/services/shell-discovery.service.js';
import { createShellDiscoveryRouter } from '@/modules/websocket/shell-discovery.routes.js';

const IS_WINDOWS = process.platform === 'win32';

test('listDiscoveredShells only returns shells that exist on this machine', () => {
  const shells = listDiscoveredShells();
  assert.ok(shells.length > 0, 'at least one shell must be discovered');
  for (const shell of shells) {
    assert.equal(typeof shell.path, 'string');
    assert.ok(shell.path.length > 0);
    assert.ok(shell.name.length > 0);
    if (!IS_WINDOWS) {
      assert.ok(fs.statSync(shell.path).isFile(), `${shell.path} should be a file`);
      assert.equal(shell.name, path.basename(shell.path));
    }
  }
});

test('resolveInteractiveShellRequest honours an exact discovered path and the default', () => {
  const shells = listDiscoveredShells();
  const first = shells[0];

  assert.deepEqual(resolveInteractiveShellRequest(first.path), first);
  assert.deepEqual(resolveInteractiveShellRequest(undefined), first);
  assert.deepEqual(resolveInteractiveShellRequest(''), first);
  assert.deepEqual(resolveInteractiveShellRequest('   '), first);
});

test('resolveInteractiveShellRequest resolves a bare name from the discovered list', () => {
  const shells = listDiscoveredShells();
  const target = shells.find((shell) => shell.name.includes('.')) ?? shells[0];
  const bareName = IS_WINDOWS ? target.name : path.basename(target.path);

  assert.deepEqual(resolveInteractiveShellRequest(bareName), target);
});

test('resolveInteractiveShellRequest refuses anything outside the discovered list', () => {
  // The request comes from the browser, so it must never become an arbitrary
  // command to execute.
  assert.equal(resolveInteractiveShellRequest('/tmp/evil-payload'), null);
  assert.equal(resolveInteractiveShellRequest('definitely-not-a-shell'), null);
  assert.equal(resolveInteractiveShellRequest('/bin/../bin/sh'), null);
  assert.equal(resolveInteractiveShellRequest('/bin/sh; rm -rf /'), null);
});

test('windows discovery probes PATH in candidate order and falls back to powershell.exe', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'shell-disc-'));
  try {
    const fakePowershell = path.join(dir, 'powershell.exe');
    fs.writeFileSync(fakePowershell, '');
    const env = { PATH: dir };

    const shells = listDiscoveredShells('win32', env);
    assert.deepEqual(shells, [{ path: fakePowershell, name: 'powershell.exe' }]);
    assert.deepEqual(resolveInteractiveShellRequest('powershell.exe', 'win32', env), shells[0]);
    // Bare names match case-insensitively on Windows.
    assert.deepEqual(resolveInteractiveShellRequest('POWERSHELL.EXE', 'win32', env), shells[0]);

    const nothingFound = listDiscoveredShells('win32', { PATH: path.join(dir, 'missing') });
    assert.deepEqual(nothingFound, [{ path: 'powershell.exe', name: 'powershell.exe' }]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('the discovery route answers GET / with the discovered shell list', async () => {
  const app = express();
  app.use('/', createShellDiscoveryRouter());
  const server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const url = `http://127.0.0.1:${address.port}/`;

  try {
    const response = await fetch(url);
    assert.equal(response.status, 200);
    const body = await response.json() as { success: boolean; shells: Array<{ path: string; name: string }> };
    assert.equal(body.success, true);
    assert.deepEqual(body.shells, listDiscoveredShells());
  } finally {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  }
});
