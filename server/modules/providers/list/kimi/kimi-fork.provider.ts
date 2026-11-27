import { spawn } from 'node:child_process';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { applyAgentSearchPath } from '@/shared/login-shell-command.js';
import type { IProviderFork } from '@/shared/interfaces.js';
import {
  getKimiWireTranscriptPath,
  parseKimiSessionIndex,
} from '@/modules/providers/list/kimi/kimi-sessions.provider.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';
import { AppError, readOptionalString } from '@/shared/utils.js';

type KimiForkCommandResult = { code: number | null; stdout: string; stderr: string };

type KimiForkDependencies = {
  /**
   * Resolves the `kimi` binary (shared with the auth/runtime facets via
   * `@/shared/kimi-cli-path.js`); tests inject the fixture availability.
   */
  resolveKimiRuntime: () => ProviderRuntimeAvailability;
  /**
   * Runs the fork command and collects its output. Defaults to a real spawn;
   * tests inject a stub so no test shells out to a real kimi.
   */
  runCommand?: (
    file: string,
    args: string[],
    options: { cwd: string; env: Record<string, string | undefined>; timeoutMs: number },
  ) => Promise<KimiForkCommandResult>;
  /**
   * How long the fork CLI may run before it is killed and the fork fails.
   * A hung fork must not wedge the HTTP route that called it. Measured forks
   * land in ~1.5–3s; the default leaves two orders of magnitude.
   */
  forkCommandTimeoutMs?: number;
  /** Env seam for the `KIMI_CODE_HOME` override; also handed to the child. */
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
};

/**
 * Script-launcher extensions that must run through the current node instead of
 * being spawned directly — the same plan the ACP client applies to `kimi acp`.
 */
const SCRIPT_LAUNCHER_EXTENSIONS = ['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx'];

const scriptLauncherPlan = (executablePath: string): { file: string; argsPrefix: string[] } => {
  const isScript = SCRIPT_LAUNCHER_EXTENSIONS.some((extension) =>
    executablePath.toLowerCase().endsWith(extension));
  if (isScript) {
    return { file: process.execPath, argsPrefix: [executablePath] };
  }
  return { file: executablePath, argsPrefix: [] };
};

/** A fork is a file copy plus an index append (measured ~1.5–3s); 60s is the wedge guard. */
const DEFAULT_FORK_COMMAND_TIMEOUT_MS = 60_000;

const runForkCommand = (
  file: string,
  args: string[],
  options: { cwd: string; env: Record<string, string | undefined>; timeoutMs: number },
): Promise<KimiForkCommandResult> =>
  new Promise((resolve) => {
    const child = spawn(file, args, { cwd: options.cwd, env: options.env, stdio: ['ignore', 'pipe', 'pipe'] });
    let stdout = '';
    let stderr = '';
    let settled = false;
    const settle = (value: KimiForkCommandResult) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };
    const timer = setTimeout(() => {
      stderr += `fork command timed out after ${options.timeoutMs}ms`;
      child.kill();
      settle({ code: null, stdout, stderr });
    }, options.timeoutMs);
    child.stdout?.on('data', (chunk) => {
      stdout += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      stderr += String(chunk);
    });
    child.on('error', (error) => settle({ code: null, stdout, stderr: `${stderr}${error.message}` }));
    child.on('exit', (code) => settle({ code, stdout, stderr }));
  });

/** The measured CLI success line: `Forked to <sessionId> ("<title>") in <n>ms`. */
const FORKED_TO_PATTERN = /Forked to\s+(\S+)/;

const forkFailed = (message: string): AppError =>
  new AppError(message, { code: 'FORK_FAILED', statusCode: 502 });

/**
 * Branches a Kimi conversation by invoking the kimi CLI's own fork command.
 *
 * Channel choice (【实测 2026-11-07 spike, real `kimi acp` 2.5.1 on this
 * machine】): ACP `session/fork` works only inside the process that created
 * the session — a fresh `kimi acp` answers both `session/fork` and
 * `session/load` for any disk session with `Unknown sessionId`, whether or
 * not `mcpServers` is supplied and whether or not the workspace is registered
 * in `projects.json`. Forking a *past* session is the only fork the app
 * performs, and the CLI channel handles exactly that: `kimi fork <id> --cwd
 * <dir> -y` forks the whole conversation, appends the new session to
 * `session_index.jsonl`, copies the transcript to
 * `sessions/wd_<w>/session_<id>/agents/main/wire.jsonl`, and records
 * `forkedFrom` in the copy's `state.json` — all measured.
 *
 * There is no prefix-cut primitive on this channel: the fork is always the
 * whole conversation, so a requested `upToAnchorId` is deliberately ignored
 * (the Codex facet ignores a finer cut for the same reason). `title` is also
 * not forwarded: the CLI names the copy `Fork: <source title>` itself, and
 * the sidebar name lives in this app's own session row.
 */
export class KimiForkProvider implements IProviderFork {
  private readonly resolveKimiRuntime: () => ProviderRuntimeAvailability;
  private readonly runCommand: (
    file: string,
    args: string[],
    options: { cwd: string; env: Record<string, string | undefined>; timeoutMs: number },
  ) => Promise<KimiForkCommandResult>;
  private readonly forkCommandTimeoutMs: number;
  private readonly env: NodeJS.ProcessEnv;
  private readonly homedir: () => string;

  constructor(dependencies: KimiForkDependencies) {
    this.resolveKimiRuntime = dependencies.resolveKimiRuntime;
    this.runCommand = dependencies.runCommand ?? runForkCommand;
    this.forkCommandTimeoutMs = dependencies.forkCommandTimeoutMs ?? DEFAULT_FORK_COMMAND_TIMEOUT_MS;
    this.env = dependencies.env ?? process.env;
    this.homedir = dependencies.homedir ?? os.homedir;
  }

  async forkSession(input: {
    providerSessionId: string;
    jsonlPath: string;
    projectPath: string;
    upToAnchorId?: string;
    title?: string;
  }): Promise<{ providerSessionId: string; jsonlPath: string }> {
    const availability = this.resolveKimiRuntime();
    if (!availability.available) {
      throw forkFailed(`Kimi could not fork the session: ${availability.detail}`);
    }

    const { file, argsPrefix } = scriptLauncherPlan(availability.executablePath);
    // The child must see the same kimi home this facet resolves its index
    // from, or the CLI would fork a session from the user's real home. The
    // login-shell search PATH travels along so the binary and its children
    // resolve under a service process's stripped PATH (the client's rule).
    const childEnv = applyAgentSearchPath(
      { ...process.env, ...this.env },
      availability.childSearchPath ?? null,
    ) as Record<string, string | undefined>;

    const result = await this.runCommand(file, [...argsPrefix, 'fork', input.providerSessionId, '--cwd', input.projectPath, '-y'], {
      cwd: input.projectPath,
      env: childEnv,
      timeoutMs: this.forkCommandTimeoutMs,
    });

    if (result.code !== 0) {
      const lastStderrLine = result.stderr.trim().split('\n').slice(-1)[0];
      throw forkFailed(
        `Kimi fork exited with code ${result.code ?? 'null'}${lastStderrLine ? `: ${lastStderrLine}` : ''}`,
      );
    }

    const forkedSessionId = result.stdout.match(FORKED_TO_PATTERN)?.[1];
    if (!forkedSessionId) {
      throw forkFailed('Kimi fork succeeded but its output did not name the new session.');
    }

    // Confirmed rather than assumed: the caller is about to write a database
    // row claiming this file exists (measured: the CLI writes the index entry
    // and the copied transcript before it exits).
    const transcriptPath = await this.resolveForkedTranscriptPath(forkedSessionId);
    try {
      if (!(await fsp.stat(transcriptPath)).isFile()) {
        throw new Error('not a file');
      }
    } catch {
      throw forkFailed('Kimi reported a fork but wrote no transcript for it.');
    }

    return { providerSessionId: forkedSessionId, jsonlPath: transcriptPath };
  }

  /**
   * Resolves the forked session's wire transcript through
   * `$KIMI_CODE_HOME/session_index.jsonl` — the index entry carries the
   * `wd_<workspace>` directory name whose hash this facet cannot recompute.
   */
  private async resolveForkedTranscriptPath(forkedSessionId: string): Promise<string> {
    try {
      const content = await fsp.readFile(path.join(this.resolveKimiHome(), 'session_index.jsonl'), 'utf8');
      for (const line of content.split(/\r?\n/)) {
        const entry = parseKimiSessionIndex(line);
        if (entry?.sessionId === forkedSessionId) {
          return getKimiWireTranscriptPath(entry.sessionDir);
        }
      }
    } catch {
      // A missing or unreadable index falls through to the failure below.
    }
    throw forkFailed(`Kimi forked the session but the new session "${forkedSessionId}" was not indexed.`);
  }

  /** `$KIMI_CODE_HOME`, else `~/.kimi-code` — the same seam every kimi facet resolves. */
  private resolveKimiHome(): string {
    const override = readOptionalString(this.env.KIMI_CODE_HOME);
    return override ?? path.join(this.homedir(), '.kimi-code');
  }
}
