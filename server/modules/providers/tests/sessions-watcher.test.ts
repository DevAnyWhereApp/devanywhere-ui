import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import chokidar from 'chokidar';

// Each provider synchronizer resolves `os.homedir()` when the registry module is
// first imported, and sessions-watcher.service.ts pulls that registry in through
// the synchronizer service, so HOME has to point at an empty fixture home
// *before* that import runs. The matcher under test is pure, but the import is not.
const fixtureHome = await mkdtemp(path.join(os.tmpdir(), 'sessions-watcher-home-'));
const previousHome = process.env.HOME;
const previousUserProfile = process.env.USERPROFILE;
process.env.HOME = fixtureHome;
process.env.USERPROFILE = fixtureHome;

process.on('exit', () => {
  if (previousHome === undefined) {
    delete process.env.HOME;
  } else {
    process.env.HOME = previousHome;
  }
  if (previousUserProfile === undefined) {
    delete process.env.USERPROFILE;
  } else {
    process.env.USERPROFILE = previousUserProfile;
  }
});

const { createWatcherIgnoredMatcher } = await import(
  '@/modules/providers/services/sessions-watcher.service.js'
);

test('the ignored matcher skips build output, VCS data, subagents and tool results', () => {
  const root = path.join(os.tmpdir(), 'watch-root');
  const isIgnored = createWatcherIgnoredMatcher(root);

  assert.equal(isIgnored(path.join(root, '-home-me-app', 'abc.jsonl')), false);
  assert.equal(isIgnored(path.join(root, '-home-me-app', 'abc', 'subagents', 'agent-1.jsonl')), true);
  assert.equal(isIgnored(path.join(root, '-home-me-app', 'abc', 'tool-results', 'out.txt')), true);
  assert.equal(isIgnored(path.join(root, 'pkg', 'node_modules', 'dep', 'index.js')), true);
  assert.equal(isIgnored(path.join(root, 'repo', '.git', 'HEAD')), true);
  assert.equal(isIgnored(path.join(root, '-home-me-app', 'abc.jsonl.tmp')), true);
  assert.equal(isIgnored(path.join(root, '-home-me-app', '.DS_Store')), true);
});

test('the ignored matcher never looks above its own root', () => {
  // A home directory under /build or /dist must not hide a whole provider.
  const root = path.join(os.tmpdir(), 'build', 'home', '.claude', 'projects');
  const isIgnored = createWatcherIgnoredMatcher(root);

  assert.equal(isIgnored(root), false);
  assert.equal(isIgnored(path.join(root, '-home-me-app', 'abc.jsonl')), false);
  // Paths outside the root are never judged, whatever their names.
  assert.equal(isIgnored(path.join(root, '..', 'node_modules', 'x.js')), false);
});

test('a child whose name starts with two dots is still inside the root', () => {
  const root = path.join(os.tmpdir(), 'watch-root');
  const isIgnored = createWatcherIgnoredMatcher(root);

  assert.equal(isIgnored(path.join(root, '..archive', 'node_modules', 'x.js')), true);
  assert.equal(isIgnored(path.join(root, '..archive', 'abc.jsonl')), false);
});

test('chokidar reports only session files through the matcher', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'sessions-watcher-'));
  const files = [
    path.join('-home-me-app', 'abc.jsonl'),
    path.join('-home-me-app', 'abc', 'subagents', 'agent-1.jsonl'),
    path.join('-home-me-app', 'abc', 'tool-results', 'out.txt'),
    path.join('pkg', 'node_modules', 'dep', 'index.js'),
  ];
  for (const file of files) {
    await mkdir(path.dirname(path.join(root, file)), { recursive: true });
    await writeFile(path.join(root, file), '{}\n');
  }

  const watcher = chokidar.watch(root, {
    ignored: createWatcherIgnoredMatcher(root),
    ignoreInitial: false,
    persistent: true,
  });
  const added: string[] = [];
  watcher.on('add', (filePath: string) => {
    added.push(path.relative(root, filePath));
  });

  try {
    await new Promise<void>((resolve, reject) => {
      watcher.once('ready', () => resolve());
      watcher.once('error', reject);
    });
    assert.deepEqual(added, [path.join('-home-me-app', 'abc.jsonl')]);
  } finally {
    await watcher.close();
    await rm(root, { recursive: true, force: true });
  }
});

// The zcode integration pins its own target-file rule: the shared session
// store is db.sqlite, and its -wal/-shm siblings must never trigger a sync.
const { isWatcherTargetFile } = await import(
  '@/modules/providers/services/sessions-watcher.service.js'
);

test('zcode watcher events fire only for the session database, not its sqlite siblings', () => {
  const dbDir = path.join(os.homedir(), '.zcode', 'cli', 'db');

  assert.equal(isWatcherTargetFile('zcode', path.join(dbDir, 'db.sqlite')), true);
  assert.equal(isWatcherTargetFile('zcode', path.join(dbDir, 'db.sqlite-wal')), false);
  assert.equal(isWatcherTargetFile('zcode', path.join(dbDir, 'db.sqlite-shm')), false);
  assert.equal(isWatcherTargetFile('zcode', path.join(dbDir, 'config.json')), false);
  // The other providers keep their own rules.
  assert.equal(isWatcherTargetFile('opencode', path.join(dbDir, 'opencode.db')), true);
  assert.equal(isWatcherTargetFile('claude', path.join(dbDir, 'abc.jsonl')), true);
});

// The watch root must be the same path the readers open: the
// ZCODE_SESSION_DB_PATH override redirects getZcodeDatabasePath(), so it has to
// redirect the watcher too. Derivation happens at watcher start (inside
// resolveProviderWatchPaths), not at module load, so an override set in-process
// before initializeSessionsWatcher still takes effect.
const { resolveProviderWatchPaths } = await import(
  '@/modules/providers/services/sessions-watcher.service.js'
);

test('the zcode watch root derives from the ZCODE_SESSION_DB_PATH override', async () => {
  const overrideHome = await mkdtemp(path.join(os.tmpdir(), 'zcode-db-override-'));
  const overrideDbPath = path.join(overrideHome, 'nested', 'db.sqlite');
  const previousOverride = process.env.ZCODE_SESSION_DB_PATH;

  try {
    process.env.ZCODE_SESSION_DB_PATH = overrideDbPath;

    const zcode = resolveProviderWatchPaths().find(({ provider }) => provider === 'zcode');
    assert.ok(zcode, 'zcode watch path resolved');
    assert.equal(zcode.rootPath, path.dirname(overrideDbPath));
    // The other providers are unaffected by the zcode override.
    const claude = resolveProviderWatchPaths().find(({ provider }) => provider === 'claude');
    assert.ok(claude, 'claude watch path resolved');
    assert.equal(claude.rootPath, path.join(os.homedir(), '.claude', 'projects'));
  } finally {
    if (previousOverride === undefined) {
      delete process.env.ZCODE_SESSION_DB_PATH;
    } else {
      process.env.ZCODE_SESSION_DB_PATH = previousOverride;
    }
    await rm(overrideHome, { recursive: true, force: true });
  }
});

test('without the override, the zcode watch root stays the CLI db directory under HOME', () => {
  assert.equal(process.env.ZCODE_SESSION_DB_PATH, undefined);

  const zcode = resolveProviderWatchPaths().find(({ provider }) => provider === 'zcode');
  assert.ok(zcode, 'zcode watch path resolved');
  assert.equal(zcode.rootPath, path.join(os.homedir(), '.zcode', 'cli', 'db'));
});
