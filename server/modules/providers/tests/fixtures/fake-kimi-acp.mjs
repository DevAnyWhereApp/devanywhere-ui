#!/usr/bin/env node
/**
 * A minimal fake `kimi acp` server used by the Kimi ACP client tests.
 *
 * It speaks the same wire protocol the real `kimi acp` subprocess was observed
 * to speak (ndjson JSON-RPC 2.0 over stdio): it answers the `initialize`
 * handshake, replays scripted `session/update` notifications, and can inject
 * a reverse-RPC request at the client. Everything it does is driven by stdin,
 * so each test decides its own scenario by sending notifications/requests to
 * this script.
 *
 * Control channel (also ndjson JSON-RPC on stdin, "rpc/" method prefix —
 * never forwarded to the client as agent traffic):
 *   - notification `rpc/agent-message`  → emits one `session/update` to the client
 *   - request      `rpc/request-permission` → sends a `session/request_permission`
 *     reverse request and echoes the client's decision back as its result
 *   - notification `rpc/exit` → exits cleanly with the given code
 *
 * Contract assertions this script enforces on the client (fail fast = crash,
 * which surfaces as the client's exit event):
 *   - the first request must be `initialize` carrying `protocolVersion: 1`
 *     and an empty `clientCapabilities` object;
 *   - `initialized` must follow the initialize response before any session call.
 *
 * Session-lifecycle support (added for the runtime tests, additive to the
 * client-test usage above): `session/new` answers a fixture session id,
 * `session/set_mode` and `session/cancel` answer `{}`, and `session/prompt`
 * replays a scripted update list before answering its `stopReason`. A prompt
 * sent with no script pending is HELD — the runtime under test then decides
 * how the turn ends (a later `rpc/resolve-prompt`, a `session/cancel`, or a
 * process exit), which is what makes approval-bridge and abort scenarios
 * scriptable from the test side.
 */

import readline from 'node:readline';

const write = (message) => {
  process.stdout.write(`${JSON.stringify(message)}\n`);
};

let handshakeState = 'awaiting-initialize';
let nextRequestId = 1;
const pendingReverseRpcs = new Map();

// ---- Session-lifecycle state (see the module header) ----
let fixtureSessionId = 'session-fixture-1';
let scriptedPrompt = null;
let pendingPrompt = null;
let cancelDoesNotResolve = false;
const recordedRequests = [];

const emitSessionUpdate = (update) => {
  write({ jsonrpc: '2.0', method: 'session/update', params: { sessionId: fixtureSessionId, update } });
};

const answerPendingPrompt = (stopReason, updates = []) => {
  if (!pendingPrompt) {
    return;
  }
  const pending = pendingPrompt;
  pendingPrompt = null;
  for (const update of updates) {
    emitSessionUpdate(update);
  }
  write({ jsonrpc: '2.0', id: pending.id, result: { stopReason } });
};

const rejectClientHandshakeAssertion = (message) => {
  process.stderr.write(`fake-kimi-acp: ${message}\n`);
  process.exit(78);
};

const handleMessage = (message) => {
  if (typeof message.method === 'string' && message.method.startsWith('rpc/')) {
    handleControlMessage(message);
    return;
  }

  if (typeof message.method === 'string' && typeof message.id !== 'undefined') {
    handleClientRequest(message);
    return;
  }

  // Agent-side notifications from the client (e.g. `initialized`) just
  // advance the handshake state machine.
  if (message.method === 'initialized') {
    if (handshakeState !== 'initialize-answered') {
      rejectClientHandshakeAssertion(`got "initialized" before the initialize response (state: ${handshakeState})`);
      return;
    }
    handshakeState = 'ready';
    return;
  }

  // session/cancel arrives as a client NOTIFICATION per the ACP spec (no id,
  // no response expected). Record it and honor the cancel like the request
  // form below; other client notifications carry no test meaning.
  if (typeof message.method === 'string' && typeof message.id === 'undefined') {
    if (message.method !== 'session/cancel') {
      return;
    }
    if (handshakeState !== 'ready') {
      rejectClientHandshakeAssertion(`got "${message.method}" before the handshake completed (state: ${handshakeState})`);
      return;
    }
    recordedRequests.push({ method: message.method, params: message.params });
    if (!cancelDoesNotResolve) {
      answerPendingPrompt('cancelled');
    }
  }
};

const handleClientRequest = (message) => {
  if (message.method === 'initialize') {
    if (handshakeState !== 'awaiting-initialize') {
      rejectClientHandshakeAssertion(`got a second initialize (state: ${handshakeState})`);
      return;
    }
    if (message.params?.protocolVersion !== 1) {
      rejectClientHandshakeAssertion(`initialize must carry protocolVersion 1, got ${JSON.stringify(message.params?.protocolVersion)}`);
      return;
    }
    const capabilities = message.params?.clientCapabilities;
    if (typeof capabilities !== 'object' || capabilities === null || Object.keys(capabilities).length !== 0) {
      rejectClientHandshakeAssertion(`initialize must carry EMPTY clientCapabilities, got ${JSON.stringify(capabilities)}`);
      return;
    }
    handshakeState = 'initialize-answered';
    write({ jsonrpc: '2.0', id: message.id, result: { protocolVersion: 1, agentCapabilities: {} } });
    return;
  }

  if (handshakeState !== 'ready') {
    rejectClientHandshakeAssertion(`got "${message.method}" before the handshake completed (state: ${handshakeState})`);
    return;
  }

  if (message.method === 'ping') {
    write({ jsonrpc: '2.0', id: message.id, result: { pong: true } });
    return;
  }

  if (message.method === 'session/new') {
    recordedRequests.push({ method: message.method, params: message.params });
    write({ jsonrpc: '2.0', id: message.id, result: { sessionId: fixtureSessionId } });
    return;
  }

  if (message.method === 'session/set_mode') {
    recordedRequests.push({ method: message.method, params: message.params });
    write({ jsonrpc: '2.0', id: message.id, result: {} });
    return;
  }

  if (message.method === 'session/prompt') {
    recordedRequests.push({ method: message.method, params: message.params });
    const updates = scriptedPrompt?.updates ?? [];
    const stopReason = scriptedPrompt?.stopReason ?? null;
    scriptedPrompt = null;
    if (stopReason) {
      for (const update of updates) {
        emitSessionUpdate(update);
      }
      write({ jsonrpc: '2.0', id: message.id, result: { stopReason } });
    } else {
      // No script: hold the turn open so the test decides how it ends.
      pendingPrompt = { id: message.id };
    }
    return;
  }

  if (message.method === 'session/cancel') {
    recordedRequests.push({ method: message.method, params: message.params });
    if (!cancelDoesNotResolve) {
      answerPendingPrompt('cancelled');
    }
    write({ jsonrpc: '2.0', id: message.id, result: {} });
    return;
  }

  write({
    jsonrpc: '2.0',
    id: message.id,
    error: { code: -32601, message: `fake-kimi-acp: unknown method "${message.method}"` },
  });
};

const handleControlMessage = (message) => {
  switch (message.method) {
    case 'rpc/agent-message': {
      write({
        jsonrpc: '2.0',
        method: 'session/update',
        params: { sessionId: 'session-fixture-1', update: message.params?.update ?? { sessionUpdate: 'agent_message_chunk', content: { type: 'text', text: 'hello' } } },
      });
      return;
    }
    case 'rpc/request-permission': {
      const requestId = nextRequestId++;
      pendingReverseRpcs.set(requestId, message.id);
      write({
        jsonrpc: '2.0',
        id: requestId,
        method: 'session/request_permission',
        params: message.params?.params ?? {
          options: [{ kind: 'allow_once', name: 'Approve once', optionId: 'approve_once' }],
          toolCall: { toolCallId: 'tool-1', title: 'run bash' },
        },
      });
      return;
    }
    case 'rpc/unknown-request': {
      const requestId = nextRequestId++;
      pendingReverseRpcs.set(requestId, message.id);
      write({
        jsonrpc: '2.0',
        id: requestId,
        method: message.params?.method ?? 'fs/read_text_file',
        params: message.params?.params ?? { path: '/tmp/x' },
      });
      return;
    }
    case 'rpc/never-answer': {
      // Accepted but deliberately never answered: the client's own timeout
      // is what must fire.
      return;
    }
    case 'rpc/script': {
      scriptedPrompt = {
        updates: Array.isArray(message.params?.updates) ? message.params.updates : [],
        stopReason: typeof message.params?.stopReason === 'string' ? message.params.stopReason : null,
      };
      return;
    }
    case 'rpc/resolve-prompt': {
      answerPendingPrompt(
        typeof message.params?.stopReason === 'string' ? message.params.stopReason : 'end_turn',
        Array.isArray(message.params?.updates) ? message.params.updates : [],
      );
      return;
    }
    case 'rpc/no-cancel': {
      cancelDoesNotResolve = Boolean(message.params?.enabled ?? true);
      return;
    }
    case 'rpc/session-id': {
      if (typeof message.params?.sessionId === 'string') {
        fixtureSessionId = message.params.sessionId;
      }
      return;
    }
    case 'rpc/requests': {
      write({ jsonrpc: '2.0', id: message.id, result: { requests: recordedRequests } });
      return;
    }
    case 'rpc/clear-requests': {
      recordedRequests.length = 0;
      write({ jsonrpc: '2.0', id: message.id, result: {} });
      return;
    }
    case 'rpc/exit': {
      process.exit(message.params?.code ?? 0);
      return;
    }
    default:
      process.stderr.write(`fake-kimi-acp: unknown control message ${JSON.stringify(message.method)}\n`);
      process.exit(79);
  }
};

const readResponseForReverseRequest = (id, decision) => {
  const controlMessageId = pendingReverseRpcs.get(id);
  if (typeof controlMessageId === 'undefined') {
    return;
  }
  pendingReverseRpcs.delete(id);
  write({ jsonrpc: '2.0', id: controlMessageId, result: { echoedDecision: decision ?? null } });
};

readline.createInterface({ input: process.stdin }).on('line', (line) => {
  if (!line.trim()) {
    return;
  }
  let message;
  try {
    message = JSON.parse(line);
  } catch {
    process.stderr.write(`fake-kimi-acp: unparseable line ${JSON.stringify(line.slice(0, 200))}\n`);
    process.exit(79);
    return;
  }

  // A response from the client to one of our reverse requests: report the
  // decision back through the original rpc/request-permission control call.
  if (typeof message.id !== 'undefined' && typeof message.method === 'undefined' && pendingReverseRpcs.has(message.id)) {
    readResponseForReverseRequest(message.id, message.result);
    return;
  }

  handleMessage(message);
});

process.on('disconnect', () => process.exit(0));
