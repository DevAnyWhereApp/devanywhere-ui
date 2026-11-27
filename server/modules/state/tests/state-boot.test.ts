import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * Pins the state-root rules *through a real boot* (docs/version-lifecycle.md).
 *
 * The unit tests next door cover the decision function; these two cover the
 * property the decision depends on and that no unit test can see: nothing may
 * open the database before the check runs. Before this was enforced, three
 * modules took a connection at import time, so a pre-v3.37.3 root created
 * `auth.db` under the check's feet (turning "initialise" into "reset") and a
 * legacy database killed the process during import with SQLITE_NOTADB instead of
 * being cleared. A boot is the only witness for ordering, so a boot is what this
 * file runs.
 */

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const applicationRoot = path.resolve(testDirectory, '..', '..', '..', '..');
const tsxCliPath = path.join(applicationRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverTsconfigPath = path.join(applicationRoot, 'server', 'tsconfig.json');
const entryPointPath = path.join(applicationRoot, 'server', 'index.ts');
const READY_TIMEOUT_MS = 60_000;

/** Names this harness sets itself; anything else is scrubbed from the child. */
const HARNESS_OWNED_VARIABLES = [
  'DEVANYWHERE_HOME',
  'DEVANYWHERE_INSTALL_MODE',
  'DEVANYWHERE_INSTANCE_REGISTRY',
  'DVA_COMPONENT_HOST',
  'DVA_AUTO_LOGIN_TOKEN',
  'SERVER_PORT',
  'PORT',
  'HOST',
  'DATABASE_PATH',
];

type Boot = {
  output: () => string;
  exitCode: () => number | null;
  stop: () => Promise<void>;
  waitForExit: (timeoutMs: number) => Promise<number | null>;
};

async function reserveFreePort(): Promise<number> {
  const probe = net.createServer();
  await new Promise<void>((resolve, reject) => {
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', resolve);
  });
  const address = probe.address();
  assert.ok(address && typeof address === 'object', 'the port probe must be listening');
  const { port } = address;
  await new Promise<void>((resolve) => probe.close(() => resolve()));
  return port;
}

function bootServer(stateRoot: string, port: number): Boot {
  const childEnvironment: NodeJS.ProcessEnv = { ...process.env, DEVANYWHERE_HOME: stateRoot, DEVANYWHERE_INSTANCE_REGISTRY: path.join(stateRoot, 'instance-registry.json'), SERVER_PORT: String(port), HOST: '127.0.0.1' };
  for (const name of HARNESS_OWNED_VARIABLES) {
    if (!['DEVANYWHERE_HOME', 'DEVANYWHERE_INSTANCE_REGISTRY', 'SERVER_PORT', 'HOST'].includes(name)) delete childEnvironment[name];
  }

  const chunks: string[] = [];
  const child: ChildProcess = spawn(
    process.execPath,
    [tsxCliPath, '--tsconfig', serverTsconfigPath, entryPointPath],
    { cwd: applicationRoot, env: childEnvironment, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true },
  );
  child.stdout?.setEncoding('utf8');
  child.stderr?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => chunks.push(chunk));
  child.stderr?.on('data', (chunk: string) => chunks.push(chunk));

  let exitCode: number | null = null;
  child.once('exit', (code) => {
    exitCode = code ?? 0;
  });

  return {
    output: () => chunks.join(''),
    exitCode: () => exitCode,
    stop: async () => {
      if (exitCode === null) {
        child.kill('SIGTERM');
        await new Promise<void>((resolve) => {
          const deadline = setTimeout(() => {
            child.kill('SIGKILL');
            resolve();
          }, 5_000);
          child.once('exit', () => {
            clearTimeout(deadline);
            resolve();
          });
        });
      }
      child.removeAllListeners('exit');
    },
    waitForExit: async (timeoutMs: number) => {
      const startedAt = Date.now();
      while (exitCode === null && Date.now() - startedAt < timeoutMs) {
        await new Promise((resolve) => setTimeout(resolve, 200));
      }
      return exitCode;
    },
  };
}

async function waitForHealth(baseUrl: string, boot: Boot): Promise<boolean> {
  const startedAt = Date.now();
  for (;;) {
    if (boot.exitCode() !== null) return false;
    try {
      const response = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) return true;
    } catch {
      // Still booting: .env, state check, database and migrations come first.
    }
    if (Date.now() - startedAt > READY_TIMEOUT_MS) {
      throw new Error(`the component did not answer /health within ${READY_TIMEOUT_MS}ms:\n${boot.output()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

function createStateRoot(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'dva-state-boot-'));
}

test('a pre-v3.37.3 root is cleared and the component boots on fresh state', async () => {
  const root = createStateRoot();
  fs.writeFileSync(path.join(root, 'auth.db'), 'not a database at all');
  fs.mkdirSync(path.join(root, 'v2', 'components'), { recursive: true });
  fs.writeFileSync(path.join(root, 'local-server.json'), '{"pid":774,"port":3002}');
  const port = await reserveFreePort();
  const boot = bootServer(root, port);

  try {
    const healthy = await waitForHealth(`http://127.0.0.1:${port}`, boot);
    assert.ok(healthy, `the component should have booted on a cleared root:\n${boot.output()}`);
    assert.match(boot.output(), /Cleared local state/);

    const badge = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
    assert.equal(badge.schemaVersion, 1);
    assert.equal(fs.existsSync(path.join(root, 'v2')), false);
    assert.equal(fs.readFileSync(path.join(root, 'auth.db')).subarray(0, 15).toString(), 'SQLite format 3');
  } finally {
    await boot.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a fresh installer root (bin/logs/runtime, no state) boots instead of being refused', async () => {
  // The clean-machine first boot: the `devanywhere` CLI install creates bin/,
  // logs/ and runtime/ inside ~/.devanywhere before the component runs, and the
  // boot must recognise that shape as a fresh install rather than refusing it.
  const root = createStateRoot();
  fs.mkdirSync(path.join(root, 'bin'));
  fs.mkdirSync(path.join(root, 'logs'));
  fs.mkdirSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64'), { recursive: true });
  const port = await reserveFreePort();
  const boot = bootServer(root, port);

  try {
    const healthy = await waitForHealth(`http://127.0.0.1:${port}`, boot);
    assert.ok(healthy, `the component should have booted on an installer's fresh root:\n${boot.output()}`);
    assert.match(boot.output(), /Local state initialised/);

    const badge = JSON.parse(fs.readFileSync(path.join(root, 'version.json'), 'utf8'));
    assert.equal(badge.schemaVersion, 1);
    for (const entry of ['bin', 'logs', 'runtime']) {
      assert.equal(fs.statSync(path.join(root, entry)).isDirectory(), true, `${entry}/ must survive the boot`);
    }
    assert.equal(fs.existsSync(path.join(root, 'runtime', 'node-v24.22.1-darwin-arm64')), true);
  } finally {
    await boot.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
});

test('a directory that is not a DevAnyWhere state root stops the boot instead of being wiped', async () => {
  const root = createStateRoot();
  fs.writeFileSync(path.join(root, 'taxes.pdf'), 'not ours');
  const port = await reserveFreePort();
  const boot = bootServer(root, port);

  try {
    const code = await boot.waitForExit(READY_TIMEOUT_MS);
    assert.notEqual(code, 0, `the boot must fail loudly:\n${boot.output()}`);
    assert.match(boot.output(), /Refusing to use/);
    assert.equal(fs.readFileSync(path.join(root, 'taxes.pdf'), 'utf8'), 'not ours');
    assert.equal(fs.existsSync(path.join(root, 'version.json')), false);
  } finally {
    await boot.stop();
    fs.rmSync(root, { recursive: true, force: true });
  }
});
