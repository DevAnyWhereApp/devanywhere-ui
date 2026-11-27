import { spawn, type ChildProcess, type SpawnOptions } from 'node:child_process';
import readline from 'node:readline';

import { applyAgentSearchPath } from '@/shared/login-shell-command.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';
import { AppError } from '@/shared/utils.js';

/**
 * Bare stdio JSON-RPC client for the `kimi acp` subprocess (Agent Client
 * Protocol), the transport every Kimi chat conversation runs on.
 *
 * Protocol facts observed against the real `kimi acp` in the integration spike
 * and hard-wired here:
 * - the framing is ndjson JSON-RPC 2.0 over stdio (one message per line);
 * - the handshake is an `initialize` request carrying `protocolVersion: 1`
 *   and an EMPTY `clientCapabilities` object — fs/terminal/elicitation are
 *   deliberately NOT advertised, so the agent keeps using its own tools and
 *   offers its richest permission surface;
 * - the agent streams progress as `session/update` notifications;
 * - the agent can issue reverse-RPC requests (`session/request_permission`
 *   and friends) which are JSON-RPC requests carrying an `id` and MUST be
 *   answered or the agent stalls. Methods gated behind capabilities we did
 *   not advertise (fs/terminal) should never arrive — if one does it is
 *   answered with an empty `{}` result and logged, never left hanging.
 *
 * Module-internal component of the kimi provider: consumed by the chat
 * runtime facet (`kimi-runtime.provider.ts`, same directory).
 */

/** How long `start()` waits for the initialize response. */
const KIMI_ACP_HANDSHAKE_TIMEOUT_MS = 30_000;

/** The only protocol version this client speaks (spike-verified). */
const ACP_PROTOCOL_VERSION = 1;

/**
 * Script-launcher extensions that must run through the current node instead
 * of being spawned directly — an npm-installed kimi launcher is a `.js`/`.mjs`
 * whose `env node` shebang would need a node the (possibly stripped) service
 * PATH does not have. Mirrors `planAgentSpawn` in `server/shared/login-shell-command.ts`.
 */
const SCRIPT_LAUNCHER_EXTENSIONS = ['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx'];

export type KimiAcpClientDependencies = {
  /**
   * Resolves the `kimi` binary to spawn `acp` from. Called at `start()` time
   * so a kimi installed between calls is picked up. Tests inject a resolver
   * that names the fake fixture script instead of shelling out to a real CLI.
   */
  resolveKimiRuntime: () => ProviderRuntimeAvailability;
  /**
   * The process-spawning primitive, overridable so tests can observe the
   * exact spawn decision while still delegating to the real `spawn`.
   */
  spawnProcess?: (file: string, args: string[], options: SpawnOptions) => ChildProcess;
};

/**
 * One `session/update` notification from the agent. The `update` payload is
 * kept as a record on purpose: the update shapes (message chunks, tool-call
 * events, plan events) belong to the runtime facet that consumes them.
 */
export type KimiAcpUpdate = {
  /** Session the update belongs to, when the agent included one. */
  sessionId: string | null;
  /** The `update` object from the notification params. */
  update: Record<string, unknown>;
};

/** Why the `kimi acp` subprocess went away. The crash surface for the runtime facet. */
export type KimiAcpExitReason = {
  /** Exit code, or null when the child was killed by a signal. */
  code: number | null;
  /** Terminating signal, or null when the child exited on its own. */
  signal: string | null;
  /** Set when the child never ran (spawn failure) or a pipe broke. */
  error?: string;
};

export type KimiAcpClient = {
  /**
   * Spawns `kimi acp`, wires the ndjson reader, and completes the
   * `initialize` handshake (protocolVersion 1, empty clientCapabilities,
   * then the `initialized` notification). Resolves only once the agent
   * answered initialize; any exit during the handshake rejects with the
   * agent's stderr tail for diagnosis.
   */
  start(options: { cwd: string; env?: Record<string, string> }): Promise<void>;
  /**
   * Sends a JSON-RPC request and resolves with the agent's `result`.
   * Rejects on a timeout (`KIMI_ACP_TIMEOUT`), an rpc error from the agent
   * (`KIMI_ACP_RPC_ERROR`), or a dead subprocess (`KIMI_ACP_NOT_RUNNING`).
   */
  request(method: string, params: unknown, timeoutMs: number): Promise<unknown>;
  /** Subscribes to `session/update` notifications. May be called several times. */
  onUpdate(callback: (update: KimiAcpUpdate) => void): void;
  /**
   * Registers the handler for `session/request_permission` reverse requests.
   * The returned value (or promise of one) is written back as the response
   * result; a handler that returns nothing, throws, or rejects is answered
   * with `{}` so the agent never stalls on an unanswered request.
   */
  onPermissionRequest(callback: (params: Record<string, unknown>) => unknown): void;
  /** Sends a JSON-RPC notification. Fire-and-forget: never throws. */
  notify(method: string, params: unknown): void;
  /** Terminates the subprocess. No-op when nothing is running. */
  kill(): void;
  /**
   * Subscribes to subprocess exit (crash surface). Fires once with the first
   * exit reason — a code/signal for a real exit, an `error` for a spawn
   * failure or broken pipe. Registrations made after the exit do not replay.
   */
  exit(callback: (reason: KimiAcpExitReason) => void): void;
};

type JsonRpcMessage = {
  jsonrpc?: string;
  id?: number | string;
  method?: string;
  params?: unknown;
  result?: unknown;
  error?: { code?: number; message?: string };
};

type PendingRequest = {
  method: string;
  resolve: (result: unknown) => void;
  reject: (error: AppError) => void;
  timer: NodeJS.Timeout;
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

/** A `.js`-style launcher runs through the current node; a real binary is spawned as-is. */
const scriptLauncherPlan = (executablePath: string): { file: string; argsPrefix: string[] } => {
  const isScript = SCRIPT_LAUNCHER_EXTENSIONS.some((extension) =>
    executablePath.toLowerCase().endsWith(extension));
  if (isScript) {
    return { file: process.execPath, argsPrefix: [executablePath] };
  }
  return { file: executablePath, argsPrefix: [] };
};

export function createKimiAcpClient(dependencies: KimiAcpClientDependencies): KimiAcpClient {
  const spawnProcess = dependencies.spawnProcess ?? spawn;

  const updateCallbacks = new Set<(update: KimiAcpUpdate) => void>();
  const permissionCallbacks = new Set<(params: Record<string, unknown>) => unknown>();
  const exitCallbacks = new Set<(reason: KimiAcpExitReason) => void>();
  const pending = new Map<number | string, PendingRequest>();

  let child: ChildProcess | null = null;
  let nextRequestId = 1;
  let exitReason: KimiAcpExitReason | null = null;
  let stderrTail = '';

  const describeExit = (reason: KimiAcpExitReason): string => {
    const headline = reason.error
      ?? `kimi acp exited (code ${reason.code ?? 'null'}, signal ${reason.signal ?? 'null'})`;
    const lastStderrLine = stderrTail.trim().split('\n').slice(-1)[0];
    return lastStderrLine ? `${headline} — ${lastStderrLine}` : headline;
  };

  const notRunning = (): AppError => new AppError(
    `The Kimi ACP client is not running: ${describeExit(exitReason ?? { code: null, signal: null, error: 'never started' })}`,
    { code: 'KIMI_ACP_NOT_RUNNING', statusCode: 502 },
  );

  /** The single exit path: stops pending requests and notifies the crash surface. */
  const handleExit = (reason: KimiAcpExitReason) => {
    if (exitReason) {
      return;
    }
    exitReason = reason;
    for (const entry of pending.values()) {
      clearTimeout(entry.timer);
      entry.reject(notRunning());
    }
    pending.clear();
    for (const callback of exitCallbacks) {
      callback(reason);
    }
  };

  const writeMessage = (message: JsonRpcMessage) => {
    child?.stdin?.write(`${JSON.stringify(message)}\n`);
  };

  /** Answers a reverse-RPC request. A reverse request must always be answered. */
  const answerReverseRequest = async (id: number | string, method: string, params: unknown) => {
    let result: unknown = {};
    if (method === 'session/request_permission' && permissionCallbacks.size > 0) {
      try {
        const decision = await [...permissionCallbacks][0](isRecord(params) ? params : {});
        if (typeof decision !== 'undefined') {
          result = decision;
        }
      } catch (error) {
        console.warn(`[KimiProvider] session/request_permission handler failed; answering {} instead:`, error);
      }
    } else {
      // Capabilities we did not advertise (fs/terminal/elicitation) should
      // never appear; if the agent sends one anyway it gets the neutral `{}`.
      console.warn(`[KimiProvider] answered unknown reverse-RPC method "${method}" with {}`);
    }
    writeMessage({ jsonrpc: '2.0', id, result });
  };

  const dispatchMessage = (message: JsonRpcMessage) => {
    // A reverse-RPC request from the agent: has both an id and a method.
    if (typeof message.method === 'string' && typeof message.id !== 'undefined') {
      void answerReverseRequest(message.id, message.method, message.params);
      return;
    }

    // A response to one of our requests: an id, no method.
    if (typeof message.id !== 'undefined' && typeof message.method === 'undefined') {
      const entry = pending.get(message.id);
      if (!entry) {
        return;
      }
      pending.delete(message.id);
      clearTimeout(entry.timer);
      if (message.error) {
        entry.reject(new AppError(message.error.message || `Kimi ACP agent rejected "${entry.method}".`, {
          code: 'KIMI_ACP_RPC_ERROR',
          statusCode: 502,
          details: { method: entry.method, rpcCode: message.error.code },
        }));
        return;
      }
      entry.resolve(message.result);
      return;
    }

    // A notification from the agent.
    if (message.method === 'session/update' && isRecord(message.params)) {
      const update: KimiAcpUpdate = {
        sessionId: typeof message.params.sessionId === 'string' ? message.params.sessionId : null,
        update: isRecord(message.params.update) ? message.params.update : {},
      };
      for (const callback of updateCallbacks) {
        callback(update);
      }
    }
  };

  const request = (method: string, params: unknown, timeoutMs: number): Promise<unknown> =>
    new Promise((resolve, reject) => {
      if (exitReason || !child) {
        reject(notRunning());
        return;
      }

      const id = nextRequestId++;
      const entry: PendingRequest = {
        method,
        resolve,
        reject,
        timer: setTimeout(() => {
          pending.delete(id);
          reject(new AppError(`Kimi ACP agent did not answer "${method}" within ${timeoutMs}ms.`, {
            code: 'KIMI_ACP_TIMEOUT',
            statusCode: 504,
          }));
        }, timeoutMs),
      };
      pending.set(id, entry);
      writeMessage({ jsonrpc: '2.0', id, method, params });
    });

  return {
    async start({ cwd, env }) {
      if (child && !exitReason) {
        throw new AppError('The Kimi ACP client is already running.', {
          code: 'KIMI_ACP_ALREADY_RUNNING',
          statusCode: 409,
        });
      }

      const availability = dependencies.resolveKimiRuntime();
      if (!availability.available) {
        throw new AppError(availability.detail, {
          code: 'KIMI_ACP_UNAVAILABLE',
          statusCode: 501,
        });
      }

      // A restart after an exit is legitimate (the runtime facet may bring a
      // dead channel back); the previous run's exit state must not fail the
      // new one's handshake.
      exitReason = null;
      stderrTail = '';

      const { file, argsPrefix } = scriptLauncherPlan(availability.executablePath);
      // The login-shell search PATH the binary was found with must reach the
      // child, or npm launchers and the agent's own subprocesses cannot
      // resolve under a service process's stripped PATH.
      const childEnv = applyAgentSearchPath(
        { ...process.env, ...(env ?? {}) },
        availability.childSearchPath ?? null,
      );

      child = spawnProcess(file, [...argsPrefix, 'acp'], {
        cwd,
        env: childEnv,
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      // A cached session's process must never hold the server's event loop
      // open on its own (same discipline as the idle timer's unref): the
      // runtime recycles it via the idle ceiling / dispose / shutdown, and
      // protocol traffic is unaffected — unref only detaches loop liveness.
      // The pipe streams are Sockets at runtime; the Writable/Readable types
      // don't declare unref, hence the structural cast.
      const unrefPipe = (stream: unknown): void => {
        (stream as { unref?: () => void } | null | undefined)?.unref?.();
      };
      child.unref();
      unrefPipe(child.stdin);
      unrefPipe(child.stdout);
      unrefPipe(child.stderr);

      child.stderr?.on('data', (chunk) => {
        stderrTail = (stderrTail + String(chunk)).slice(-2000);
      });
      child.on('error', (error) => handleExit({ code: null, signal: null, error: error.message }));
      child.on('exit', (code, signal) => handleExit({ code, signal }));
      // A child that dies mid-conversation leaves broken pipes behind; without
      // listeners those surface as unhandled 'error' events and take the
      // whole server down over one dead subprocess.
      child.stdin?.on('error', (error) => handleExit({ code: null, signal: null, error: error.message }));
      child.stdout?.on('error', (error) => handleExit({ code: null, signal: null, error: error.message }));
      child.stderr?.on('error', () => {});

      const reader = readline.createInterface({ input: child.stdout! });
      reader.on('line', (line) => {
        if (!line.trim()) {
          return;
        }
        let message: JsonRpcMessage;
        try {
          message = JSON.parse(line) as JsonRpcMessage;
        } catch {
          // Non-JSON output on stdout is never protocol traffic; the read
          // loop must never throw.
          return;
        }
        try {
          dispatchMessage(message);
        } catch (error) {
          console.warn('[KimiProvider] failed to dispatch an agent message:', error);
        }
      });

      await request('initialize', {
        protocolVersion: ACP_PROTOCOL_VERSION,
        // Deliberately empty: advertising fs/terminal/elicitation capabilities
        // would push the agent toward client-side tools and a thinner
        // permission surface. Spike-verified that kimi works with {}.
        clientCapabilities: {},
      }, KIMI_ACP_HANDSHAKE_TIMEOUT_MS);
      // Standard ACP sequence: the client confirms the handshake before its
      // first session call.
      writeMessage({ jsonrpc: '2.0', method: 'initialized', params: {} });
    },

    request(method, params, timeoutMs) {
      return request(method, params, timeoutMs);
    },

    onUpdate(callback) {
      updateCallbacks.add(callback);
    },

    onPermissionRequest(callback) {
      permissionCallbacks.add(callback);
    },

    notify(method, params) {
      if (exitReason || !child) {
        return;
      }
      writeMessage({ jsonrpc: '2.0', method, params });
    },

    kill() {
      child?.kill();
    },

    exit(callback) {
      exitCallbacks.add(callback);
    },
  };
}
