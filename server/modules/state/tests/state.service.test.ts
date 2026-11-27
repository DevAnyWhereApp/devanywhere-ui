import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ensureStateRoot, readStateSchemaVersion, STATE_SCHEMA_VERSION } from '../index.js';

function createRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dva-state-'));
}

function writeBadge(root: string, schemaVersion: unknown): void {
  fs.writeFileSync(
    path.join(root, 'version.json'),
    JSON.stringify({ schemaVersion, writtenBy: '9.9.9' }),
    'utf8',
  );
}

test('a missing root is initialised with the current schema version', () => {
  const parent = createRoot();
  const root = path.join(parent, 'fresh');

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'initialised');
  assert.equal(readStateSchemaVersion(root), STATE_SCHEMA_VERSION);
  assert.equal(JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8')).writtenBy, '3.37.3');
});

test('an empty existing root is initialised, not reset', () => {
  const root = createRoot();

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'initialised');
});

test('a matching badge is left alone', () => {
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'the user database');
  writeBadge(root, STATE_SCHEMA_VERSION);

  const decision = ensureStateRoot({ root, writtenBy: '3.38.0' });

  assert.equal(decision.status, 'ok');
  assert.equal(fs.readFileSync(path.join(root, 'auth.db'), 'utf8'), 'the user database');
});

test('a newer badge is refused and the state is left untouched', () => {
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'newer state');
  writeBadge(root, STATE_SCHEMA_VERSION + 1);

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'refused-newer');
  assert.equal(fs.readFileSync(path.join(root, 'auth.db'), 'utf8'), 'newer state');
});

test('an older generation root is reset, not migrated', () => {
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'v2 data');
  fs.mkdirSync(path.join(root, 'v2', 'components'), { recursive: true });
  fs.writeFileSync(path.join(root, 'local-server.json'), '{"port":3002}');

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'reset');
  assert.equal(fs.existsSync(path.join(root, 'auth.db')), false);
  assert.equal(fs.existsSync(path.join(root, 'v2')), false);
  assert.equal(fs.existsSync(path.join(root, 'local-server.json')), false);
  assert.equal(readStateSchemaVersion(root), STATE_SCHEMA_VERSION);
});

test('an older numeric badge is reset too, because the stack never migrates', () => {
  const root = createRoot();
  writeBadge(root, STATE_SCHEMA_VERSION - 1);
  fs.writeFileSync(path.join(root, 'auth.db'), 'previous generation');

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'reset');
  assert.equal(fs.existsSync(path.join(root, 'auth.db')), false);
});

test('a root carrying only installer-owned entries is initialised, not refused', () => {
  // The `devanywhere` CLI install creates bin/, logs/ and runtime/ inside
  // ~/.devanywhere before the component ever boots, so a clean machine's first
  // boot sees a non-empty root with no state markers. That root is ours.
  const root = createRoot();
  fs.mkdirSync(path.join(root, 'bin'));
  fs.mkdirSync(path.join(root, 'logs'));
  fs.mkdirSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64', 'bin'), { recursive: true });
  fs.writeFileSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64', 'bin', 'node'), 'the runtime');

  const decision = ensureStateRoot({ root, writtenBy: '3.38.0' });

  assert.equal(decision.status, 'initialised');
  assert.equal(readStateSchemaVersion(root), STATE_SCHEMA_VERSION);
  assert.equal(
    fs.readFileSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64', 'bin', 'node'), 'utf8'),
    'the runtime',
  );
});

test('installer assets alongside a stranger\'s file still refuse the root', () => {
  // The allowance is a subset rule, not a marker: anything beyond the known
  // installer entries means the directory cannot be claimed sight-unseen.
  const root = createRoot();
  fs.mkdirSync(path.join(root, 'bin'));
  fs.mkdirSync(path.join(root, 'logs'));
  fs.mkdirSync(path.join(root, 'runtime'));
  fs.writeFileSync(path.join(root, 'taxes.pdf'), 'not ours');

  const decision = ensureStateRoot({ root, writtenBy: '3.38.0' });

  assert.equal(decision.status, 'refused-unknown');
  assert.equal(fs.readFileSync(path.join(root, 'taxes.pdf'), 'utf8'), 'not ours');
  assert.equal(fs.existsSync(path.join(root, 'version.json')), false);
});

test('a reset clears state but leaves installer-owned entries alone', () => {
  // bin/ logs/ runtime/ are the installer's assets, not state: clearing them
  // alongside a legacy root would delete the launcher and the Node runtime out
  // from under the install that is performing the reset.
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'v2 data');
  fs.mkdirSync(path.join(root, 'v2', 'components'), { recursive: true });
  fs.mkdirSync(path.join(root, 'bin'));
  fs.mkdirSync(path.join(root, 'logs'));
  fs.writeFileSync(path.join(root, 'logs', 'workbench.log'), 'install log');
  fs.mkdirSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64'), { recursive: true });

  const decision = ensureStateRoot({ root, writtenBy: '3.38.0' });

  assert.equal(decision.status, 'reset');
  assert.equal(fs.existsSync(path.join(root, 'auth.db')), false);
  assert.equal(fs.existsSync(path.join(root, 'v2')), false);
  assert.deepEqual(fs.readdirSync(root).sort(), ['bin', 'logs', 'runtime', 'version.json']);
  assert.equal(fs.readFileSync(path.join(root, 'logs', 'workbench.log'), 'utf8'), 'install log');
  assert.equal(readStateSchemaVersion(root), STATE_SCHEMA_VERSION);
});

test('a non-empty directory that is not a DevAnyWhere root is refused, never wiped', () => {
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'taxes.pdf'), 'not ours');

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'refused-unknown');
  assert.equal(fs.readFileSync(path.join(root, 'taxes.pdf'), 'utf8'), 'not ours');
});

test('an unreadable badge on an owned root counts as legacy and is reset', () => {
  const root = createRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'v2 data');
  fs.writeFileSync(path.join(root, 'version.json'), '{ this is not json', 'utf8');

  const decision = ensureStateRoot({ root, writtenBy: '3.37.3' });

  assert.equal(decision.status, 'reset');
  assert.equal(readStateSchemaVersion(root), STATE_SCHEMA_VERSION);
});
