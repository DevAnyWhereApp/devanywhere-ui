import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { seedBundledPlugin, seedBundledPlugins } from '../plugin-seed.service.js';
import { validateManifest } from '../plugin-registry.service.js';

/** Payload manifest shared by the fixture builders; satisfies validateManifest. */
const MANIFEST = { name: 'demo', displayName: 'Demo', entry: 'dist/index.js', version: '1.0.0' };

function makeTempDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dva-plugin-seed-'));
}

/** Writes a plugin payload (manifest + one dist file) under `root/<dirName>`. */
function makePayload(root: string, dirName: string, manifest: unknown = MANIFEST): string {
  const payloadDir = path.join(root, dirName);
  fs.mkdirSync(path.join(payloadDir, 'dist'), { recursive: true });
  fs.writeFileSync(path.join(payloadDir, 'manifest.json'), JSON.stringify(manifest));
  fs.writeFileSync(path.join(payloadDir, 'dist', 'index.js'), 'export default {};\n');
  fs.writeFileSync(path.join(payloadDir, 'icon.svg'), '<svg/>');
  return payloadDir;
}

function readConfigFile(pluginsDir: string): Record<string, unknown> {
  const configPath = path.join(path.dirname(pluginsDir), 'plugins.json');
  if (!fs.existsSync(configPath)) return {};
  return JSON.parse(fs.readFileSync(configPath, 'utf-8'));
}

test('seeds a valid payload into an empty plugins directory', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), { pluginsDir });

  assert.deepEqual(outcome, { name: 'demo', action: 'seeded' });
  const seededManifest = JSON.parse(fs.readFileSync(path.join(pluginsDir, 'demo-plugin', 'manifest.json'), 'utf-8'));
  assert.equal(seededManifest.name, 'demo');
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin', 'dist', 'index.js')), true);
  // No staging residue left behind
  assert.deepEqual(fs.readdirSync(pluginsDir).filter((entry) => entry.startsWith('.tmp-')), []);
});

test('is idempotent: an existing install is never re-copied or overwritten', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');
  seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), { pluginsDir });

  // Mutate the installed copy to prove the second seed does not overwrite it.
  const installedFile = path.join(pluginsDir, 'demo-plugin', 'dist', 'index.js');
  fs.writeFileSync(installedFile, '// locally modified\n');
  makePayload(bundledRoot, 'demo-plugin'); // refresh the payload content

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), { pluginsDir });

  assert.deepEqual(outcome, { name: 'demo', action: 'already-installed' });
  assert.equal(fs.readFileSync(installedFile, 'utf-8'), '// locally modified\n');
});

test('is idempotent by manifest NAME even when installed under a different directory', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');
  // The same plugin, git-cloned under its repo name instead of the bundle's dir name.
  makePayload(pluginsDir, 'cloudcli-plugin-starter');

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), { pluginsDir });

  assert.deepEqual(outcome, { name: 'demo', action: 'already-installed' });
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin')), false);
});

test('a userUninstalled marker prevents resurrection', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), {
    pluginsDir,
    readConfig: () => ({ demo: { userUninstalled: true } }),
    saveConfig: () => undefined,
  });

  assert.deepEqual(outcome, { name: 'demo', action: 'user-uninstalled' });
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin')), false);
});

test('a payload with an invalid manifest is never copied', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'broken', { displayName: 'No name field' });

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'broken'), { pluginsDir });

  assert.equal(outcome.action, 'invalid-bundle');
  assert.equal(fs.existsSync(path.join(pluginsDir, 'broken')), false);
});

test('a leftover directory without a valid manifest is never overwritten', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');
  fs.mkdirSync(path.join(pluginsDir, 'demo-plugin'), { recursive: true });
  fs.writeFileSync(path.join(pluginsDir, 'demo-plugin', 'corrupt.json'), '{');

  const outcome = seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), { pluginsDir });

  assert.equal(outcome.action, 'already-installed');
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin', 'corrupt.json')), true);
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin', 'manifest.json')), false);
});

test('the orchestrator seeds every payload and skips non-payload directories', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');
  makePayload(bundledRoot, 'other-plugin', { name: 'other', displayName: 'Other', entry: 'dist/index.js' });
  fs.mkdirSync(path.join(bundledRoot, 'not-a-plugin'), { recursive: true });
  fs.writeFileSync(path.join(bundledRoot, 'not-a-plugin', 'README.md'), 'no manifest here');

  const outcomes = seedBundledPlugins(bundledRoot, { pluginsDir });

  assert.deepEqual(outcomes.map((o) => [o.name, o.action]), [
    ['demo', 'seeded'],
    ['other', 'seeded'],
  ]);
  assert.equal(fs.existsSync(path.join(pluginsDir, 'demo-plugin', 'manifest.json')), true);
  assert.equal(fs.existsSync(path.join(pluginsDir, 'other-plugin', 'manifest.json')), true);
  assert.equal(fs.existsSync(path.join(pluginsDir, 'not-a-plugin')), false);
});

test('the orchestrator returns an empty list and logs when the bundled root is missing', () => {
  const logs: string[] = [];
  const outcomes = seedBundledPlugins('/nonexistent/bundled-plugins', {
    pluginsDir: makeTempDir(),
    log: (message) => logs.push(message),
  });

  assert.deepEqual(outcomes, []);
  assert.equal(logs.length, 1);
  assert.match(logs[0]!, /No bundled plugin payload/);
});

test('the real vendored project-stats payload is valid and seeds cleanly', () => {
  const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../..');
  const payloadDir = path.join(repoRoot, 'bundled-plugins', 'project-stats');

  // The shipped payload must satisfy the registry's manifest contract and carry
  // the files the manifest points at — a payload that fails here installs
  // cleanly and then breaks, which is the NO-7 failure mode.
  const manifest = JSON.parse(fs.readFileSync(path.join(payloadDir, 'manifest.json'), 'utf-8'));
  assert.equal(validateManifest(manifest).valid, true);
  assert.equal(fs.existsSync(path.join(payloadDir, (manifest as { entry: string }).entry)), true);
  assert.equal(fs.existsSync(path.join(payloadDir, (manifest as { server: string }).server)), true);
  assert.equal(fs.existsSync(path.join(payloadDir, 'icon.svg')), true);
  assert.equal(fs.existsSync(path.join(payloadDir, 'LICENSE')), true);

  const pluginsDir = makeTempDir();
  const outcome = seedBundledPlugin(payloadDir, { pluginsDir });
  assert.deepEqual(outcome, { name: 'project-stats', action: 'seeded' });
  const seeded = JSON.parse(fs.readFileSync(path.join(pluginsDir, 'project-stats', 'manifest.json'), 'utf-8'));
  assert.equal(seeded.name, 'project-stats');
});

test('seeding never writes to plugins.json', () => {
  const bundledRoot = makeTempDir();
  const pluginsDir = makeTempDir();
  makePayload(bundledRoot, 'demo-plugin');
  let saveCalls = 0;

  seedBundledPlugin(path.join(bundledRoot, 'demo-plugin'), {
    pluginsDir,
    readConfig: () => ({}),
    saveConfig: () => { saveCalls += 1; },
  });

  assert.equal(saveCalls, 0);
  assert.deepEqual(readConfigFile(pluginsDir), {});
});
