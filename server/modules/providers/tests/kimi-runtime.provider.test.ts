import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { createKimiAcpClient, type KimiAcpClient, type KimiAcpExitReason } from '@/modules/providers/list/kimi/kimi-acp.client.js';
import { createKimiRuntime } from '@/modules/providers/list/kimi/kimi-runtime.provider.js';
import type {
  ProviderModelsDefinition,
  ProviderRuntimeAvailability,
  ProviderRuntimeContext,
  ProviderRuntimeWriter,
} from '@/shared/types.js';

const FIXTURE_PATH = fileURLToPath(new URL('./fixtures/fake-kimi-acp.mjs', import.meta.url));

const AVAILABLE_FIXTURE_RUNTIME: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: FIXTURE_PATH,
  ignoredConfiguredPath: null,
  childSearchPath: '/fixture/login-shell/bin',
};

const APP_SESSION_ID = 'app-session-1';
const FIXTURE_SESSION_ID = 'session-fixture-1';

const PERMISSION_OPTIONS = [
  { kind: 'allow_once', name: 'Approve once', optionId: 'approve_once' },
  { kind: 'allow_always', name: 'Approve always', optionId: 'approve_always' },
  { kind: 'reject_once', name: 'Reject', optionId: 'reject_once' },
];

type SentMessage = Record<string, any>;

type WriterStub = ProviderRuntimeWriter & {
  sent: SentMessage[];
  setSessionIdCalls: Array<string | null>;
};

function createWriterStub(): WriterStub {
  const stub: WriterStub = {
    sent: [],
    setSessionIdCalls: [],
    isWebSocketWriter: true,
    userId: 'user-1',
    send(data: unknown) {
      stub.sent.push(data as SentMessage);
    },
    setSessionId(sessionId: string) {
      stub.setSessionIdCalls.push(sessionId);
    },
  };
  return stub;
}

function createContextStub(providerSessionId: string | null = null): ProviderRuntimeContext {
  return {
    resolveProviderSessionId: () => providerSessionId,
    resolveResumeModel: async (_sessionId, requestedModel) => requestedModel ?? undefined,
    getProviderModels: async () => ({ OPTIONS: [] }) as unknown as ProviderModelsDefinition,
    normalizeMessage: () => [],
    isProviderInstalled: async () => true,
  };
}

type StartedRuntime = {
  runtime: ReturnType<typeof createKimiRuntime>;
  writer: WriterStub;
  context: ProviderRuntimeContext;
  cwd: string;
  decision: { file: string; args: string[]; options: Record<string, any> };
  /** The client the runtime created for its most recent run, so tests can drive the fixture's control channel. */
  clientRef: () => KimiAcpClient;
  clientCount: () => number;
};

async function startRuntime(input: {
  runtimeDependencies?: Record<string, unknown>;
  providerSessionId?: string | null;
} = {}): Promise<StartedRuntime> {
  const decision: StartedRuntime['decision'] = { file: '', args: [], options: {} };
  let lastClient: KimiAcpClient | null = null;
  let clientCount = 0;

  const runtime = createKimiRuntime({
    resolveKimiRuntime: () => AVAILABLE_FIXTURE_RUNTIME,
    createClient: (clientDependencies) => {
      clientCount += 1;
      lastClient = createKimiAcpClient({
        ...clientDependencies,
        spawnProcess: (file, args, options) => {
          decision.file = file;
          decision.args = args;
          decision.options = options ?? {};
          return spawn(file, args, options);
        },
      });
      return lastClient;
    },
    ...input.runtimeDependencies,
  });

  const cwd = await mkdtemp(path.join(os.tmpdir(), 'kimi-runtime-test-'));
  return {
    runtime,
    writer: createWriterStub(),
    context: createContextStub(input.providerSessionId ?? null),
    cwd,
    decision,
    clientRef: () => {
      assert.ok(lastClient, 'the runtime has not created a client yet');
      return lastClient!;
    },
    clientCount: () => clientCount,
  };
}

async function stopRuntime(started: StartedRuntime): Promise<void> {
  // Every test shares the fixture through the runtime's session cache now: a
  // completed turn keeps its process alive for reuse, so teardown must shut
  // the runtime down explicitly or the piped child would hold the test
  // process's event loop open (its 30-minute idle ceiling far outlives any
  // test file).
  started.runtime.shutdown?.();
  await rm(started.cwd, { recursive: true, force: true });
}

const withRuntime = async (
  input: Parameters<typeof startRuntime>[0],
  fn: (started: StartedRuntime) => void | Promise<void>,
): Promise<void> => {
  const started = await startRuntime(input);
  try {
    await fn(started);
  } finally {
    await stopRuntime(started);
  }
};

/** Polls a condition without guessing at fixture timing. */
async function waitFor(predicate: () => boolean | Promise<boolean>, what: string, timeoutMs = 5_000): Promise<void> {
  const startedAt = Date.now();
  while (!await predicate()) {
    if (Date.now() - startedAt > timeoutMs) {
      throw new Error(`timed out waiting for ${what}`);
    }
    await new Promise((resolve) => setTimeout(resolve, 10));
  }
}

/**
 * Subscribes an exit collector on the fixture's ACP client and returns a
 * waiter for it. The spawned child is deliberately unref'd in the ACP client
 * (a cached session's process must never hold the server's event loop open on
 * its own), so its exit event arrives on a handle that does not keep the loop
 * alive: 【实测】a raw `await exitPromise` at that point leaves the loop with
 * zero ref'd handles while the test is still pending, node:test finalizes the
 * file on beforeExit and cancels it with `cancelledByParent` — deterministic
 * on the clean CI runner (node 22.20.0), while a busy dev box (node 24's
 * runner holds the loop open for pending tests) only happens to survive.
 * Waiting through `waitFor` keeps the loop open with its ref'd poll timer
 * until the exit lands — the same pattern `kimi-acp.client.test.ts` already
 * uses against the same fixture.
 */
const collectExits = (client: KimiAcpClient): {
  exits: KimiAcpExitReason[];
  /** Resolves once at least one exit event has been collected. */
  exited: () => Promise<void>;
} => {
  const exits: KimiAcpExitReason[] = [];
  client.exit((reason) => exits.push(reason));
  return { exits, exited: () => waitFor(() => exits.length > 0, 'the fixture process to exit') };
};

/**
 * Waits for the runtime to create its ACP client for the current run (the
 * client exists only after the run body starts) and returns it.
 */
async function fixtureClient(started: StartedRuntime): Promise<KimiAcpClient> {
  await waitFor(() => started.clientCount() > 0, 'the runtime to create its ACP client');
  return started.clientRef();
}

/** Reads the fixture's recorded client requests (the client must still be alive). */
const recordedRequests = async (client: KimiAcpClient): Promise<Array<{ method: string; params: any }>> => {
  const result = (await client.request('rpc/requests', {}, 5_000)) as {
    requests: Array<{ method: string; params: any }>;
  };
  return result.requests;
};

/** Waits until the fixture has recorded a client request with the given method. */
async function waitForRecordedRequest(
  client: KimiAcpClient,
  method: string,
  timeoutMs = 5_000,
): Promise<void> {
  await waitFor(async () => {
    try {
      return (await recordedRequests(client)).some((request) => request.method === method);
    } catch {
      return false;
    }
  }, `the ${method} request to be recorded`, timeoutMs);
}

const sentKinds = (started: StartedRuntime): string[] => started.writer.sent.map((message) => message.kind);

const firstOfKind = (started: StartedRuntime, kind: string): SentMessage =>
  started.writer.sent.find((message) => message.kind === kind)!;

const countOfKind = (started: StartedRuntime, kind: string): number =>
  started.writer.sent.filter((message) => message.kind === kind).length;

// --------------------------- Lifecycle ---------------------------

test('run() drives session/new → set_mode → prompt against the fixture and maps updates to writer messages', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('hi', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    // The finally teardown kill is fire-and-forget: the SIGTERM → exit event →
    // runtime exit-handler chain lands in later macrotasks. Observing the exit
    // here (this callback registers after the runtime's own, so the handler
    // has run by the time this resolves) is what makes the zero-error
    // assertion below meaningful instead of vacuously green.
    const { exited: clientExited } = collectExits(client);

    await waitForRecordedRequest(client, 'session/prompt');

    const requests = await recordedRequests(client);
    assert.deepEqual(requests.map((request) => request.method), ['session/new', 'session/set_mode', 'session/prompt']);
    assert.equal(requests[0].params.cwd, started.cwd);
    assert.deepEqual(requests[0].params.mcpServers, []);
    assert.equal(requests[1].params.sessionId, FIXTURE_SESSION_ID);
    assert.equal(requests[1].params.modeId, 'default');
    assert.equal(requests[2].params.sessionId, FIXTURE_SESSION_ID);
    assert.deepEqual(requests[2].params.prompt, [{ type: 'text', text: 'hi' }]);

    client.notify('rpc/resolve-prompt', {
      updates: [
        { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'Hello' } },
        { sessionUpdate: 'agent_thought_chunk', content: { type: 'text', text: 'thinking hard' } },
        {
          sessionUpdate: 'tool_call',
          toolCallId: 'tool-1',
          title: 'run bash',
          kind: 'execute',
          status: 'in_progress',
          rawInput: { command: 'ls' },
        },
        {
          sessionUpdate: 'tool_call_update',
          toolCallId: 'tool-1',
          status: 'completed',
          rawOutput: 'file.txt',
        },
        { sessionUpdate: 'plan', entries: [{ content: 'step', status: 'pending' }] },
      ],
      stopReason: 'end_turn',
    });
    await runPromise;

    assert.deepEqual(started.writer.sent[0], {
      kind: 'session_created',
      id: started.writer.sent[0].id,
      sessionId: FIXTURE_SESSION_ID,
      timestamp: started.writer.sent[0].timestamp,
      provider: 'kimi',
      newSessionId: FIXTURE_SESSION_ID,
    });

    const deltas = started.writer.sent.filter((message) => message.kind === 'stream_delta');
    assert.equal(deltas.length, 1);
    assert.equal(deltas[0].content, 'Hello');
    assert.equal(deltas[0].sessionId, FIXTURE_SESSION_ID);
    assert.equal(deltas[0].provider, 'kimi');

    const thoughts = started.writer.sent.filter((message) => message.kind === 'thinking');
    assert.equal(thoughts.length, 1);
    assert.equal(thoughts[0].content, 'thinking hard');
    assert.equal(thoughts[0].isReasoning, true);

    const toolCards = started.writer.sent.filter((message) => message.kind === 'tool_use');
    assert.equal(toolCards.length, 2);
    assert.equal(toolCards[0].toolId, 'tool-1');
    assert.equal(toolCards[0].toolName, 'run bash');
    assert.deepEqual(toolCards[0].toolInput, { command: 'ls' });
    assert.equal(toolCards[0].status, 'in_progress');
    // The update folds into the same card id, so clients replace instead of stacking.
    assert.equal(toolCards[1].id, toolCards[0].id);
    assert.equal(toolCards[1].toolId, 'tool-1');
    assert.equal(toolCards[1].status, 'completed');
    assert.equal(toolCards[1].toolResult?.content, 'file.txt');

    const metadata = started.writer.sent.filter((message) => message.kind === 'status');
    assert.equal(metadata.length, 1);
    assert.equal(metadata[0].sessionUpdate, 'plan');

    const completes = started.writer.sent.filter((message) => message.kind === 'complete');
    assert.equal(completes.length, 1);
    assert.equal(completes[0].exitCode, 0);
    assert.equal(completes[0].success, true);
    assert.equal(completes[0].aborted, false);
    assert.equal(completes[0].sessionId, FIXTURE_SESSION_ID);

    // A completed turn must NOT tear the process down: the session cache keeps
    // it alive for the next turn (multi-turn context rides on this). The
    // fixture answers `ping`, which is only observable while it lives.
    const pong = (await client.request('ping', {}, 5_000)) as { pong: boolean };
    assert.equal(pong.pong, true, 'the cached process must outlive its turn');

    // Regression (review Important-1): after the subprocess exit has actually
    // been observed (see clientExited above), no fabricated "exited
    // unexpectedly" error may appear. The FULL sequence, not a filtered
    // subset, is what pins that.
    started.runtime.disposeSession?.(APP_SESSION_ID);
    await clientExited();
    assert.deepEqual(sentKinds(started), [
      'session_created',
      'stream_delta',
      'thinking',
      'tool_use',
      'tool_use',
      'status',
      'complete',
    ]);
  });
});

test('run() maps every app permission mode onto its explicit ACP modeId', async () => {
  const cases: Array<{ permissionMode?: string; modeId: string }> = [
    { permissionMode: 'bypassPermissions', modeId: 'yolo' },
    { permissionMode: 'yolo', modeId: 'yolo' },
    { permissionMode: 'acceptEdits', modeId: 'auto' },
    { permissionMode: 'auto', modeId: 'auto' },
    { permissionMode: 'plan', modeId: 'plan' },
    { permissionMode: undefined, modeId: 'default' },
  ];

  for (const item of cases) {
    await withRuntime({}, async (started) => {
      const runPromise = started.runtime.run(
        'go',
        { cwd: started.cwd, sessionId: APP_SESSION_ID, permissionMode: item.permissionMode },
        started.writer,
        started.context,
      );
      const client = await fixtureClient(started);
      await waitForRecordedRequest(client, 'session/set_mode');

      const requests = await recordedRequests(client);
      const setMode = requests.find((request) => request.method === 'session/set_mode');
      assert.ok(setMode, `a set_mode request must exist for ${item.permissionMode}`);
      assert.equal(setMode.params.modeId, item.modeId);

      client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
      await runPromise;
    });
  }
});

test('run() reports the discovered provider session id through writer.setSessionId', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await runPromise;

    assert.deepEqual(started.writer.setSessionIdCalls, [FIXTURE_SESSION_ID]);
    assert.equal(countOfKind(started, 'complete'), 1);
  });
});

// --------------------------- Permission bridge ---------------------------

test('approval bridge resolves an approve decision as the allow_once option and retracts the prompt', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run(
      'do it',
      { cwd: started.cwd, sessionId: APP_SESSION_ID },
      started.writer,
      started.context,
    );
    const client = await fixtureClient(started);

    // The reverse request must arrive mid-turn (after session/prompt), as it does in production.
    await waitForRecordedRequest(client, 'session/prompt');
    const echoPromise = client.request('rpc/request-permission', {
      params: { options: PERMISSION_OPTIONS, toolCall: { toolCallId: 'tool-9', title: 'run bash', kind: 'execute', rawInput: { command: 'ls -la' } } },
    }, 10_000);

    await waitFor(() => countOfKind(started, 'permission_request') > 0, 'a permission_request writer message');
    const request = firstOfKind(started, 'permission_request');
    assert.equal(request.provider, 'kimi');
    assert.equal(request.sessionId, FIXTURE_SESSION_ID);
    assert.equal(request.toolName, 'run bash');
    assert.deepEqual(request.input, { command: 'ls -la' });

    const pending = started.runtime.permissions!.listPending(APP_SESSION_ID) as Array<{ requestId: string }>;
    assert.equal(pending.length, 1);
    assert.equal(pending[0].requestId, request.requestId);

    started.runtime.permissions?.resolve(request.requestId, { allow: true });

    const echoed = (await echoPromise) as { echoedDecision: unknown };
    assert.deepEqual(echoed.echoedDecision, { outcome: 'selected', optionId: 'approve_once' });

    assert.ok(
      started.writer.sent.some((message) => message.kind === 'permission_resolved' && message.requestId === request.requestId),
      'a permission_resolved writer message must retract the prompt',
    );
    assert.equal((started.runtime.permissions!.listPending(APP_SESSION_ID) as unknown[]).length, 0);

    client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await runPromise;
    assert.deepEqual(sentKinds(started).filter((kind) => kind === 'complete'), ['complete']);
  });
});

test('approval bridge maps an allow-always decision onto the allow_always option', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('do it', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    // The reverse request must arrive mid-turn (after session/prompt), as it does in production.
    await waitForRecordedRequest(client, 'session/prompt');
    const echoPromise = client.request('rpc/request-permission', {
      params: { options: PERMISSION_OPTIONS, toolCall: { toolCallId: 'tool-9', title: 'run bash' } },
    }, 10_000);

    await waitFor(() => countOfKind(started, 'permission_request') > 0, 'a permission_request writer message');
    const request = firstOfKind(started, 'permission_request');
    started.runtime.permissions?.resolve(request.requestId, { allow: true, rememberEntry: 'Bash(ls:*)' });

    const echoed = (await echoPromise) as { echoedDecision: unknown };
    assert.deepEqual(echoed.echoedDecision, { outcome: 'selected', optionId: 'approve_always' });

    client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await runPromise;
  });
});

test('approval bridge resolves a reject decision as the reject_once option', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('do it', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    // The reverse request must arrive mid-turn (after session/prompt), as it does in production.
    await waitForRecordedRequest(client, 'session/prompt');
    const echoPromise = client.request('rpc/request-permission', {
      params: { options: PERMISSION_OPTIONS, toolCall: { toolCallId: 'tool-9', title: 'run bash' } },
    }, 10_000);

    await waitFor(() => countOfKind(started, 'permission_request') > 0, 'a permission_request writer message');
    const request = firstOfKind(started, 'permission_request');
    started.runtime.permissions?.resolve(request.requestId, { allow: false });

    const echoed = (await echoPromise) as { echoedDecision: unknown };
    assert.deepEqual(echoed.echoedDecision, { outcome: 'selected', optionId: 'reject_once' });

    client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await runPromise;
  });
});

test('an unanswered approval falls back to reject_once after the timeout and cancels the prompt on the writer', async () => {
  await withRuntime({ runtimeDependencies: { approvalTimeoutMs: 150 } }, async (started) => {
    const runPromise = started.runtime.run('do it', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    // The reverse request must arrive mid-turn (after session/prompt), as it does in production.
    await waitForRecordedRequest(client, 'session/prompt');
    const echoPromise = client.request('rpc/request-permission', {
      params: { options: PERMISSION_OPTIONS, toolCall: { toolCallId: 'tool-9', title: 'run bash' } },
    }, 10_000);

    await waitFor(() => countOfKind(started, 'permission_request') > 0, 'a permission_request writer message');

    const echoed = (await echoPromise) as { echoedDecision: unknown };
    assert.deepEqual(echoed.echoedDecision, { outcome: 'selected', optionId: 'reject_once' });

    client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await runPromise;

    const cancelled = started.writer.sent.filter((message) => message.kind === 'permission_cancelled');
    assert.equal(cancelled.length, 1);
    assert.equal(cancelled[0].reason, 'timeout');
    assert.equal((started.runtime.permissions!.listPending(APP_SESSION_ID) as unknown[]).length, 0);
  });
});

// --------------------------- Source affinity ---------------------------

test('a resumed session refuses a model from another source domain and guides to a new session', async () => {
  await withRuntime({
    providerSessionId: 'prov-existing',
    runtimeDependencies: {
      resolveSourceForModel: (model: string | null | undefined) =>
        model === 'glm-5' ? { family: 'anthropic', domain: 'src-anthropic' } : null,
    },
  }, async (started) => {
    // First turn binds the app session to the kimi-native domain (no source).
    const firstRun = started.runtime.run('first', { cwd: started.cwd, sessionId: APP_SESSION_ID, model: 'kimi-k2' }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await firstRun;
    assert.deepEqual(sentKinds(started).filter((kind) => kind === 'complete'), ['complete']);

    // Second turn switches to a model from a registered source — the run must
    // refuse without spawning a new ACP process.
    const refusalWriter = createWriterStub();
    await started.runtime.run('second', { cwd: started.cwd, sessionId: APP_SESSION_ID, model: 'glm-5' }, refusalWriter, started.context);

    assert.equal(started.clientCount(), 1, 'no second ACP client may be spawned for a refused run');
    const errors = refusalWriter.sent.filter((message) => message.kind === 'error');
    assert.equal(errors.length, 1);
    assert.match(errors[0].content, /new session/i);
    const completes = refusalWriter.sent.filter((message) => message.kind === 'complete');
    assert.equal(completes.length, 1);
    assert.equal(completes[0].success, false);
    assert.equal(completes[0].exitCode, 1);
  });
});

// --------------------------- Env injection ---------------------------

test('with no source selected the spawned env matches process.env key-for-key', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await runPromise;

    const env = started.decision.options.env as Record<string, string>;
    assert.deepEqual(Object.keys(env).sort(), Object.keys(process.env).sort());
    assert.ok(!Object.keys(env).some((key) => key.startsWith('KIMI_MODEL_')));
  });
});

test('a selected source injects the KIMI_MODEL_* env family onto the spawned process', async () => {
  await withRuntime({
    runtimeDependencies: {
      resolveSourceForModel: (model: string | null | undefined) =>
        model === 'kimi-k2' ? { family: 'anthropic', domain: 'src-1' } : null,
      buildKimiSourceEnv: (family: string, model: string) =>
        family === 'anthropic' && model === 'kimi-k2'
          ? {
              KIMI_MODEL_NAME: 'kimi-k2',
              KIMI_MODEL_API_KEY: 'sk-test',
              KIMI_MODEL_PROVIDER_TYPE: 'anthropic',
              KIMI_MODEL_BASE_URL: 'https://example.test/v1',
              KIMI_MODEL_DISPLAY_NAME: 'Kimi K2 (source)',
              KIMI_MODEL_MAX_CONTEXT_SIZE: '262144',
            }
          : {},
    },
  }, async (started) => {
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID, model: 'kimi-k2' }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await runPromise;

    const env = started.decision.options.env as Record<string, string>;
    assert.equal(env.KIMI_MODEL_NAME, 'kimi-k2');
    assert.equal(env.KIMI_MODEL_API_KEY, 'sk-test');
    assert.equal(env.KIMI_MODEL_PROVIDER_TYPE, 'anthropic');
    assert.equal(env.KIMI_MODEL_BASE_URL, 'https://example.test/v1');
    assert.equal(env.KIMI_MODEL_MAX_CONTEXT_SIZE, '262144');
    assert.ok(env.PATH, 'the host PATH must survive the merge');
  });
});

// --------------------------- Crash and abort ---------------------------

test('a mid-turn agent process exit ends the run with exactly one failed complete', async () => {
  await withRuntime({}, async (started) => {
    // No script: the prompt stays open until the fixture exits.
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    await waitForRecordedRequest(client, 'session/prompt');

    client.notify('rpc/exit', { code: 3 });
    await runPromise;

    const completes = started.writer.sent.filter((message) => message.kind === 'complete');
    assert.equal(completes.length, 1);
    assert.equal(completes[0].exitCode, 1);
    assert.equal(completes[0].success, false);
    // Regression (review Minor-2): exactly ONE error row — the rich client
    // diagnostic from the rejected prompt request, not the exit handler's
    // generic "exited unexpectedly" copy stacked on top of it.
    assert.equal(countOfKind(started, 'error'), 1);
    const crashError = firstOfKind(started, 'error');
    assert.match(crashError.content, /code 3/);
  });
});

test('abort() sends session/cancel and kills the subprocess when the agent does not settle', async () => {
  await withRuntime({ runtimeDependencies: { killFallbackTimeoutMs: 1500 } }, async (started) => {
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/no-cancel', { enabled: true });
    await waitForRecordedRequest(client, 'session/prompt');

    assert.equal(await started.runtime.abort(APP_SESSION_ID), true);

    // The session/cancel wire message is asserted while the client is alive.
    await waitForRecordedRequest(client, 'session/cancel');
    const requests = await recordedRequests(client);
    assert.ok(requests.some((request) => request.method === 'session/cancel'));

    await runPromise;

    assert.equal(countOfKind(started, 'complete'), 0,
      'aborted runs must not emit their own complete (the abort handler owns it)');
  });
});

test('abort() settles a pending approval as reject_once so the agent never stalls', async () => {
  await withRuntime({}, async (started) => {
    const runPromise = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    // The reverse request must arrive mid-turn (after session/prompt), as it does in production.
    await waitForRecordedRequest(client, 'session/prompt');
    const echoPromise = client.request('rpc/request-permission', {
      params: { options: PERMISSION_OPTIONS, toolCall: { toolCallId: 'tool-9', title: 'run bash' } },
    }, 10_000);

    await waitFor(() => countOfKind(started, 'permission_request') > 0, 'a permission_request writer message');

    assert.equal(await started.runtime.abort(APP_SESSION_ID), true);

    const echoed = (await echoPromise) as { echoedDecision: unknown };
    assert.deepEqual(echoed.echoedDecision, { outcome: 'selected', optionId: 'reject_once' });

    await runPromise;
    const cancelled = started.writer.sent.filter((message) => message.kind === 'permission_cancelled');
    assert.equal(cancelled.length, 1);
    assert.equal(cancelled[0].reason, 'cancelled');
  });
});

test('abort() returns false for an unknown session', async () => {
  await withRuntime({}, async (started) => {
    assert.equal(started.runtime.abort('no-such-session'), false);
  });
});

// --------------------------- Process reuse across turns ---------------------------

test('two runs on one app session reuse one ACP process: the second turn prompts the same session without session/new', async () => {
  await withRuntime({}, async (started) => {
    const firstRun = started.runtime.run('first turn', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    client.notify('rpc/script', {
      updates: [{ sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'turn one answer' } }],
      stopReason: 'end_turn',
    });
    await firstRun;

    assert.equal(started.clientCount(), 1, 'the first turn spawns one ACP process');
    const firstPrompt = firstOfKind(started, 'stream_delta');
    assert.equal(firstPrompt.content, 'turn one answer');
    assert.deepEqual(started.writer.setSessionIdCalls, [FIXTURE_SESSION_ID]);

    // Second turn, same app session: the wire must show session/prompt only —
    // no session/new, no session/set_mode — addressed at the SAME ACP session.
    await client.request('rpc/clear-requests', {}, 5_000);
    const secondRun = started.runtime.run('second turn', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    await waitForRecordedRequest(client, 'session/prompt');

    const requests = await recordedRequests(client);
    assert.deepEqual(
      requests.map((request) => request.method),
      ['session/prompt'],
      'a reused session must not re-run session/new or session/set_mode',
    );
    assert.deepEqual(requests[0].params.prompt, [{ type: 'text', text: 'second turn' }]);
    assert.equal(requests[0].params.sessionId, FIXTURE_SESSION_ID, 'both turns ride one ACP session — that is the multi-turn context');

    client.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await secondRun;

    assert.equal(started.clientCount(), 1, 'no second process may be spawned for the same app session');
    assert.equal(countOfKind(started, 'complete'), 2, 'each turn completes on its own');
    assert.equal(countOfKind(started, 'session_created'), 1, 'the app session was created once');
  });
});

test('the cached process is recycled after the idle ceiling: the next run spawns a fresh process with session/new', async () => {
  await withRuntime({ runtimeDependencies: { idleCeilingMs: 300 } }, async (started) => {
    const firstRun = started.runtime.run('one', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    const { exited: firstExited } = collectExits(client);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await firstRun;

    await firstExited();

    const secondRun = started.runtime.run('two', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    await waitFor(() => started.clientCount() > 1, 'a fresh process after the idle teardown');
    const secondClient = started.clientRef();
    await waitForRecordedRequest(secondClient, 'session/prompt');

    const requests = await recordedRequests(secondClient);
    assert.deepEqual(requests.map((request) => request.method), ['session/new', 'session/set_mode', 'session/prompt']);

    secondClient.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await secondRun;
    const completes = started.writer.sent.filter((message) => message.kind === 'complete');
    assert.equal(completes.length, 2);
    assert.equal(completes[1].exitCode, 0);
  });
});

test('a mid-turn crash evicts the session: the next run spawns a fresh process with session/new', async () => {
  await withRuntime({}, async (started) => {
    const firstRun = started.runtime.run('go', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    await waitForRecordedRequest(client, 'session/prompt');

    client.notify('rpc/exit', { code: 3 });
    await firstRun;
    const firstComplete = started.writer.sent.find((message) => message.kind === 'complete');
    assert.equal(firstComplete?.exitCode, 1, 'the crashed turn still fails its complete');

    const secondRun = started.runtime.run('again', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    await waitFor(() => started.clientCount() > 1, 'a fresh process after the crash');
    const secondClient = started.clientRef();
    await waitForRecordedRequest(secondClient, 'session/prompt');
    secondClient.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await secondRun;

    const completes = started.writer.sent.filter((message) => message.kind === 'complete');
    assert.equal(completes.length, 2);
    assert.equal(completes[1].exitCode, 0, 'the rebuilt session completes cleanly');
  });
});

test('disposeSession kills the cached process and evicts it, so a later run rebuilds from scratch', async () => {
  await withRuntime({}, async (started) => {
    const firstRun = started.runtime.run('one', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const client = await fixtureClient(started);
    const { exited } = collectExits(client);
    client.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await firstRun;

    started.runtime.disposeSession?.(APP_SESSION_ID);
    await exited();
    assert.equal(
      await started.runtime.abort(APP_SESSION_ID),
      false,
      'a disposed session must not accept aborts anymore',
    );

    const secondRun = started.runtime.run('two', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    await waitFor(() => started.clientCount() > 1, 'a fresh process after disposal');
    const secondClient = started.clientRef();
    await waitForRecordedRequest(secondClient, 'session/prompt');
    // The disposed session rebuilt from scratch: full session/new + set_mode +
    // prompt wire on the fresh process.
    const requests = await recordedRequests(secondClient);
    assert.deepEqual(requests.map((request) => request.method), ['session/new', 'session/set_mode', 'session/prompt']);
    secondClient.notify('rpc/resolve-prompt', { stopReason: 'end_turn' });
    await secondRun;
  });
});

test('shutdown kills every cached process across sessions', async () => {
  await withRuntime({}, async (started) => {
    const secondSessionId = 'app-session-2';

    const firstRun = started.runtime.run('one', { cwd: started.cwd, sessionId: APP_SESSION_ID }, started.writer, started.context);
    const firstClient = await fixtureClient(started);
    const { exited: firstExited } = collectExits(firstClient);
    firstClient.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await firstRun;

    const secondRun = started.runtime.run('two', { cwd: started.cwd, sessionId: secondSessionId }, started.writer, started.context);
    await waitFor(() => started.clientCount() > 1, 'the second session process');
    const secondClient = started.clientRef();
    const { exited: secondExited } = collectExits(secondClient);
    secondClient.notify('rpc/script', { updates: [], stopReason: 'end_turn' });
    await secondRun;

    started.runtime.shutdown?.();
    await Promise.all([firstExited(), secondExited()]);
  });
});
