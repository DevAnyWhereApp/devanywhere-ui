import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * End-to-end coverage for the machine-level single-instance registry
 * (docs/instance-registry.md): two boots of the real entry point sharing one
 * registry file must never both serve. A lower-precedence supervisor
 * (p2p-net) defers to a live host-supervised instance with exit code
 * EXIT_ADOPT_EXISTING (3); once the host instance is gone, the p2p-net
 * instance claims and serves.
 *
 * Like env-contract-bootstrap.test.ts, nothing smaller than a real boot can
 * observe this: the claim happens inside the server bootstrap before listen.
 */

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const applicationRoot = path.resolve(testDirectory, '..', '..', '..');
const tsxCliPath = path.join(applicationRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverTsconfigPath = path.join(applicationRoot, 'server', 'tsconfig.json');
const entryPointPath = path.join(applicationRoot, 'server', 'index.ts');

const HARNESS_OWNED_VARIABLES = [
  'DEVANYWHERE_HOME',
  'DEVANYWHERE_INSTALL_MODE',
  'DEVANYWHERE_INSTANCE_REGISTRY',
  'DVA_COMPONENT_HOST',
  'DVA_NO_UPDATE_CHECK',
  'DVA_AUTO_LOGIN_TOKEN',
  'DVA_SUPERVISOR',
  'SERVER_PORT',
  'PORT',
  'HOST',
  'DATABASE_PATH',
];

type RunningServer = {
  baseUrl: string;
  exitCode: () => number | null;
  stop: () => Promise<void>;
  output: () => string;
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

function startServer(environment: Record<string, string>, port: number): RunningServer {
  const childEnvironment: NodeJS.ProcessEnv = { ...process.env, ...environment };
  for (const name of HARNESS_OWNED_VARIABLES) {
    if (environment[name] === undefined) {
      delete childEnvironment[name];
    }
  }

  const chunks: string[] = [];
  const child: ChildProcess = spawn(
    process.execPath,
    [tsxCliPath, '--tsconfig', serverTsconfigPath, entryPointPath],
    {
      cwd: applicationRoot,
      env: childEnvironment,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: true,
    },
  );
  child.stdout?.setEncoding('utf8');
  child.stderr?.setEncoding('utf8');
  child.stdout?.on('data', (chunk: string) => chunks.push(chunk));
  child.stderr?.on('data', (chunk: string) => chunks.push(chunk));

  let exited: number | null = null;
  child.once('exit', (code) => {
    exited = code ?? 0;
  });

  const stop = async (): Promise<void> => {
    if (exited === null) {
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
  };

  return {
    baseUrl: `http://127.0.0.1:${port}`,
    exitCode: () => exited,
    stop,
    output: () => chunks.join(''),
  };
}

async function waitForHealth(baseUrl: string, timeoutMs = 20_000): Promise<Record<string, unknown>> {
  const deadline = Date.now() + timeoutMs;
  let lastError: unknown = null;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${baseUrl}/health`);
      if (response.ok) {
        return (await response.json()) as Record<string, unknown>;
      }
    } catch (error) {
      lastError = error;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`server at ${baseUrl} did not become healthy: ${String(lastError)}`);
}

async function waitForExit(server: RunningServer, timeoutMs = 20_000): Promise<number | null> {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const code = server.exitCode();
    if (code !== null) {
      return code;
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  return null;
}

test('machine-level single instance: p2p-net defers to a live host instance (exit 3), claims after it stops', async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'dva-instance-bootstrap-'));
  const registryPath = path.join(root, 'instance-registry.json');
  const hostHome = path.join(root, 'host-home');
  const cliHome = path.join(root, 'cli-home');
  const hostPort = await reserveFreePort();
  const cliPort = await reserveFreePort();

  const boot = (supervisor: 'host' | 'p2p-net', home: string, port: number): RunningServer =>
    startServer(
      {
        DEVANYWHERE_HOME: home,
        DEVANYWHERE_INSTALL_MODE: 'component',
        DEVANYWHERE_INSTANCE_REGISTRY: registryPath,
        DVA_SUPERVISOR: supervisor,
        DVA_COMPONENT_HOST: '1',
        DVA_NO_UPDATE_CHECK: '1',
        SERVER_PORT: String(port),
        HOST: '127.0.0.1',
      },
      port,
    );

  t.after(async () => {
    await rm(root, { recursive: true, force: true });
  });

  // Act 1: host instance claims the machine.
  const host = boot('host', hostHome, hostPort);
  const hostHealth = await waitForHealth(host.baseUrl);
  assert.equal(hostHealth.installMode, 'component');
  assert.equal(typeof hostHealth.instanceId, 'string', '/health must expose the instanceId the registry entries carry');

  // Act 2: a p2p-net-supervised boot must refuse to serve alongside it.
  const cli = boot('p2p-net', cliHome, cliPort);
  const cliExit = await waitForExit(cli);
  assert.equal(cliExit, 3, `second instance must exit with EXIT_ADOPT_EXISTING; output was:\n${cli.output()}`);
  assert.match(cli.output(), /\[ADOPT\]/, 'the deferring boot must print an adopt line naming the winner');
  await assert.rejects(
    fetch(cli.baseUrl + '/health'),
    /fetch failed|ECONNREFUSED/i,
    'the deferred instance must not be listening',
  );

  // The registry holds exactly the host entry.
  const entries = JSON.parse(await readFile(registryPath, 'utf8')) as Array<{ supervisor: string; port: number }>;
  assert.equal(entries.length, 1);
  assert.equal(entries[0].supervisor, 'host');
  assert.equal(entries[0].port, hostPort);

  // Act 3: once the host stops, the p2p-net boot claims and serves.
  await host.stop();
  const cliSecond = boot('p2p-net', cliHome, cliPort);
  await waitForHealth(cliSecond.baseUrl);
  await cliSecond.stop();
});
