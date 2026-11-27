import crossSpawn from 'cross-spawn';

import { planAgentSpawn } from '@/shared/login-shell-command.js';
import { notifyRunFailed, notifyRunStopped } from '@/modules/notifications/index.js';
import { createCompleteMessage, createNormalizedMessage, flattenPromptForWindowsShell, stripAnsiSequences } from '@/shared/utils.js';
import { resolveZcodeExecutable, zcodeBuiltinProviderEnv } from '@/shared/zcode-cli-path.js';

// cross-spawn resolves .cmd shims/PATHEXT on Windows and delegates to
// child_process.spawn everywhere else.
const spawnFunction = crossSpawn;

let activeZcodeProcesses = new Map(); // Track active processes by session ID

/**
 * The headless failure ZCode reports when no model is selected for the run,
 * matched on the phrase head both measured CLI builds share:
 * - spike fact 6 (2026-11-06): "Select a model before sending a message"
 * - dev-win real-machine CLI (2026-11-07): "Select a model before continuing"
 * The full sentence drifted between builds, which silently dropped the
 * readable-failure path on real machines, so matching stops at the shared
 * phrase head. Matched case-insensitively because the wording is a product
 * string that could also drift in capitalisation.
 */
const ZCODE_SELECT_MODEL_PATTERN = /select a model/i;

const ZCODE_NO_MODEL_SELECTED_ERROR =
  'ZCode has no model selected, so the headless run cannot start. Pick a model in the ZCode desktop app (or log in with `zcode login`), then send this message again.';

/**
 * Trailing stderr kept for the failure complete's `stderrSummary`. The chat
 * already surfaces stderr chunks live as error rows; this is the post-mortem
 * copy a run that failed after streaming a result line rides on its complete.
 */
const ZCODE_STDERR_TAIL_LIMIT = 2000;

/**
 * Diagnostics for the stream-json parser's silent-skim decisions. ZCode's
 * stream contract is explicitly non-stable: unknown event types must be
 * skipped, never crashed on (review focus 1), and skipped things should be
 * countable rather than invisible. Consumers: zcode-runtime tests and ops
 * diagnostics via `getZcodeRuntimeDebugCounters()`.
 */
const zcodeRuntimeDebugCounters = {
  /** Per-type count of events the parser chose not to surface to the UI. */
  skippedEventTypes: {},
  /** stdout lines that were neither JSON nor usable events. */
  malformedLines: 0,
  /** Events whose `seq` went against the stream's monotonic contract. */
  outOfOrderSeq: 0,
  /** stderr chunks suppressed after the select-model special case fired. */
  suppressedStderrChunks: 0,
};

export function getZcodeRuntimeDebugCounters() {
  return {
    skippedEventTypes: { ...zcodeRuntimeDebugCounters.skippedEventTypes },
    malformedLines: zcodeRuntimeDebugCounters.malformedLines,
    outOfOrderSeq: zcodeRuntimeDebugCounters.outOfOrderSeq,
    suppressedStderrChunks: zcodeRuntimeDebugCounters.suppressedStderrChunks,
  };
}

/**
 * Maps the UI permission mode onto ZCode's `--mode` values (binding mapping
 * table: plan→plan, bypassPermissions→yolo, default→build, acceptEdits→edit,
 * anything unknown→build). ZCode is headless here with no approval client, so
 * no mode invents an approval UI — the mode is passed through and the CLI
 * decides (spec decision 3). Consumers: zcode-runtime tests and the spawn
 * argv below.
 */
export function resolveZcodePermissionMode(permissionMode) {
  switch (permissionMode) {
    case 'plan':
      return 'plan';
    case 'bypassPermissions':
      return 'yolo';
    case 'acceptEdits':
      return 'edit';
    default:
      return 'build';
  }
}

/**
 * Builds the spawn plan for the resolved ZCode runtime.
 *
 * Two shapes, chosen by Task 1's resolver (`resolveZcodeExecutable`):
 * - `bundled` — the runtime is the app's own `zcode.cjs` JavaScript file, so
 *   it must run through the current Node (`process.execPath`), and the
 *   builtin-provider config env (`zcodeBuiltinProviderEnv`) must ride along or
 *   the bundled CLI refuses to start (spike fact 10).
 * - anything else — a standalone CLI resolved from the user's PATH; the shared
 *   `planAgentSpawn` handles login-shell PATH widening and script launchers
 *   exactly like the cursor/opencode runtimes.
 *
 * A plain object is returned in both shapes (`file`/`argsPrefix`/`env`/`found`)
 * so the caller never branches on the source again. Consumers:
 * zcode-runtime tests and the spawn call below.
 */
export function buildZcodeSpawnPlan(resolution, baseEnv = process.env) {
  if (resolution?.available && resolution.source === 'bundled') {
    return {
      file: process.execPath,
      argsPrefix: [resolution.executablePath],
      env: { ...baseEnv, ...zcodeBuiltinProviderEnv(resolution.executablePath) },
      found: true,
    };
  }

  return planAgentSpawn('zcode', { env: { ...baseEnv } });
}

/**
 * Extracts the assistant text from the `result` event's `response` field.
 *
 * The exact response shape is 【未验证】 — the captured spike stream ended in a
 * failure turn, so no successful result line was measured. This stays
 * tolerant across the plausible shapes (plain string, Claude-style
 * `{content:[{type:'text',text}]}`, `{text}`, `{message:{content}}`) and
 * returns null when nothing can honestly be extracted.
 */
function extractAssistantText(response) {
  if (typeof response === 'string') {
    return response.trim() || null;
  }
  if (!response || typeof response !== 'object') {
    return null;
  }
  if (typeof response.text === 'string' && response.text.trim()) {
    return response.text;
  }
  const content = response.content ?? response.message?.content;
  if (typeof content === 'string' && content.trim()) {
    return content;
  }
  if (Array.isArray(content)) {
    const text = content
      .filter((part) => part && part.type === 'text' && typeof part.text === 'string')
      .map((part) => part.text)
      .join('\n')
      .trim();
    if (text) {
      return text;
    }
  }
  return null;
}

/**
 * Extracts token usage from the `result` event. The shape is 【未验证】 the same
 * way as the response field; both the `inputTokens/outputTokens` and the
 * `input/output` spellings are accepted, and anything non-numeric yields null.
 */
function extractUsage(usage) {
  if (!usage || typeof usage !== 'object') {
    return null;
  }
  const inputTokens = Number(usage.inputTokens ?? usage.input);
  const outputTokens = Number(usage.outputTokens ?? usage.output);
  if (!Number.isFinite(inputTokens) || !Number.isFinite(outputTokens)) {
    return null;
  }
  return { inputTokens, outputTokens, used: inputTokens + outputTokens };
}

/**
 * Runs one chat turn against the ZCode CLI as a one-shot process
 * (`zcode --prompt <p> --cwd <dir> --mode <m> --output-format stream-json
 * --no-color`, plus `--resume <providerSessionId>` for known sessions).
 *
 * Contract highlights (cursor-runtime precedent, the closest existing
 * paradigm):
 * - exactly one terminal `complete` per run (`completeSent` guard); the
 *   process close is the single completion point for a non-aborted run —
 *   a `result` line only caches its response/usage for close to emit, because
 *   the CLI can still exit non-zero after it and only close knows the real
 *   outcome (the pre-spawn unavailable path and the spawn-error path are the
 *   other complete senders, both before any result could exist);
 * - the provider-native `sessionId` is captured from the first stream event
 *   that carries one and backfilled through the writer (`setSessionId` plus a
 *   one-shot `session_created` for brand-new sessions);
 * - stderr surfaces as error messages except the select-model case, which
 *   becomes one readable guidance message (its failure complete also lands at
 *   close);
 * - abort kills the child; the aborted run emits no complete of its own (the
 *   abort-session handler owns that one).
 */
async function spawnZcode(command, options = {}, ws, context) {
  // Callers pass the stable app session id; the CLI resumes with the
  // provider-native id recorded on the session row. Resolved before the
  // promise body so a context throw cannot leave the promise pending.
  const providerSessionId = context.resolveProviderSessionId(options.sessionId);

  return new Promise((resolve, reject) => {
    const {
      sessionId,
      projectPath,
      cwd,
      sessionSummary,
      permissionMode,
    } = options;

    const resolution = resolveZcodeExecutable();
    const workingDir = cwd || projectPath || process.cwd();
    // Process-map key: the app session id when the caller supplied one, so
    // abort-by-app-id always works.
    const processKey = sessionId || Date.now().toString();
    let capturedSessionId = providerSessionId;
    let sessionCreatedSent = false;
    let completeSent = false;
    let settled = false;
    let terminalNotificationSent = false;
    let selectModelFailureDetected = false;
    let lastSeq = null;
    let stdoutLineBuffer = '';
    // The `result` line's payload, cached for close to emit (first result
    // wins); the response text is re-extracted at emit time.
    let pendingResultEvent = null;
    let stderrTail = '';

    const settleOnce = (callback) => {
      if (settled) {
        return;
      }
      settled = true;
      callback();
    };

    const notifyTerminalState = ({ code = null, error = null } = {}) => {
      if (terminalNotificationSent) {
        return;
      }

      terminalNotificationSent = true;

      // Notifications are app-facing, so they carry the app session id.
      const finalSessionId = sessionId || capturedSessionId || processKey;
      if (code === 0 && !error && !selectModelFailureDetected) {
        notifyRunStopped({
          userId: ws?.userId || null,
          provider: 'zcode',
          sessionId: finalSessionId,
          sessionName: sessionSummary,
          stopReason: 'completed'
        });
        return;
      }

      notifyRunFailed({
        userId: ws?.userId || null,
        provider: 'zcode',
        sessionId: finalSessionId,
        sessionName: sessionSummary,
        error: error || (selectModelFailureDetected
          ? ZCODE_NO_MODEL_SELECTED_ERROR
          : `ZCode CLI exited with code ${code}`)
      });
    };

    if (!resolution.available) {
      // The auth facet reports availability from the same resolver, so a
      // missing engine never reaches the spawn step with a vague ENOENT.
      const detail = resolution.detail || 'ZCode is not installed.';
      console.error('ZCode runtime refused to start:', detail);
      ws.send(createNormalizedMessage({ kind: 'error', content: detail, sessionId: sessionId || null, provider: 'zcode' }));
      completeSent = true;
      ws.send(createCompleteMessage({ provider: 'zcode', sessionId: sessionId || null, exitCode: 1 }));
      notifyTerminalState({ error: new Error(detail) });
      settleOnce(() => reject(new Error(detail)));
      return;
    }

    const baseArgs = [];
    if (providerSessionId) {
      baseArgs.push('--resume', providerSessionId);
    }
    baseArgs.push('--prompt', flattenPromptForWindowsShell(command ?? ''));
    baseArgs.push('--cwd', workingDir);
    baseArgs.push('--mode', resolveZcodePermissionMode(permissionMode));
    baseArgs.push('--output-format', 'stream-json');
    baseArgs.push('--no-color');

    const spawnPlan = buildZcodeSpawnPlan(resolution, { ...process.env });
    const zcodeProcess = spawnFunction(spawnPlan.file, [...spawnPlan.argsPrefix, ...baseArgs], {
      cwd: workingDir,
      stdio: ['pipe', 'pipe', 'pipe'],
      env: spawnPlan.env
    });

    activeZcodeProcesses.set(processKey, zcodeProcess);

    const registerSession = (nextSessionId) => {
      if (!nextSessionId || capturedSessionId) {
        return;
      }

      capturedSessionId = nextSessionId;
      // Legacy/direct callers without an app session id re-key the process
      // under the provider-native id once it is known.
      if (!sessionId && processKey !== capturedSessionId) {
        activeZcodeProcesses.delete(processKey);
        activeZcodeProcesses.set(capturedSessionId, zcodeProcess);
      }

      if (ws.setSessionId && typeof ws.setSessionId === 'function') {
        ws.setSessionId(capturedSessionId);
      }

      // The session-created nav event only fires for sessions with nothing
      // to resume — a resumed session already exists client-side.
      if (!providerSessionId && !sessionCreatedSent) {
        sessionCreatedSent = true;
        ws.send(createNormalizedMessage({ kind: 'session_created', newSessionId: capturedSessionId, sessionId: capturedSessionId, provider: 'zcode' }));
      }
    };

    /**
     * Emits the cached result's UI surfaces: the assistant text row and the
     * token-budget status. Called from close only on a success complete —
     * a run that exited non-zero after its result line must not render as a
     * success, so its response rides the failure complete instead.
     */
    const emitCachedResultSurfaces = () => {
      if (!pendingResultEvent) {
        return;
      }

      const assistantText = extractAssistantText(pendingResultEvent.response);
      if (assistantText) {
        ws.send(createNormalizedMessage({ kind: 'text', content: assistantText, sessionId: capturedSessionId || sessionId || null, provider: 'zcode' }));
      }

      const usage = extractUsage(pendingResultEvent.usage) || extractUsage(pendingResultEvent.response?.usage);
      if (usage) {
        ws.send(createNormalizedMessage({
          kind: 'status',
          text: 'token_budget',
          tokenBudget: {
            used: usage.used,
            inputTokens: usage.inputTokens,
            outputTokens: usage.outputTokens,
            breakdown: { input: usage.inputTokens, output: usage.outputTokens }
          },
          sessionId: capturedSessionId || sessionId || null,
          provider: 'zcode'
        }));
      }
    };

    const processZcodeOutputLine = (line) => {
      if (!line || !line.trim()) {
        return;
      }

      let event;
      try {
        event = JSON.parse(line);
      } catch {
        // stream-json is a strict contract; a stray non-JSON stdout line is a
        // CLI defect we must survive, not content to fabricate into the chat.
        zcodeRuntimeDebugCounters.malformedLines += 1;
        console.error('ZCode CLI emitted a non-JSON stdout line (ignored):', line.slice(0, 200));
        return;
      }

      if (!event || typeof event !== 'object') {
        zcodeRuntimeDebugCounters.malformedLines += 1;
        return;
      }

      if (event.sessionId) {
        registerSession(event.sessionId);
      }

      if (typeof event.seq === 'number') {
        if (typeof lastSeq === 'number' && event.seq < lastSeq) {
          zcodeRuntimeDebugCounters.outOfOrderSeq += 1;
        }
        lastSeq = event.seq;
      }

      switch (event.type) {
        case 'result': {
          // NOT terminal by itself: the response field carries the assistant
          // message and usage rides along when present, but the CLI can still
          // exit non-zero after this line. Cache it; the close handler decides
          // success vs failure and emits the one complete for the run.
          if (!pendingResultEvent) {
            pendingResultEvent = event;
          }
          break;
        }

        case 'turn.failed':
        case 'unknown_error': {
          // Both types carry `payload.error.message` in the measured sample;
          // surface that one readable line instead of the span internals.
          const message = event.payload?.error?.message;
          if (typeof message === 'string' && message.trim()) {
            if (!completeSent) {
              ws.send(createNormalizedMessage({ kind: 'error', content: message, sessionId: capturedSessionId || sessionId || null, provider: 'zcode' }));
            }
          } else {
            zcodeRuntimeDebugCounters.skippedEventTypes[event.type] = (zcodeRuntimeDebugCounters.skippedEventTypes[event.type] || 0) + 1;
          }
          break;
        }

        default:
          // session.updated / turn.started / session.titleUpdated /
          // model_request_* are hook and model-call span internals (measured
          // run2.out sample); no honest UI kind exists for them in v1, so
          // they are skipped and counted rather than fabricated. Unknown
          // future types land here too and must never crash the parser.
          zcodeRuntimeDebugCounters.skippedEventTypes[event.type] = (zcodeRuntimeDebugCounters.skippedEventTypes[event.type] || 0) + 1;
      }
    };

    // Handle stdout (streaming NDJSON responses)
    zcodeProcess.stdout.on('data', (data) => {
      // Stream chunks can split JSON objects across packets; keep trailing partial line.
      stdoutLineBuffer += data.toString();
      const completeLines = stdoutLineBuffer.split(/\r?\n/);
      stdoutLineBuffer = completeLines.pop() || '';

      completeLines.forEach((line) => {
        processZcodeOutputLine(line.trim());
      });
    });

    // Handle stderr
    zcodeProcess.stderr.on('data', (data) => {
      const stderrText = data.toString();
      console.error('ZCode CLI stderr:', stderrText);

      // The CLI styles its stderr for a terminal; the chat renders plain
      // text, so the escapes have to go before the text is surfaced.
      const cleanedStderrText = stripAnsiSequences(stderrText);
      if (cleanedStderrText.trim()) {
        // Post-mortem copy for the failure complete, most recent lines last.
        stderrTail = (stderrTail + cleanedStderrText).slice(-ZCODE_STDERR_TAIL_LIMIT);
      }

      if (selectModelFailureDetected) {
        // The guidance message replaced the raw failure; the rest of the
        // stack adds nothing for the chat user.
        zcodeRuntimeDebugCounters.suppressedStderrChunks += 1;
        return;
      }

      if (ZCODE_SELECT_MODEL_PATTERN.test(cleanedStderrText)) {
        selectModelFailureDetected = true;
        ws.send(createNormalizedMessage({ kind: 'error', content: ZCODE_NO_MODEL_SELECTED_ERROR, sessionId: capturedSessionId || sessionId || null, provider: 'zcode' }));
        // No complete here: close owns it, with the select-model failure
        // folded into its exit code.
        return;
      }

      if (!cleanedStderrText.trim()) {
        return;
      }

      ws.send(createNormalizedMessage({ kind: 'error', content: cleanedStderrText, sessionId: capturedSessionId || sessionId || null, provider: 'zcode' }));
    });

    // Handle process completion
    zcodeProcess.on('close', (code) => {
      const finalSessionId = sessionId || capturedSessionId || processKey;
      activeZcodeProcesses.delete(finalSessionId);
      activeZcodeProcesses.delete(processKey);

      // Flush any final unterminated stdout line before completion handling.
      if (stdoutLineBuffer.trim()) {
        processZcodeOutputLine(stdoutLineBuffer.trim());
        stdoutLineBuffer = '';
      }

      // The single completion point for a non-aborted run: close is the first
      // place the result line and the exit code are known together. A result
      // line that precedes a non-zero exit must not complete as success and
      // then fail the run again through the notification path. The abort
      // handler sent the aborted complete and flagged the process.
      if (!completeSent && !zcodeProcess.aborted) {
        completeSent = true;
        const runSucceeded = code === 0 && !selectModelFailureDetected;

        if (runSucceeded) {
          emitCachedResultSurfaces();
          ws.send(createCompleteMessage({ provider: 'zcode', sessionId: finalSessionId, exitCode: 0 }));
        } else {
          ws.send(createCompleteMessage({
            provider: 'zcode',
            sessionId: finalSessionId,
            exitCode: selectModelFailureDetected ? 1 : code,
            responseText: pendingResultEvent ? extractAssistantText(pendingResultEvent.response) : null,
            stderrSummary: stderrTail.trim() || null,
          }));
        }
      }

      if (code === 0 && !selectModelFailureDetected) {
        notifyTerminalState({ code });
        settleOnce(() => resolve());
      } else {
        notifyTerminalState({
          code: selectModelFailureDetected ? 1 : code,
          error: selectModelFailureDetected ? new Error(ZCODE_NO_MODEL_SELECTED_ERROR) : null
        });
        settleOnce(() => reject(new Error(`ZCode CLI exited with code ${code}`)));
      }
    });

    // Handle process errors
    zcodeProcess.on('error', async (error) => {
      console.error('ZCode CLI process error:', error);

      const finalSessionId = sessionId || capturedSessionId || processKey;
      activeZcodeProcesses.delete(finalSessionId);
      activeZcodeProcesses.delete(processKey);

      // Check if ZCode is installed for a clearer error message
      const installed = await context.isProviderInstalled();
      const errorContent = !installed
        ? 'ZCode is not installed. Install the ZCode desktop app or the zcode CLI, then try again.'
        : error.message;

      ws.send(createNormalizedMessage({ kind: 'error', content: errorContent, sessionId: capturedSessionId || sessionId || null, provider: 'zcode' }));
      if (!completeSent && !zcodeProcess.aborted) {
        completeSent = true;
        ws.send(createCompleteMessage({ provider: 'zcode', sessionId: capturedSessionId || sessionId || null, exitCode: 1 }));
      }
      notifyTerminalState({ error });

      settleOnce(() => reject(error));
    });

    // Close stdin since ZCode doesn't need interactive input
    zcodeProcess.stdin.end();
  });
}

function abortZcodeSession(sessionId) {
  const process = activeZcodeProcesses.get(sessionId);
  if (process) {
    console.log(`Aborting ZCode session: ${sessionId}`);
    // The abort handler sends the terminal complete (aborted: true); flag the
    // process so its close handler does not emit a second one.
    process.aborted = true;
    process.kill('SIGTERM');
    activeZcodeProcesses.delete(sessionId);
    return true;
  }
  return false;
}

function isZcodeSessionActive(sessionId) {
  return activeZcodeProcesses.has(sessionId);
}

function getActiveZcodeSessions() {
  return Array.from(activeZcodeProcesses.keys());
}

export const zcodeRuntime = {
  run: spawnZcode,
  abort: abortZcodeSession,
};

export {
  spawnZcode,
  abortZcodeSession,
  isZcodeSessionActive,
  getActiveZcodeSessions
};
