import assert from 'node:assert/strict';
import { spawn, type ChildProcess } from 'node:child_process';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

/**
 * End-to-end coverage for the host↔component environment contract
 * (docs/env-contract.md): the facts a desktop host reads back out of a running
 * component.
 *
 * The two carriers asserted here — the `/health` payload and the
 * `local-server.json` marker — are produced inside the server bootstrap, which
 * starts listening when it is imported and exports nothing. Nothing smaller
 * than a real boot can observe them, so these tests spawn the real entry point
 * with an environment shaped like the host's, then read the answers back over
 * HTTP and from disk.
 *
 * `resolveInstallMode()`'s value space is unit-tested in install-mode.test.ts
 * and the ticket rules in the auth module's tests; this file pins the wiring
 * that carries a host declaration into a fact the host can read.
 */

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const applicationRoot = path.resolve(testDirectory, '..', '..', '..');
const tsxCliPath = path.join(applicationRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverTsconfigPath = path.join(applicationRoot, 'server', 'tsconfig.json');
const entryPointPath = path.join(applicationRoot, 'server', 'index.ts');
const READY_TIMEOUT_MS = 60_000;

/**
 * Names this harness owns. Anything the caller does not declare is deleted from
 * the child environment, so a developer's exported `DEVANYWHERE_HOME` or a real
 * `DATABASE_PATH` cannot leak into a case that asserts what happens when the
 * host declares nothing — and so no boot of this test can write to a real
 * install's state.
 */
const HARNESS_OWNED_VARIABLES = [
  'DEVANYWHERE_HOME',
  'DEVANYWHERE_INSTALL_MODE',
  'DVA_COMPONENT_HOST',
  'DVA_NO_UPDATE_CHECK',
  'DVA_AUTO_LOGIN_TOKEN',
  'SERVER_PORT',
  'PORT',
  'HOST',
  'DATABASE_PATH',
];

type RunningServer = {
  baseUrl: string;
  stop: () => Promise<void>;
  output: () => string;
};

/**
 * Reserves a port by binding and immediately releasing it. The kernel could
 * hand the same port to somebody else in the gap, but binding a fixed port
 * instead would collide with a real component on a developer's machine and
 * take it over rather than fail loudly.
 */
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

async function startServer(environment: Record<string, string>, port: number): Promise<RunningServer> {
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

  const output = (): string => chunks.join('');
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
    child.removeAllListeners('exit');
  };

  const baseUrl = `http://127.0.0.1:${port}`;
  const startedAt = Date.now();
  for (;;) {
    if (exited !== null) {
      throw new Error(`the component exited with code ${exited} before answering /health:\n${output()}`);
    }
    try {
      const response = await fetch(`${baseUrl}/health`, { signal: AbortSignal.timeout(2_000) });
      if (response.ok) {
        return { baseUrl, stop, output };
      }
    } catch {
      // Not listening yet: the bootstrap loads .env, creates the database and
      // applies migrations before it binds.
    }
    if (Date.now() - startedAt > READY_TIMEOUT_MS) {
      await stop();
      throw new Error(`the component did not answer /health within ${READY_TIMEOUT_MS}ms:\n${output()}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
}

/**
 * Runs one boot inside a throwaway `HOME` and tears the whole thing down
 * afterwards. The declaration factory receives that home because the host's
 * `DEVANYWHERE_HOME` is derived from it.
 */
async function withBootedServer(
  port: number,
  declare: (home: string) => Record<string, string>,
  run: (server: RunningServer, home: string) => Promise<void>,
): Promise<void> {
  const home = await mkdtemp(path.join(os.tmpdir(), 'devanywhere-contract-'));
  try {
    const server = await startServer({ HOME: home, ...declare(home) }, port);
    try {
      await run(server, home);
    } finally {
      await server.stop();
    }
  } finally {
    await rm(home, { recursive: true, force: true });
  }
}

test('a host-declared component reports its install mode, port, and home to the host', { timeout: 120_000 }, async () => {
  const port = await reserveFreePort();
  const ticket = 'contract-ticket-0123456789';

  await withBootedServer(port, (home) => ({
    DEVANYWHERE_HOME: path.join(home, 'config'),
    DEVANYWHERE_INSTALL_MODE: 'component',
    DVA_COMPONENT_HOST: '1',
    DVA_NO_UPDATE_CHECK: '1',
    DVA_AUTO_LOGIN_TOKEN: ticket,
    SERVER_PORT: String(port),
    HOST: '127.0.0.1',
  }), async (server, home) => {
    const health = await (await fetch(`${server.baseUrl}/health`)).json() as Record<string, unknown>;
    assert.equal(health.status, 'ok');
    // The host declared `component`; the component must say `component`
    // instead of its historical `npm` default.
    assert.equal(health.installMode, 'component');
    assert.equal(typeof health.version, 'string');

    const marker = JSON.parse(await readFile(path.join(home, 'config', 'local-server.json'), 'utf8'));
    assert.equal(marker.installMode, 'component');
    // Reaching the server on this port at all means the bootstrap read
    // SERVER_PORT rather than falling back to 3001; the marker records the
    // same value the host polls.
    assert.equal(marker.port, port);
    assert.equal(marker.host, '127.0.0.1');
    assert.equal(marker.url, `http://localhost:${port}`);

    // The redirection is real: nothing was written to the historical root.
    await assert.rejects(readFile(path.join(home, '.devanywhere', 'local-server.json'), 'utf8'));

    const registration = await fetch(`${server.baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ username: 'contract-user', password: 'contract-password' }),
    });
    assert.equal(registration.status, 200);

    const accepted = await fetch(`${server.baseUrl}/api/auth/auto?ticket=${encodeURIComponent(ticket)}`);
    assert.equal(accepted.status, 200);
    assert.match(accepted.headers.get('content-type') ?? '', /html/);
    assert.match(await accepted.text(), /auth-token/);

    // The negative half is what makes the assertion above mean anything: with
    // DVA_AUTO_LOGIN_TOKEN unread, a wrong ticket and the right one are both
    // 403, so only the pair of answers proves the environment variable is the
    // thing being compared.
    const refused = await fetch(`${server.baseUrl}/api/auth/auto?ticket=not-the-ticket`);
    assert.equal(refused.status, 403);
  });
});

test('an undeclared component keeps the historical install mode and binds loopback', { timeout: 120_000 }, async () => {
  const port = await reserveFreePort();

  await withBootedServer(port, () => ({
    // SERVER_PORT is declared even here: it decides which socket this test
    // talks to, not what the default is. Leaving it undeclared would bind
    // port 3001 and, on a machine already running a component, contend with
    // it instead of failing.
    SERVER_PORT: String(port),
  }), async (server, home) => {
    const health = await (await fetch(`${server.baseUrl}/health`)).json() as Record<string, unknown>;
    assert.equal(health.installMode, 'npm');

    const marker = JSON.parse(
      await readFile(path.join(home, '.devanywhere', 'local-server.json'), 'utf8'),
    );
    assert.equal(marker.installMode, 'npm');
    // HOST is genuinely undeclared in this boot, so this is the default: since
    // the 2026-11-05 owner ruling it is loopback, not the historical 0.0.0.0.
    // The host keeps injecting loopback explicitly rather than relying on the
    // component default (docs/env-contract.md, `SERVER_PORT` and `HOST`).
    assert.equal(marker.host, '127.0.0.1');
    assert.equal(marker.url, `http://localhost:${port}`);
  });
});
