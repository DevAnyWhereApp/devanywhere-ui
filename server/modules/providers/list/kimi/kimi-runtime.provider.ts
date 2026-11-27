import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';

import {
  appendFilesInputTag,
  normalizeImageDescriptors,
  resolveImageAbsolutePath,
  resolveImageMediaType,
} from '@/shared/image-attachments.js';
import type { IProviderRuntime } from '@/shared/interfaces.js';
import type {
  AnyRecord,
  ProviderPermissionDecision,
  ProviderRuntimeAvailability,
  ProviderRuntimeContext,
  ProviderRuntimePermissionGateway,
  ProviderRuntimeWriter,
} from '@/shared/types.js';
import { AppError, createCompleteMessage, createNormalizedMessage, generateMessageId } from '@/shared/utils.js';
import { buildKimiSourceEnvForFamily, resolveKimiSourceForModel } from '@/modules/dva/index.js';
import type { KimiSourceBinding } from '@/modules/dva/index.js';

import {
  createKimiAcpClient,
  type KimiAcpClient,
  type KimiAcpClientDependencies,
  type KimiAcpUpdate,
} from './kimi-acp.client.js';

/**
 * Chat runtime for the Kimi Code provider: ONE resident `kimi acp` subprocess
 * per app session, driven through the Task 2 stdio client (`kimi-acp.client.ts`).
 * Every turn of the same app session reuses the same process and the same ACP
 * session, so the agent keeps its full multi-turn context — the second turn's
 * wire carries only `session/prompt`, no `session/new`.
 *
 * Lifecycle of a cached session (final-review ruling C1, 2026-11-08):
 * first run: spawn → `session/new` (cwd) → explicit `session/set_mode` (the
 * user's global kimi default mode must never silently swallow approvals) →
 * `session/prompt` (text + image blocks) → `session/update` notifications
 * mapped onto the shared writer message kinds → exactly one terminal
 * `complete`. The process then STAYS ALIVE for the next turn and is recycled
 * only by: the idle ceiling (30 minutes of turn silence), an explicit
 * `disposeSession` (session archived/deleted), `shutdown` (server stop), or
 * its own crash — a crash evicts the cache entry so the next run spawns
 * fresh (the failed complete of the crashed turn is unchanged).
 *
 * Known limitation (【实测】kimi CLI 2.5.1+): `session/load` of a session
 * from a dead process is refused by the CLI ("Unknown sessionId"), so a
 * resume after process death starts a NEW ACP session — the UI history is
 * intact but the agent has no cross-process memory. This does not align with
 * claude's resume ability; recorded in the design doc risk table.
 *
 * The permission bridge turns the agent's `session/request_permission`
 * reverse-RPC into the app's `permission_request` writer message and answers
 * the agent `{outcome:'selected',optionId}`; timeout (55s) and abort both
 * answer `reject_once` so the agent never stalls.
 *
 * Model sources: a selected source model is routed through the process-level
 * `KIMI_MODEL_*` env family injected at spawn. The source-registry lookup
 * defaults to the real implementations (`resolveKimiSourceForModel` /
 * `buildKimiSourceEnvForFamily` in the dva module) and stays injectable so
 * tests can pin the spawn env without a database.
 */

/** How long `session/new` may take before the turn fails. */
const SESSION_NEW_TIMEOUT_MS = 30_000;
/** How long the explicit `session/set_mode` may take. */
const SET_MODE_TIMEOUT_MS = 15_000;
/** A prompt runs a whole agent turn; the timeout only guards a wedged agent. */
const PROMPT_TIMEOUT_MS = 30 * 60_000;
/** Approval timeout mirroring the Claude runtime's interactive-approval budget. */
const DEFAULT_APPROVAL_TIMEOUT_MS = 55_000;
/** How long abort waits for the agent to settle after `session/cancel` before killing the process. */
const DEFAULT_KILL_FALLBACK_TIMEOUT_MS = 5_000;
/**
 * How long a finished turn's process may sit silent before it is recycled
 * (claude BG_WAIT_CEILING semantics: the hold is a resource, not a lease).
 * The timer is armed at every turn end and cancelled by the next turn.
 */
const KIMI_IDLE_CEILING_MS = 30 * 60_000;
/** `text` discriminator for the metadata `status` events the remaining update kinds map to. */
const KIMI_SESSION_UPDATE_STATUS = 'kimi_session_update';

/**
 * A model source the registry reports for the requested model: the
 * `KimiSourceBinding` the dva module's `resolveKimiSourceForModel` returns
 * (family → `KIMI_MODEL_PROVIDER_TYPE`, domain → session-source affinity).
 */
export type KimiRuntimeDependencies = {
  /**
   * Resolves the `kimi` binary (shared with the auth facet via
   * `@/shared/kimi-cli-path.js`); tests point it at the fake fixture script.
   */
  resolveKimiRuntime: () => ProviderRuntimeAvailability;
  /**
   * Client factory, overridable so tests can capture the spawn decision while
   * still running the real client against the real fixture protocol.
   */
  createClient?: (dependencies: KimiAcpClientDependencies) => KimiAcpClient;
  /**
   * Builds the `KIMI_MODEL_*` env overlay for a registered source model.
   * Defaults to the real dva-registry builder (`buildKimiSourceEnvForFamily`);
   * tests inject stubs to pin the env merge without a database.
   */
  buildKimiSourceEnv?: (family: KimiSourceBinding['family'], model: string) => Record<string, string>;
  /**
   * Looks up which source domain (if any) a model belongs to. Defaults to the
   * real dva-registry resolver (`resolveKimiSourceForModel`); tests inject
   * stubs so every model can be forced to behave as kimi-native.
   */
  resolveSourceForModel?: (model: string | null | undefined) => KimiSourceBinding | null;
  /** Approval timeout; injectable so tests exercise the reject_once fallback without sleeping 55s. */
  approvalTimeoutMs?: number;
  /** Kill-fallback delay after `session/cancel`; injectable so tests keep it short. */
  killFallbackTimeoutMs?: number;
  /** Idle ceiling for recycling a finished turn's process; injectable so tests don't sleep 30 minutes. */
  idleCeilingMs?: number;
};

/**
 * The source domain each app session is bound to, recorded when the runtime
 * opens its ACP session (session-source affinity, design decision #8). A
 * resumed session whose bound domain differs from the requested model's domain
 * is refused — the KIMI_MODEL_* provider is synthesized per process, so
 * switching sources mid-session would silently route requests to the wrong
 * vendor. Entries live for the process lifetime (bounded by session count).
 */
const sessionSourceDomains = new Map<string, string | null>();

/**
 * The per-turn state one run of an app session leaves on a cached process.
 * A cached session has at most one live turn at a time: the chat run
 * registry rejects concurrent sends per app session upstream, so `currentRun`
 * only ever swaps sequentially.
 */
type KimiRunState = {
  /** Per-run identity so abort()/the exit path only settle approvals owned by this turn. */
  runId: symbol;
  /** The writer this turn streams into; between turns updates have no run to belong to. */
  writer: ProviderRuntimeWriter;
  /** App session id first, so chat.subscribe's pending lookup by app id works. */
  appSessionId: string | null;
  runState: 'running' | 'aborted';
  completeSent: boolean;
  killFallbackTimer: NodeJS.Timeout | null;
};

/**
 * One resident `kimi acp` process bound to one app session. Created on the
 * session's first turn; kept across turns; recycled by the idle ceiling,
 * disposeSession, shutdown, or its own exit (crash).
 */
type CachedKimiSession = {
  client: KimiAcpClient;
  /** The ACP session id `session/new` returned; both turns and aborts address it. */
  acpSessionId: string | null;
  /** The turn currently driving the process, or null between turns. */
  currentRun: KimiRunState | null;
  /** Silence countdown armed at each turn end; fires → kill → exit → eviction. */
  idleTimer: NodeJS.Timeout | null;
  /** Set by the client's exit callback: the process is gone, the entry is dead. */
  exited: boolean;
  /** Whether this entry lives in the session cache (false for ephemeral runs without an app session id). */
  cached: boolean;
};

type ActiveKimiSession = {
  /** The cached process the abort targets; reads its current run at call time. */
  entry: CachedKimiSession;
};

/** Abort targets by the key callers use: the app session id, else the provider session id. */
const activeKimiSessions = new Map<string, ActiveKimiSession>();

/**
 * Pending approvals across all runs of this runtime instance. The WS gateway
 * resolves through `providerRuntimeService.resolveToolApproval`, which calls
 * every provider's `permissions.resolve(requestId, decision)`.
 */
type PendingApprovalEntry = {
  /** Per-run identity so abort() only settles approvals owned by the aborted run. */
  runId: symbol;
  /** App session id first, so chat.subscribe's pending lookup by app id works. */
  sessionId: string | null;
  toolName: string;
  input: unknown;
  receivedAt: Date;
  resolve: (decision: ProviderPermissionDecision | null) => void;
};

type AcpPermissionOption = Record<string, unknown>;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;

const readString = (value: unknown): string | null =>
  typeof value === 'string' && value.length > 0 ? value : null;

/**
 * Mirrors the other runtimes' writer discipline: real WebSocket writers get
 * objects, raw sockets get a JSON string, and a failed send must never take
 * the run down.
 */
function sendMessage(writer: ProviderRuntimeWriter, data: unknown): void {
  try {
    if (writer.isSSEStreamWriter || writer.isWebSocketWriter) {
      writer.send(data);
    } else if (typeof writer.send === 'function') {
      writer.send(JSON.stringify(data));
    }
  } catch (error) {
    console.error('[KimiProvider] failed to send a writer message:', error);
  }
}

/**
 * Maps the app's permission mode onto the ACP mode id, sent explicitly once
 * after `session/new` so the user's global kimi `default_permission_mode`
 * (e.g. auto) cannot silently swallow tool approvals (spike: the root cause of
 * the first spike round not triggering approvals). The mode is a session
 * property — a reused session keeps the mode its first turn set.
 */
function mapPermissionModeToAcpModeId(permissionMode: unknown): string {
  switch (permissionMode) {
    case 'plan':
      return 'plan';
    case 'acceptEdits':
    case 'auto':
      return 'auto';
    case 'bypassPermissions':
    case 'yolo':
      return 'yolo';
    default:
      return 'default';
  }
}

/** Flattens one ACP content block or a block list into plain text. */
function readTextFromContent(content: unknown): string {
  if (typeof content === 'string') {
    return content;
  }
  const blocks = Array.isArray(content) ? content : [content];
  return blocks
    .map((block) => (isRecord(block) && typeof block.text === 'string' ? block.text : ''))
    .join('');
}

/** Best-effort plain text for a tool call's output, whatever shape the agent sent. */
function readToolOutputText(update: Record<string, unknown>): string | null {
  if (typeof update.rawOutput === 'string') {
    return update.rawOutput;
  }
  if (Array.isArray(update.rawOutput)) {
    const text = readTextFromContent(update.rawOutput);
    return text || null;
  }
  if (Array.isArray(update.content)) {
    const parts: string[] = [];
    for (const item of update.content) {
      if (!isRecord(item)) {
        continue;
      }
      const text = readTextFromContent(item.content)
        || readString(item.terminal_output);
      if (text) {
        parts.push(text);
      }
    }
    return parts.length > 0 ? parts.join('\n') : null;
  }
  return null;
}

function buildToolCardMessage(update: Record<string, unknown>, sessionId: string | null, provider: 'kimi') {
  const toolCallId = readString(update.toolCallId);
  // Stable per-toolCallId message id: repeated tool_call_update ticks fold
  // onto one transcript row, matching the codex itemId pattern.
  const messageId = toolCallId ? `kimi_tool_${toolCallId}` : generateMessageId('kimi_tool');
  const outputText = readToolOutputText(update);
  const status = readString(update.status);
  return createNormalizedMessage({
    kind: 'tool_use',
    id: messageId,
    toolId: toolCallId ?? messageId,
    toolName: readString(update.title) || readString(update.kind) || 'Kimi Tool',
    toolInput: update.rawInput ?? (typeof update.content !== 'undefined' ? update.content : {}),
    toolResult: outputText !== null ? { content: outputText, isError: status === 'failed' } : undefined,
    status: status ?? undefined,
    sessionId,
    provider,
  });
}

/** Reads the ACP permission options array out of a request_permission payload. */
function readAcpPermissionOptions(options: unknown): AcpPermissionOption[] {
  return Array.isArray(options) ? options.filter(isRecord) : [];
}

const optionIdOf = (option: AcpPermissionOption): string => readString(option.optionId) ?? '';
const kindOf = (option: AcpPermissionOption): string => readString(option.kind) ?? '';
const isAllowOption = (option: AcpPermissionOption): boolean =>
  kindOf(option).startsWith('allow') || optionIdOf(option).startsWith('approve') || optionIdOf(option).startsWith('allow');
const isRejectOption = (option: AcpPermissionOption): boolean =>
  kindOf(option).startsWith('reject') || optionIdOf(option).includes('reject');

/**
 * Maps an app-level approval decision onto the ACP answer: the matching
 * allow/reject option's id, falling back to any same-polarity option and then
 * the first entry, so the agent always receives a well-formed
 * `{outcome:'selected',optionId}`.
 */
function selectOutcomeForDecision(
  options: AcpPermissionOption[],
  decision: ProviderPermissionDecision,
): Record<string, string> {
  if (options.length === 0) {
    return { outcome: 'cancelled' };
  }
  let selected: AcpPermissionOption | undefined;
  if (decision.allow) {
    const preferredKind = decision.rememberEntry ? 'allow_always' : 'allow_once';
    const preferredOptionId = decision.rememberEntry ? 'approve_always' : 'approve_once';
    selected = options.find((option) => kindOf(option) === preferredKind || optionIdOf(option) === preferredOptionId)
      ?? options.find(isAllowOption)
      ?? options[0];
  } else {
    selected = options.find(isRejectOption);
    if (!selected) {
      // No way to say "no" in the agent's option set — cancel is the only
      // honest answer; never select an allow option on a reject decision.
      return { outcome: 'cancelled' };
    }
  }
  return { outcome: 'selected', optionId: optionIdOf(selected) };
}

/**
 * Builds the `session/prompt` content blocks: one text block (with the shared
 * `<files_input>` attachment tag, as the other runtimes do) plus one base64
 * image block per readable image attachment. Unreadable images are skipped —
 * prompt assembly must never throw the run away.
 */
async function buildPromptBlocks(
  command: string,
  images: unknown,
  files: unknown,
  workingDirectory: string,
): Promise<Array<Record<string, unknown>>> {
  const blocks: Array<Record<string, unknown>> = [];
  const text = appendFilesInputTag(typeof command === 'string' ? command : '', files);
  if (text.trim().length > 0) {
    blocks.push({ type: 'text', text });
  }
  for (const descriptor of normalizeImageDescriptors(images)) {
    try {
      const absolutePath = resolveImageAbsolutePath(workingDirectory, descriptor.path);
      const data = await readFile(absolutePath, { encoding: 'base64' });
      const mimeType = resolveImageMediaType(descriptor) ?? 'application/octet-stream';
      blocks.push({ type: 'image', data, mimeType });
    } catch (error) {
      console.warn('[KimiProvider] skipped an unreadable image attachment:', error);
    }
  }
  if (blocks.length === 0) {
    blocks.push({ type: 'text', text: '' });
  }
  return blocks;
}

/**
 * Creates the Kimi chat runtime. One instance is owned by `KimiProvider` in
 * the provider registry; tests build their own with fixture dependencies.
 * The per-session process cache lives on the instance, so production (one
 * instance) caches process-wide while every test gets a fresh one.
 */
export function createKimiRuntime(dependencies: KimiRuntimeDependencies): IProviderRuntime {
  const approvalTimeoutMs = dependencies.approvalTimeoutMs ?? DEFAULT_APPROVAL_TIMEOUT_MS;
  const killFallbackTimeoutMs = dependencies.killFallbackTimeoutMs ?? DEFAULT_KILL_FALLBACK_TIMEOUT_MS;
  const idleCeilingMs = dependencies.idleCeilingMs ?? KIMI_IDLE_CEILING_MS;
  // Real source-registry defaults (dva module); tests override both via the
  // dependency seams above.
  const resolveSourceForModel = dependencies.resolveSourceForModel ?? resolveKimiSourceForModel;
  const buildKimiSourceEnv = dependencies.buildKimiSourceEnv ?? buildKimiSourceEnvForFamily;

  const activeApprovals = new Map<string, PendingApprovalEntry>();

  /** App-session-keyed cache of the resident processes; the heart of multi-turn reuse. */
  const kimiSessions = new Map<string, CachedKimiSession>();

  const evictSession = (entry: CachedKimiSession): void => {
    for (const [key, value] of kimiSessions) {
      if (value === entry) {
        kimiSessions.delete(key);
      }
    }
    for (const [key, value] of activeKimiSessions) {
      if (value.entry === entry) {
        activeKimiSessions.delete(key);
      }
    }
  };

  /**
   * The single exit path for a cached process. Fires for EVERY death — crash,
   * idle recycle, dispose, shutdown, kill-fallback — so cache eviction lives
   * here exactly once; the map lookups above are idempotent for late calls.
   * The run itself never reports from here: a crash rejects the awaited
   * request and the catch reports the single rich error, a teardown kill
   * arrives after the terminal complete was already sent, and an aborted
   * run's complete belongs to the chat.abort handler.
   */
  const handleSessionExit = (entry: CachedKimiSession): void => {
    entry.exited = true;
    if (entry.idleTimer) {
      clearTimeout(entry.idleTimer);
      entry.idleTimer = null;
    }
    if (entry.currentRun?.killFallbackTimer) {
      clearTimeout(entry.currentRun.killFallbackTimer);
      entry.currentRun.killFallbackTimer = null;
    }
    evictSession(entry);
  };

  /** Arms (or re-arms) the silence countdown that eventually recycles the process. */
  const scheduleIdleTeardown = (entry: CachedKimiSession): void => {
    if (entry.exited) {
      return;
    }
    if (entry.idleTimer) {
      clearTimeout(entry.idleTimer);
    }
    entry.idleTimer = setTimeout(() => {
      entry.idleTimer = null;
      // The client's exit callback performs the eviction; killing here is
      // enough. Never let the hold keep the server process alive on its own.
      entry.client.kill();
    }, idleCeilingMs);
    entry.idleTimer.unref?.();
  };

  /**
   * The permission gateway the WS layer reaches through
   * `providerRuntimeService.resolveToolApproval` / `getPendingApprovalsForSession`.
   */
  const permissions: ProviderRuntimePermissionGateway = {
    resolve(requestId, decision) {
      activeApprovals.get(requestId)?.resolve(decision);
    },
    listPending(sessionId) {
      const pending: unknown[] = [];
      for (const [requestId, entry] of activeApprovals) {
        if (entry.sessionId === sessionId) {
          pending.push({
            requestId,
            toolName: entry.toolName,
            input: entry.input,
            sessionId: entry.sessionId,
            receivedAt: entry.receivedAt,
          });
        }
      }
      return pending;
    },
  };

  const settleApprovalsForRun = (run: KimiRunState, message: string): void => {
    for (const [requestId, entry] of activeApprovals) {
      if (entry.runId === run.runId) {
        entry.resolve({ allow: false, message });
        activeApprovals.delete(requestId);
      }
    }
  };

  const abortRun = async (entry: CachedKimiSession, run: KimiRunState): Promise<boolean> => {
    if (run.runState !== 'running') {
      return false;
    }
    run.runState = 'aborted';
    settleApprovalsForRun(run, 'Run aborted');
    // Yield the microtask queue so the pending-approval answers (reject_once)
    // are written to the agent before the cancel notification: the agent
    // should receive its decision ahead of the turn teardown.
    await new Promise<void>((resolve) => setImmediate(resolve));
    if (entry.acpSessionId) {
      entry.client.notify('session/cancel', { sessionId: entry.acpSessionId });
    }
    run.killFallbackTimer = setTimeout(() => {
      entry.client.kill();
    }, killFallbackTimeoutMs);
    run.killFallbackTimer.unref?.();
    return true;
  };

  const abortKimiSession = (sessionId: string): boolean | Promise<boolean> => {
    const target = activeKimiSessions.get(sessionId);
    if (!target || !target.entry.currentRun) {
      return false;
    }
    return abortRun(target.entry, target.entry.currentRun);
  };

  const runKimiTurn = async (
    command: string,
    options: AnyRecord,
    writer: ProviderRuntimeWriter,
    context: ProviderRuntimeContext,
  ): Promise<unknown> => {
    const appSessionId = readString(options.sessionId);
    const providerSessionId = context.resolveProviderSessionId(options.sessionId);
    const workingDirectory = readString(options.cwd) ?? readString(options.projectPath) ?? process.cwd();
    const resolvedModel = readString(await context.resolveResumeModel(options.sessionId, options.model));
    const source = resolveSourceForModel(resolvedModel);

    // Session-source affinity: a resumed session whose bound domain differs
    // from the requested model's domain is refused before any spawn. New
    // sessions bind on their first turn, and sessions predating this runtime
    // (no recorded domain) are allowed — the Task 4 registry owns the full lookup.
    if (source !== null && providerSessionId !== null && appSessionId !== null) {
      const boundDomain = sessionSourceDomains.get(appSessionId);
      if (boundDomain !== undefined && boundDomain !== source.domain) {
        sendMessage(writer, createNormalizedMessage({
          kind: 'error',
          content: `Model "${resolvedModel}" belongs to source "${source.domain}", which this session was not started with. Start a new session to use it — a Kimi session is bound to its model source at creation.`,
          sessionId: appSessionId,
          provider: 'kimi',
        }));
        sendMessage(writer, createCompleteMessage({
          provider: 'kimi',
          sessionId: appSessionId,
          actualSessionId: appSessionId,
          exitCode: 1,
        }));
        return providerSessionId;
      }
    }

    const run: KimiRunState = {
      runId: Symbol('kimi-run'),
      writer,
      appSessionId,
      runState: 'running',
      completeSent: false,
      killFallbackTimer: null,
    };

    // Read through a closure so TypeScript's flow narrowing (which cannot see
    // handleAbort's mutation) keeps the declared union here.
    const isAborted = () => run.runState === 'aborted';

    const sessionIdForMessages = (entry: CachedKimiSession): string | null =>
      entry.acpSessionId || run.appSessionId || null;

    const sendTerminalComplete = (entry: CachedKimiSession, opts: { exitCode?: number } = {}) => {
      if (run.completeSent) {
        return;
      }
      run.completeSent = true;
      const sessionId = sessionIdForMessages(entry);
      sendMessage(run.writer, createCompleteMessage({
        provider: 'kimi',
        sessionId,
        actualSessionId: sessionId,
        exitCode: opts.exitCode ?? 1,
      }));
    };

    /**
     * Handles one `session/request_permission` reverse request for the shared
     * process. Registered exactly once per client (first-wins) at creation;
     * each request attributes to the turn that is live when it arrives.
     */
    const handlePermissionRequest = (entry: CachedKimiSession) => async (params: Record<string, unknown>): Promise<unknown> => {
      const requestId = randomUUID();
      const permissionOptions = readAcpPermissionOptions(params.options);
      const toolCall = isRecord(params.toolCall) ? params.toolCall : {};
      const toolName = readString(toolCall.title) || readString(toolCall.kind) || 'Kimi Tool';
      const input = typeof toolCall.rawInput !== 'undefined' ? toolCall.rawInput : toolCall;

      const activeRun = entry.currentRun;
      if (!activeRun) {
        // Between turns the agent has no live prompt to gate; never stall it.
        return selectOutcomeForDecision(permissionOptions, { allow: false });
      }

      sendMessage(activeRun.writer, createNormalizedMessage({
        kind: 'permission_request',
        requestId,
        toolName,
        input,
        sessionId: sessionIdForMessages(entry),
        provider: 'kimi',
      }));

      const decision = await new Promise<ProviderPermissionDecision | null>((resolveDecision) => {
        let settled = false;
        const timer = setTimeout(() => settle(null), approvalTimeoutMs);
        timer.unref?.();
        const settle = (value: ProviderPermissionDecision | null) => {
          if (settled) {
            return;
          }
          settled = true;
          clearTimeout(timer);
          activeApprovals.delete(requestId);
          resolveDecision(value);
        };
        activeApprovals.set(requestId, {
          runId: activeRun.runId,
          // App session id first: chat.subscribe looks pending approvals up by app id.
          sessionId: activeRun.appSessionId || entry.acpSessionId || null,
          toolName,
          input,
          receivedAt: new Date(),
          resolve: settle,
        });
      });

      if (decision === null) {
        sendMessage(activeRun.writer, createNormalizedMessage({
          kind: 'permission_cancelled',
          requestId,
          reason: 'timeout',
          sessionId: sessionIdForMessages(entry),
          provider: 'kimi',
        }));
        return selectOutcomeForDecision(permissionOptions, { allow: false });
      }

      sendMessage(activeRun.writer, createNormalizedMessage({
        kind: isAborted() ? 'permission_cancelled' : 'permission_resolved',
        requestId,
        reason: isAborted() ? 'cancelled' : undefined,
        sessionId: sessionIdForMessages(entry),
        provider: 'kimi',
      }));
      return selectOutcomeForDecision(permissionOptions, decision);
    };

    const handleSessionUpdate = (entry: CachedKimiSession) => (update: KimiAcpUpdate) => {
      const activeRun = entry.currentRun;
      // Between turns a straggler update has no run to belong to; dropping it
      // keeps it out of the next turn's stream. Mid-turn updates attribute to
      // the live run — the registry serializes turns per session, so the
      // live run is unambiguous.
      if (!activeRun || activeRun.runState === 'aborted') {
        return;
      }
      const sessionUpdate = readString(update.update.sessionUpdate) ?? '';
      const messageSessionId = sessionIdForMessages(entry);
      switch (sessionUpdate) {
        // Our own prompt echo — never surfaced.
        case 'user_message_chunk':
          return;
        case 'agent_message_chunk': {
          const text = readTextFromContent(update.update.content);
          if (!text) {
            return;
          }
          sendMessage(activeRun.writer, createNormalizedMessage({
            kind: 'stream_delta',
            content: text,
            sessionId: messageSessionId,
            provider: 'kimi',
          }));
          return;
        }
        case 'agent_thought_chunk': {
          const text = readTextFromContent(update.update.content);
          if (!text) {
            return;
          }
          sendMessage(activeRun.writer, createNormalizedMessage({
            kind: 'thinking',
            content: text,
            isReasoning: true,
            sessionId: messageSessionId,
            provider: 'kimi',
          }));
          return;
        }
        case 'tool_call':
        case 'tool_call_update': {
          sendMessage(activeRun.writer, buildToolCardMessage(update.update, messageSessionId, 'kimi'));
          return;
        }
        default: {
          // Plan, mode, command-list and session-info updates are app-invisible
          // metadata; they ride on `status` so replays stay lossless.
          sendMessage(activeRun.writer, createNormalizedMessage({
            kind: 'status',
            text: KIMI_SESSION_UPDATE_STATUS,
            sessionUpdate,
            payload: update.update,
            sessionId: messageSessionId,
            provider: 'kimi',
          }));
        }
      }
    };

    /**
     * Spawns the resident process for a session and runs its one-time
     * initialization (handshake, `session/new`, `session/set_mode`). The
     * update/permission/exit handlers are wired exactly once here — per-turn
     * state is read from `entry.currentRun` at dispatch time, so a second
     * `onUpdate` registration would double-deliver every event.
     */
    const createCachedSession = async (
      env: Record<string, string>,
      cached: boolean,
    ): Promise<CachedKimiSession> => {
      const client = dependencies.createClient
        ? dependencies.createClient({ resolveKimiRuntime: dependencies.resolveKimiRuntime })
        : createKimiAcpClient({ resolveKimiRuntime: dependencies.resolveKimiRuntime });
      const entry: CachedKimiSession = {
        client,
        acpSessionId: null,
        currentRun: null,
        idleTimer: null,
        exited: false,
        cached,
      };
      client.onUpdate(handleSessionUpdate(entry));
      // First-wins: exactly one permission handler per client instance.
      client.onPermissionRequest(handlePermissionRequest(entry));
      client.exit(() => handleSessionExit(entry));

      try {
        await client.start({ cwd: workingDirectory, env });

        const sessionResult = await client.request(
          'session/new',
          { cwd: workingDirectory, mcpServers: [] },
          SESSION_NEW_TIMEOUT_MS,
        ) as Record<string, unknown> | null;
        entry.acpSessionId = readString(sessionResult?.sessionId) ?? null;

        await client.request(
          'session/set_mode',
          { sessionId: entry.acpSessionId, modeId: mapPermissionModeToAcpModeId(options.permissionMode) },
          SET_MODE_TIMEOUT_MS,
        );
      } catch (error) {
        // A half-initialized entry must not leak: the process dies with the
        // attempt and the cache never sees the entry.
        client.kill();
        throw error;
      }
      return entry;
    };

    const sourceEnv = source !== null && resolvedModel !== null
      ? buildKimiSourceEnv(source.family, resolvedModel)
      : {};
    // process.env's values are `string | undefined` in the type system but
    // always strings at runtime; the overlay keys are plain strings.
    const env = { ...process.env, ...sourceEnv } as Record<string, string>;

    let entry: CachedKimiSession | undefined = appSessionId
      ? kimiSessions.get(appSessionId)
      : undefined;
    if (entry?.exited) {
      entry = undefined;
    }

    if (!entry) {
      try {
        entry = await createCachedSession(env, Boolean(appSessionId));
      } catch (error) {
        // Spawn/handshake/session-new failures land here — before any prompt
        // existed — and must surface the same single error + failed complete
        // the turn catch produces below.
        console.error('[KimiProvider] kimi turn failed:', error);
        const errorContent = error instanceof AppError || error instanceof Error
          ? error.message
          : String(error);
        const failureSessionId = providerSessionId || appSessionId;
        sendMessage(writer, createNormalizedMessage({
          kind: 'error',
          content: errorContent,
          sessionId: failureSessionId,
          provider: 'kimi',
        }));
        sendMessage(writer, createCompleteMessage({
          provider: 'kimi',
          sessionId: failureSessionId,
          actualSessionId: failureSessionId,
          exitCode: 1,
        }));
        return providerSessionId;
      }
      if (appSessionId) {
        kimiSessions.set(appSessionId, entry);
        sessionSourceDomains.set(appSessionId, source?.domain ?? null);
        activeKimiSessions.set(appSessionId, { entry });
      }
      if (entry.acpSessionId) {
        activeKimiSessions.set(entry.acpSessionId, { entry });
        writer.setSessionId?.(entry.acpSessionId);
      }
      if (!providerSessionId) {
        sendMessage(writer, createNormalizedMessage({
          kind: 'session_created',
          newSessionId: entry.acpSessionId,
          sessionId: entry.acpSessionId,
          provider: 'kimi',
        }));
      }
    }

    // From here the turn drives the shared process.
    if (entry.idleTimer) {
      clearTimeout(entry.idleTimer);
      entry.idleTimer = null;
    }
    entry.currentRun = run;

    try {
      const promptBlocks = await buildPromptBlocks(command, options.images, options.files, workingDirectory);
      const promptResult = await entry.client.request(
        'session/prompt',
        { sessionId: entry.acpSessionId, prompt: promptBlocks },
        PROMPT_TIMEOUT_MS,
      ) as Record<string, unknown> | null;

      const stopReason = readString(promptResult?.stopReason) ?? 'end_turn';
      if (stopReason === 'cancelled' && isAborted()) {
        // Aborted runs do not emit their own complete: the chat.abort handler
        // sends the terminal complete (aborted: true) on the run's behalf.
      } else {
        sendTerminalComplete(entry, { exitCode: 0 });
      }
      return entry.acpSessionId;
    } catch (error) {
      if (!isAborted()) {
        console.error('[KimiProvider] kimi turn failed:', error);
        const errorContent = error instanceof AppError || error instanceof Error
          ? error.message
          : String(error);
        sendMessage(writer, createNormalizedMessage({
          kind: 'error',
          content: errorContent,
          sessionId: sessionIdForMessages(entry),
          provider: 'kimi',
        }));
        sendTerminalComplete(entry, { exitCode: 1 });
      }
      return entry.acpSessionId;
    } finally {
      if (run.killFallbackTimer) {
        clearTimeout(run.killFallbackTimer);
        run.killFallbackTimer = null;
      }
      // Settle (not just drop) approvals owned by this run: the bridge frame
      // awaiting the decision must not leak when the turn ends without the
      // agent having answered its own request (a crash, for instance).
      settleApprovalsForRun(run, 'Run ended');
      if (entry.currentRun === run) {
        entry.currentRun = null;
      }
      // The process outlives the turn; only the silence ceiling, an explicit
      // dispose/shutdown, or its own exit tears it down. Runs with no app
      // session id have nothing to cache for — they keep the old teardown.
      if (entry.cached) {
        scheduleIdleTeardown(entry);
      } else if (!entry.exited) {
        entry.client.kill();
        if (entry.acpSessionId) {
          activeKimiSessions.delete(entry.acpSessionId);
        }
      }
    }
  };

  /**
   * Releases one app session's resident process, when the session is archived
   * or deleted. Eviction precedes the kill so a concurrent turn-start spawns
   * fresh instead of grabbing a dying process.
   */
  const disposeKimiSession = (sessionId: string): void => {
    const entry = kimiSessions.get(sessionId);
    sessionSourceDomains.delete(sessionId);
    if (!entry) {
      return;
    }
    evictSession(entry);
    entry.client.kill();
  };

  /** Recycles every resident process; the server is going away. */
  const shutdownKimiRuntime = (): void => {
    for (const entry of new Set(kimiSessions.values())) {
      evictSession(entry);
      entry.client.kill();
    }
    kimiSessions.clear();
  };

  return {
    run: runKimiTurn,
    abort: abortKimiSession,
    permissions,
    disposeSession: disposeKimiSession,
    shutdown: shutdownKimiRuntime,
  };
}
