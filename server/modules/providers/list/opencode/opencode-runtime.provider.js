import fsSync from 'node:fs';

import crossSpawn from 'cross-spawn';
import Database from 'better-sqlite3';

import {
  appendFilesInputTag,
  appendImagesInputTag,
  normalizeAttachmentDescriptors
} from '@/shared/image-attachments.js';
import { planAgentSpawn } from '@/shared/login-shell-command.js';
import { notifyRunFailed, notifyRunStopped } from '@/modules/notifications/index.js';
import { dvaOpenCodeSourceConfig, dvaSourceRegistryService } from '@/modules/dva/index.js';
import { createCompleteMessage, createNormalizedMessage, flattenPromptForWindowsShell, getOpenCodeDatabasePath, stripAnsiSequences } from '@/shared/utils.js';

// cross-spawn resolves .cmd shims/PATHEXT on Windows and delegates to
// child_process.spawn everywhere else.
const spawnFunction = crossSpawn;

const activeOpenCodeProcesses = new Map();

// opencode v2.2.5's `run` subcommand has no `--dir` flag and exits with the
// signature below before any network (measured, e2e-leg-report §3.3); older
// CLIs accept it for Linux workspace ownership. The patterns match the --dir
// spelling specifically, so any other unknown-flag error never triggers the
// once-per-run degradation retry.
const DIR_FLAG_FAILURE_PATTERNS = [
  /unrecognized flag:\s*--dir\b/i,
  /unknown option\s+['"]?--dir\b/i,
];

const isDirFlagFailure = (text = '') =>
  typeof text === 'string' && DIR_FLAG_FAILURE_PATTERNS.some((pattern) => pattern.test(text));

/**
 * Maps the UI permission mode onto OpenCode's non-interactive controls.
 *
 * OpenCode has no single "permission mode" flag; each mode uses a different
 * lever of the `opencode run` CLI (verified against v1.17.13):
 * - plan              → the built-in read-only `plan` agent (`--agent plan`).
 * - bypassPermissions → `--auto`, which auto-approves every permission that
 *                       is not explicitly denied in the user's config.
 * - acceptEdits       → the OPENCODE_PERMISSION env var, whose JSON body the
 *                       CLI merges into its permission config. Forcing
 *                       `edit: allow` guarantees file edits go through while
 *                       every other rule stays under the user's own config.
 * - default           → nothing; the user's opencode.json governs. In
 *                       non-interactive `run` mode any `ask` rule is denied.
 *
 * Exported for tests only.
 */
export function resolveOpenCodePermissionOptions(permissionMode) {
  switch (permissionMode) {
    case 'plan':
      return { args: ['--agent', 'plan'], env: {} };
    case 'bypassPermissions':
      return { args: ['--auto'], env: {} };
    case 'acceptEdits':
      return { args: [], env: { OPENCODE_PERMISSION: JSON.stringify({ edit: 'allow' }) } };
    default:
      return { args: [], env: {} };
  }
}

function resolveOpenCodeEffort(model, effort, modelsDefinition) {
  const selectedModel = modelsDefinition?.OPTIONS?.find((option) => option.value === model);
  const allowedEfforts = selectedModel?.effort?.values?.map((value) => value.value) || [];
  return typeof effort === 'string' && effort !== 'default' && allowedEfforts.includes(effort)
    ? effort
    : undefined;
}

/**
 * Model-source registry (model_sources table) resolution for one run.
 *
 * A hit is served through a DevAnyWhere-generated opencode config declaring a
 * synthetic `dva_src_<id>` provider (@ai-sdk/openai-compatible dialect): the
 * spawn env gets OPENCODE_CONFIG=<generated file> plus the per-source key env
 * var, and `--model` is rewritten to `dva_src_<id>/<model>` so the CLI routes
 * the run at our provider instead of the user's own config. The api key only
 * ever travels as a child-env value (DVA_SRC_<id>_KEY); the config file itself
 * carries the `{env:...}` reference (api_key 三不). A resumed session may
 * already carry the composed `dva_src_<id>/<model>` form — the registry
 * lookup uses the bare model name and the rewrite stays idempotent. A miss
 * (or any failure) returns null and the spawn stays exactly as before.
 * 【实测 2026-11-05, opencode v2.2.5】OPENCODE_CONFIG is honored: with it set,
 * a run against a local capture server received `Authorization: Bearer
 * $DVA_SRC_1_KEY` at <baseURL>/v1/chat/completions (401 surfaced as
 * provider.auth). Caveat recorded for the spawn env: v2's `opencode run`
 * delegates to a background `serve --service` daemon when one is running, and
 * the daemon's env predates our injection — only `--standalone` runs read the
 * spawned child's env (task-6 report, concern C1).
 */
function resolveOpenCodeSourceInjection(resolvedModel) {
  try {
    if (!resolvedModel || typeof resolvedModel !== 'string') {
      return null;
    }
    const bareModel = resolvedModel.replace(/^dva_src_[^/]+\//, '');
    const source = dvaSourceRegistryService.findSourceForModel('openai', bareModel);
    if (!source?.openaiBaseUrl) {
      return null;
    }
    const generated = dvaOpenCodeSourceConfig(source);
    if (!generated) {
      return null;
    }
    return {
      env: { ...generated.env, OPENCODE_CONFIG: generated.configPath },
      model: `dva_src_${source.id}/${bareModel}`,
    };
  } catch {
    return null;
  }
}

function readOpenCodeSessionId(event) {
  if (!event || typeof event !== 'object') {
    return null;
  }

  return event.sessionID || event.sessionId || null;
}

function readOpenCodeTokenUsage(sessionId) {
  const dbPath = getOpenCodeDatabasePath();
  if (!sessionId || !fsSync.existsSync(dbPath)) {
    return null;
  }

  let db = null;
  try {
    db = new Database(dbPath, { readonly: true, fileMustExist: true });
    const columns = db.prepare('PRAGMA table_info(session)').all();
    const columnNames = new Set(columns.map((column) => column.name));
    const requiredColumns = ['tokens_input', 'tokens_output', 'tokens_reasoning', 'tokens_cache_read', 'tokens_cache_write'];
    if (!requiredColumns.every((column) => columnNames.has(column))) {
      return null;
    }

    const row = db.prepare(`
      SELECT
        tokens_input AS inputTokens,
        tokens_output AS outputTokens,
        tokens_reasoning AS reasoningTokens,
        tokens_cache_read AS cacheReadTokens,
        tokens_cache_write AS cacheWriteTokens
      FROM session
      WHERE id = ?
    `).get(sessionId);

    if (!row) {
      return null;
    }

    const inputTokens = Number(row.inputTokens || 0) + Number(row.cacheReadTokens || 0);
    const outputTokens = Number(row.outputTokens || 0);
    const used = Number(row.inputTokens || 0)
      + outputTokens
      + Number(row.reasoningTokens || 0)
      + Number(row.cacheReadTokens || 0)
      + Number(row.cacheWriteTokens || 0);
    if (used <= 0) {
      return null;
    }

    return {
      used,
      inputTokens,
      outputTokens,
      breakdown: {
        input: inputTokens,
        output: outputTokens,
      },
    };
  } catch {
    return null;
  } finally {
    if (db) {
      db.close();
    }
  }
}

async function spawnOpenCode(command, options = {}, ws, context) {
  return new Promise((resolve, reject) => {
    const {
      sessionId,
      projectPath,
      cwd,
      model,
      effort,
      sessionSummary,
      images,
      files,
      permissionMode
    } = options;
    // Callers pass the stable app session id; the CLI resumes with the
    // provider-native id recorded on the session row.
    const providerSessionId = context.resolveProviderSessionId(sessionId);
    const workingDir = cwd || projectPath || process.cwd();
    // Process-map key: the app session id when the caller supplied one, so
    // abort-by-app-id always works.
    const processKey = sessionId || Date.now().toString();
    let capturedSessionId = providerSessionId;
    let sessionCreatedSent = false;
    let opencodeProcess = null;
    // `--dir` degradation state (cursor trust-retry shape): when the CLI
    // rejects the flag, the run respawns once without it; the flag is then
    // gone from argv, so the retry can never loop.
    let hasRetriedWithoutDirFlag = false;
    // Unified lifecycle contract: exactly one terminal `complete` per run
    // (close and error handlers can both fire for spawn failures).
    let completeSent = false;

    // Unified lifecycle contract: exactly one terminal notification per run —
    // the initial attempt returns before notifying when the retry takes over.
    let terminalNotificationSent = false;

    const notifyTerminalState = ({ code = null, error = null } = {}) => {
      if (terminalNotificationSent) {
        return;
      }

      terminalNotificationSent = true;
      // Notifications are app-facing, so they carry the app session id.
      const finalSessionId = sessionId || capturedSessionId || processKey;
      if (code === 0 && !error) {
        notifyRunStopped({
          userId: ws?.userId || null,
          provider: 'opencode',
          sessionId: finalSessionId,
          sessionName: sessionSummary,
          stopReason: 'completed',
        });
        return;
      }

      notifyRunFailed({
        userId: ws?.userId || null,
        provider: 'opencode',
        sessionId: finalSessionId,
        sessionName: sessionSummary,
        error: error || `OpenCode CLI exited with code ${code}`,
      });
    };

    const registerSession = (nextSessionId) => {
      if (!nextSessionId || capturedSessionId === nextSessionId) {
        return;
      }

      capturedSessionId = nextSessionId;
      // Legacy/direct callers without an app session id re-key the process
      // under the provider-native id once it is known.
      if (!sessionId && processKey !== capturedSessionId && opencodeProcess) {
        activeOpenCodeProcesses.delete(processKey);
        activeOpenCodeProcesses.set(capturedSessionId, opencodeProcess);
      }
      if (opencodeProcess) {
        opencodeProcess.sessionId = capturedSessionId;
      }

      if (ws.setSessionId && typeof ws.setSessionId === 'function') {
        ws.setSessionId(capturedSessionId);
      }

      if (!providerSessionId && !sessionCreatedSent) {
        sessionCreatedSent = true;
        ws.send(createNormalizedMessage({
          kind: 'session_created',
          newSessionId: capturedSessionId,
          sessionId: capturedSessionId,
          provider: 'opencode',
        }));
      }
    };

    const processOpenCodeOutputLine = (line) => {
      if (!line || !line.trim()) {
        return;
      }

      let response;
      try {
        response = JSON.parse(line);
      } catch {
        ws.send(createNormalizedMessage({
          kind: 'stream_delta',
          content: line,
          sessionId: capturedSessionId || sessionId || null,
          provider: 'opencode',
        }));
        return;
      }

      try {
        registerSession(readOpenCodeSessionId(response));
        const normalized = context.normalizeMessage(response, capturedSessionId || sessionId || null);
        for (const msg of normalized) {
          ws.send(msg);
        }
      } catch (error) {
        const errorContent = error instanceof Error ? error.message : String(error);
        console.error('[OpenCode] Failed to process JSON output:', errorContent);
        ws.send(createNormalizedMessage({
          kind: 'error',
          content: errorContent,
          sessionId: capturedSessionId || sessionId || null,
          provider: 'opencode',
        }));
      }
    };

    void context.resolveResumeModel(sessionId, model).then(async (resolvedModel) => {
      let effortModels = null;
      try {
        effortModels = await context.getProviderModels();
      } catch (error) {
        console.warn('[OpenCode] Unable to load provider models for effort validation:', error);
      }

      const resolvedEffort = resolveOpenCodeEffort(resolvedModel, effort, effortModels);
      // Registry hit → own generated config + prefixed model; miss → null and
      // every argv/env line below is byte-identical to the pre-registry build.
      const sourceInjection = resolveOpenCodeSourceInjection(resolvedModel);
      const args = ['run', '--format', 'json'];
      // OpenCode's `run` command owns workspace selection through `--dir`.
      // Relying on the child-process cwd alone is not enough on Linux, where
      // the CLI can still resolve the session under the server install dir.
      args.push('--dir', workingDir);
      if (providerSessionId) {
        args.push('--session', providerSessionId);
      }
      if (sourceInjection) {
        args.push('--model', sourceInjection.model);
      } else if (resolvedModel) {
        args.push('--model', resolvedModel);
      }
      if (resolvedEffort) {
        args.push('--variant', resolvedEffort);
      }
      const permissionOptions = resolveOpenCodePermissionOptions(permissionMode);
      args.push(...permissionOptions.args);
      const hasAttachments =
        normalizeAttachmentDescriptors(images).length > 0
        || normalizeAttachmentDescriptors(files).length > 0;
      if ((command && command.trim()) || hasAttachments) {
        // Image attachments ride along as an <images_input> path list appended
        // to the prompt; the session history reader strips the tag back out.
        // opencode is a .cmd shim on Windows, so the whole argument must be
        // newline-free or cmd.exe silently truncates it at the first newline.
        const promptWithAttachments = appendFilesInputTag(
          appendImagesInputTag(command?.trim() || '', images),
          files
        );
        args.push(flattenPromptForWindowsShell(promptWithAttachments));
      }

      // Resolve against the user's PATH (login shell), not the service's:
      // under launchd/systemd the process PATH cannot see the user's CLI. A
      // miss keeps the legacy bare name so the spawn error surfaces as before.
      const spawnPlan = planAgentSpawn('opencode', { env: { ...process.env, ...permissionOptions.env, ...(sourceInjection?.env || {}) } });

      // One spawn attempt of the run. The `--dir` degradation (below) respawns
      // through this function instead of duplicating the handler wiring.
      const runOpenCodeProcess = (attemptArgs, runReason) => {
        const isInitialAttempt = runReason === 'initial';
        let stdoutLineBuffer = '';
        // Set when this attempt's output carries the unknown-`--dir` signature;
        // read by the close handler to decide the one-shot retry.
        let sawDirFlagFailure = false;

        const processAttemptOutputLine = (line) => {
          if (!line || !line.trim()) {
            return;
          }

          // The initial attempt's unknown-flag failure is held back: the retry
          // (if the close handler schedules one) replaces this run, and
          // surfacing the doomed attempt's error would only show the user a
          // failure the retry already answered.
          if (isInitialAttempt && !hasRetriedWithoutDirFlag && isDirFlagFailure(line)) {
            sawDirFlagFailure = true;
            return;
          }

          processOpenCodeOutputLine(line);
        };

        opencodeProcess = spawnFunction(spawnPlan.file, [...spawnPlan.argsPrefix, ...attemptArgs], {
          cwd: workingDir,
          stdio: ['pipe', 'pipe', 'pipe'],
          env: spawnPlan.env,
        });

        activeOpenCodeProcesses.set(processKey, opencodeProcess);
        opencodeProcess.sessionId = processKey;
        opencodeProcess.stdin.end();

        opencodeProcess.stdout.on('data', (data) => {
          stdoutLineBuffer += data.toString();
          const completeLines = stdoutLineBuffer.split(/\r?\n/);
          stdoutLineBuffer = completeLines.pop() || '';

          completeLines.forEach((line) => {
            processAttemptOutputLine(line.trim());
          });
        });

        opencodeProcess.stderr.on('data', (data) => {
          // opencode styles its stderr for a terminal; the chat renders plain
          // text, so the escapes have to go before the text is surfaced. A chunk
          // that was styling only cleans down to nothing and is not an error.
          const stderrText = stripAnsiSequences(data.toString());
          if (!stderrText.trim()) {
            return;
          }

          if (isInitialAttempt && !hasRetriedWithoutDirFlag && isDirFlagFailure(stderrText)) {
            sawDirFlagFailure = true;
            return;
          }

          ws.send(createNormalizedMessage({
            kind: 'error',
            content: stderrText,
            sessionId: capturedSessionId || sessionId || null,
            provider: 'opencode',
          }));
        });

        opencodeProcess.on('close', async (code) => {
          const finalSessionId = sessionId || capturedSessionId || processKey;
          activeOpenCodeProcesses.delete(finalSessionId);
          activeOpenCodeProcesses.delete(processKey);

          if (stdoutLineBuffer.trim()) {
            processAttemptOutputLine(stdoutLineBuffer.trim());
            stdoutLineBuffer = '';
          }

          // `--dir` degradation: the CLI answered with the unknown-flag
          // signature (v2.2.5 measured, e2e-leg-report §3.3) and cannot own
          // workspace selection through the flag. Retry once without it — the
          // child cwd still points at the workspace — and warn exactly once
          // per run so repeated turns don't spam the console.
          const retryArgs = attemptArgs[3] === '--dir'
            ? ['run', '--format', 'json', ...attemptArgs.slice(5)]
            : attemptArgs;
          if (
            isInitialAttempt
            && !hasRetriedWithoutDirFlag
            && code !== 0
            && sawDirFlagFailure
            && retryArgs !== attemptArgs
          ) {
            hasRetriedWithoutDirFlag = true;
            console.warn('[OpenCode] CLI rejected --dir; retrying once without it (legacy opencode build)');
            runOpenCodeProcess(retryArgs, 'dir-flag-retry');
            return;
          }

          // OpenCode's own database is keyed by the provider-native id.
          const tokenBudget = readOpenCodeTokenUsage(capturedSessionId);
          if (tokenBudget) {
            ws.send(createNormalizedMessage({
              kind: 'status',
              text: 'token_budget',
              tokenBudget,
              sessionId: finalSessionId,
              provider: 'opencode',
            }));
          }

          // Terminal complete — skipped for aborted runs (abort-session
          // already sent the aborted complete on this run's behalf).
          if (!completeSent && !opencodeProcess.aborted) {
            completeSent = true;
            ws.send(createCompleteMessage({ provider: 'opencode', sessionId: finalSessionId, exitCode: code }));
          }

          if (code === 0) {
            notifyTerminalState({ code });
            resolve();
            return;
          }

          if (code === 127 || code === null) {
            const installed = await context.isProviderInstalled();
            if (!installed) {
              ws.send(createNormalizedMessage({
                kind: 'error',
                content: 'OpenCode CLI is not installed. Install it from https://opencode.ai/docs/',
                sessionId: finalSessionId,
                provider: 'opencode',
              }));
            }
          }

          notifyTerminalState({ code });
          reject(new Error(code === null ? 'OpenCode CLI process was terminated' : `OpenCode CLI exited with code ${code}`));
        });

        opencodeProcess.on('error', async (error) => {
          const finalSessionId = sessionId || capturedSessionId || processKey;
          activeOpenCodeProcesses.delete(finalSessionId);
          activeOpenCodeProcesses.delete(processKey);

          const installed = await context.isProviderInstalled();
          const errorContent = !installed
            ? 'OpenCode CLI is not installed. Install it from https://opencode.ai/docs/'
            : error.message;

          ws.send(createNormalizedMessage({
            kind: 'error',
            content: errorContent,
            sessionId: finalSessionId,
            provider: 'opencode',
          }));
          if (!completeSent && !opencodeProcess.aborted) {
            completeSent = true;
            ws.send(createCompleteMessage({ provider: 'opencode', sessionId: finalSessionId, exitCode: 1 }));
          }
          notifyTerminalState({ error });
          reject(error);
        });
      };

      runOpenCodeProcess(args, 'initial');
    }).catch(reject);
  });
}

function abortOpenCodeSession(sessionId) {
  const process = activeOpenCodeProcesses.get(sessionId);
  if (!process) {
    return false;
  }

  // The abort handler sends the terminal complete (aborted: true); flag the
  // process so its close handler does not emit a second one.
  process.aborted = true;
  process.kill('SIGTERM');
  activeOpenCodeProcesses.delete(sessionId);
  return true;
}

function isOpenCodeSessionActive(sessionId) {
  return activeOpenCodeProcesses.has(sessionId);
}

function getActiveOpenCodeSessions() {
  return Array.from(activeOpenCodeProcesses.keys());
}

export const opencodeRuntime = {
  run: spawnOpenCode,
  abort: abortOpenCodeSession,
};

export {
  spawnOpenCode,
  abortOpenCodeSession,
  isOpenCodeSessionActive,
  getActiveOpenCodeSessions,
};
