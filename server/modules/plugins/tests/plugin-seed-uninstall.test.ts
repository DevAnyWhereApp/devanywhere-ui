// This file runs the registry in its own test process so that DEVANYWHERE_HOME
// can be set BEFORE plugin-registry.service.js is first imported: the module
// computes its plugins directory and plugins.json path once at import time, so
// a statically imported copy would be pinned to the developer's real home.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

test('uninstallPlugin records a userUninstalled marker instead of forgetting the plugin', async () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-plugin-uninstall-'));
  process.env.DEVANYWHERE_HOME = home;

  const registry = await import('../plugin-registry.service.js');
  const pluginsDir = registry.getPluginsDir();
  assert.equal(pluginsDir, path.join(home, 'plugins'));

  fs.mkdirSync(path.join(pluginsDir, 'demo-plugin'), { recursive: true });
  fs.writeFileSync(
    path.join(pluginsDir, 'demo-plugin', 'manifest.json'),
    JSON.stringify({ name: 'demo', displayName: 'Demo', entry: 'index.js' }),
  );

  await registry.uninstallPlugin('demo');

  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin')), false, 'plugin directory must be removed');
  const config = JSON.parse(fs.readFileSync(path.join(home, 'plugins.json'), 'utf-8'));
  assert.deepEqual(config, { demo: { userUninstalled: true } });
});
