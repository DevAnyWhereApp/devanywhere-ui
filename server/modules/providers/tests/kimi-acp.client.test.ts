import assert from 'node:assert/strict';
import { spawn, type SpawnOptions } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createKimiAcpClient } from '@/modules/providers/list/kimi/kimi-acp.client.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const FIXTURE_PATH = fileURLToPath(new URL('./fixtures/fake-kimi-acp.mjs', import.meta.url));

const AVAILABLE_FIXTURE_RUNTIME: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: FIXTURE_PATH,
  ignoredConfiguredPath: null,
  childSearchPath: '/fixture/login-shell/bin',
};

const UNAVAILABLE_KIMI: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: null,
  detail: 'Kimi Code is not installed: no kimi CLI was found on PATH (the login shell\'s PATH was checked too).',
};

type SpawnDecision = {
  file: string;
  args: string[];
  options: SpawnOptions;
};

/**
 * Wraps the real `spawn` so every client subprocess is genuinely launched
 * (behavior testing against the real fixture protocol) while the spawn
 * decision itself — file, args, cwd, env — stays observable to the test.
 */
function makeCapturingSpawn(decision: SpawnDecision) {
  return (file: string, args: string[], options: Parameters<typeof spawn>[2]) => {
    decision.file = file;
    decision.args = args;
    decision.options = options ?? {};
    return spawn(file, args, options);
  };
}

type KimiAcpExitReason = { code: number | null; signal: string | null; error?: string };

type StartedFixture = {
  client: ReturnType<typeof createKimiAcpClient>;
  decision: SpawnDecision;
  exits: KimiAcpExitReason[];
  cwd: string;
};

/**
 * Starts a client against the real fake-kimi-acp fixture subprocess, wiring an
 * exit collector so each test can drive scenarios through the client's own
 * wire API and observe both sides. `withFixtureClient` tears the child down.
 */
async function startFixtureClient(input: {
  availability?: ProviderRuntimeAvailability;
} = {}): Promise<StartedFixture> {
  const decision: SpawnDecision = { file: '', args: [], options: {} };
  const client = createKimiAcpClient({
    resolveKimiRuntime: () => input.availability ?? AVAILABLE_FIXTURE_RUNTIME,
    spawnProcess: makeCapturingSpawn(decision),
  });
  const exits: KimiAcpExitReason[] = [];
  client.exit((reason) => exits.push(reason));

  const cwd = await mkdtemp(path.join(os.tmpdir(), 'kimi-acp-test-'));
  await client.start({ cwd });

  return { client, decision, exits, cwd };
}

async function stopFixtureClient(started: StartedFixture): Promise<void> {
  started.client.kill();
  await waitFor(() => started.exits.length > 0, 'an exit event after kill()');
  await rm(started.cwd, { recursive: true, force: true });
}

const withFixtureClient = async (
  input: Parameters<typeof startFixtureClient>[0],
  fn: (started: StartedFixture) => void | Promise<void>,
): Promise<void> => {
  const started = await startFixtureClient(input);
  try {
    await fn(started);
  } finally {
    await stopFixtureClient(started);
  }
};

/** Polls a condition without guessing at fixture timing. */
async function waitFor(predicate: () => boolean, what: string, timeoutMs = 5_000): Promise<void> {
  const startedAt = Date.now();
  while (!predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

test('start() performs the ndjson initialize handshake against the real fixture and spawns the acp subcommand', async () => {
  await withFixtureClient({}, ({ decision, cwd }) => {
    // The fixture exits(78) if the client's initialize does not carry
    // protocolVersion: 1 with empty clientCapabilities, or sends anything
    // before the handshake — so start() resolving IS the handshake proof.
    assert.equal(decision.options.cwd, cwd);
    // The resolved runtime is a .mjs script launcher, so the client must run
    // it through the current node — the same plan the real npm-installed kimi
    // launcher takes.
    assert.equal(decision.file, process.execPath);
    assert.deepEqual(decision.args, [FIXTURE_PATH, 'acp']);
    // The login-shell search PATH must reach the child so the agent's own
    // subprocesses resolve the same way they would on a user machine.
    const envPathKey = Object.keys(decision.options.env ?? {}).find((key) => key.toLowerCase() === 'path') ?? 'PATH';
    assert.equal(decision.options.env?.[envPathKey], '/fixture/login-shell/bin');
  });
});

test('start() refuses with the resolver detail when kimi is not installed', async () => {
  const client = createKimiAcpClient({ resolveKimiRuntime: () => UNAVAILABLE_KIMI });

  await assert.rejects(
    client.start({ cwd: os.tmpdir() }),
    (error: Error) => {
      assert.match(error.message, /no kimi CLI was found on PATH/);
      return true;
    },
  );
});

test('request() pairs ids and resolves concurrent requests with their own results', async () => {
  await withFixtureClient({}, async ({ client }) => {
    const [first, second] = await Promise.all([
      client.request('ping', { seq: 1 }, 5_000),
      client.request('ping', { seq: 2 }, 5_000),
    ]);

    assert.deepEqual(first, { pong: true });
    assert.deepEqual(second, { pong: true });
  });
});

test('request() rejects an rpc error as an AppError carrying the agent message', async () => {
  await withFixtureClient({}, async ({ client }) => {
    await assert.rejects(
      client.request('definitely/not/a/method', {}, 5_000),
      (error: Error & { code?: string }) => {
        assert.match(error.message, /unknown method/);
        assert.equal(error.code, 'KIMI_ACP_RPC_ERROR');
        return true;
      },
    );
  });
});

test('request() rejects with a timeout error and the channel keeps working afterwards', async () => {
  await withFixtureClient({}, async ({ client }) => {
    // rpc/never-answer is a control method the fixture accepts but never
    // replies to, isolating the client's own timeout from any agent answer.
    await assert.rejects(
      client.request('rpc/never-answer', {}, 150),
      (error: Error & { code?: string }) => {
        assert.equal(error.code, 'KIMI_ACP_TIMEOUT');
        assert.match(error.message, /150ms/);
        return true;
      },
    );

    assert.deepEqual(await client.request('ping', {}, 5_000), { pong: true });
  });
});

test('session/update notifications are dispatched to onUpdate in arrival order', async () => {
  await withFixtureClient({}, async ({ client }) => {
    const updates: unknown[] = [];
    client.onUpdate((update) => updates.push(update));

    client.notify('rpc/agent-message', { update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'one' } } });
    client.notify('rpc/agent-message', { update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'two' } } });

    await waitFor(() => updates.length >= 2, 'two session/update dispatches');

    assert.deepEqual(updates[0], {
      sessionId: 'session-fixture-1',
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'one' } },
    });
    assert.deepEqual(updates[1], {
      sessionId: 'session-fixture-1',
      update: { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'two' } },
    });
  });
});

test('session/request_permission reverse-RPC reaches the handler and its decision is written back to the agent', async () => {
  await withFixtureClient({}, async ({ client }) => {
    let seenParams: unknown = null;
    client.onPermissionRequest((params) => {
      seenParams = params;
      return { outcome: 'selected', optionId: 'approve_once' };
    });

    // The fixture echoes the client's decision back through the control
    // request, so resolving this proves the reverse request got an answer
    // on the wire, not just a callback.
    const echoed = await client.request('rpc/request-permission', {}, 5_000);

    assert.deepEqual(seenParams, {
      options: [{ kind: 'allow_once', name: 'Approve once', optionId: 'approve_once' }],
      toolCall: { toolCallId: 'tool-1', title: 'run bash' },
    });
    assert.deepEqual(echoed, { echoedDecision: { outcome: 'selected', optionId: 'approve_once' } });
  });
});

test('a reverse request with no registered handler is answered with {} and does not wedge the channel', async () => {
  await withFixtureClient({}, async ({ client }) => {
    // Deliberately no onPermissionRequest registration and an unknown reverse
    // method (fs/read_text_file is exactly what a client that advertised fs
    // would receive; this client deliberately does not advertise it).
    const echoed = await client.request('rpc/unknown-request', {}, 5_000);

    assert.deepEqual(echoed, { echoedDecision: {} });

    // The channel still works after the unknown reverse request.
    assert.deepEqual(await client.request('ping', {}, 5_000), { pong: true });
  });
});

test('the exit event fires with the child code when the agent process exits', async () => {
  await withFixtureClient({}, async ({ client, exits }) => {
    const exited = waitFor(() => exits.length > 0, 'an exit event');
    client.notify('rpc/exit', { code: 7 });
    await exited;

    assert.equal(exits[0].code, 7);
    assert.equal(exits[0].signal, null);
  });
});

test('kill() tears the subprocess down and fires the exit event', async () => {
  const started = await startFixtureClient({});
  try {
    started.client.kill();
    await waitFor(() => started.exits.length > 0, 'an exit event after kill()');

    const reason = started.exits[0];
    assert.ok(reason.code !== null || reason.signal !== null, 'exit should carry a code or a signal');
  } finally {
    await rm(started.cwd, { recursive: true, force: true });
  }
});

test('request() after the agent process exited rejects instead of hanging', async () => {
  await withFixtureClient({}, async ({ client, exits }) => {
    client.notify('rpc/exit', { code: 0 });
    await waitFor(() => exits.length > 0, 'an exit event');

    await assert.rejects(
      client.request('ping', {}, 5_000),
      (error: Error & { code?: string }) => {
        assert.equal(error.code, 'KIMI_ACP_NOT_RUNNING');
        return true;
      },
    );
  });
});

test('start() after an exit brings the channel back up instead of failing its own handshake', async () => {
  await withFixtureClient({}, async ({ client, exits }) => {
    client.notify('rpc/exit', { code: 0 });
    await waitFor(() => exits.length > 0, 'an exit event');

    await client.start({ cwd: os.tmpdir() });

    assert.deepEqual(await client.request('ping', {}, 5_000), { pong: true });
  });
});
