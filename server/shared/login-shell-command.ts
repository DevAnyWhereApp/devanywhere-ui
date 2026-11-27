import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { isCommandRunnable, type CommandRunnableDependencies } from '@/shared/utils.js';

/**
 * Resolves agent CLI commands (`claude`, `codex`, `opencode`, `cursor-agent`)
 * against the PATH the *user* actually has, and caches the answer.
 *
 * The failure this exists for: under a launchd/systemd service the process
 * PATH is the platform default (`/usr/bin:/bin:...`) with no nvm, Homebrew or
 * `~/.local/bin` entries, so every probe and every bare-name spawn missed CLIs
 * that work fine in the user's terminal — chat died with "native binary not
 * found at claude" on machines where `claude` was installed. The resolution
 * order below asks the process PATH first (zero cost, unchanged behavior for
 * interactive runs), then the user's login shell (`<shell> -lic`, which sources
 * the rc files nvm/Homebrew write into), then — on Windows — the persistent
 * user `Path` from the registry, which a service process never inherits.
 *
 * Probe and spawn must never disagree, so both sides consume this one
 * resolver: `childSearchPath` carries the PATH the hit came from, and callers
 * hand it to the spawned child so npm launchers (whose `#!/usr/bin/env node`
 * shebang needs `node` on PATH) and the agent's own subprocesses resolve too.
 *
 * Resolutions are cached: a hit is kept for the process lifetime, a miss for
 * `MISS_CACHE_TTL_MS` — long enough that a status poll never shells out twice
 * in a row, short enough that a CLI installed mid-session is picked up without
 * a restart.
 */

/** How long a not-found answer is reused before the next probe shells out. */
const MISS_CACHE_TTL_MS = 60_000;

/** Bound on a login shell start; a hung rc file must not stall the caller. */
const LOGIN_SHELL_TIMEOUT_MS = 8_000;

/** Sentinel frame around the login shell's answer, immune to rc-file noise. */
const CMD_MARK = '__DVA_CMD__';
const PATH_MARK = '__DVA_PATH__';
const END_MARK = '__DVA_END__';

export type AgentCommandSource = 'process-path' | 'login-shell' | 'windows-user-path' | 'not-found';

/**
 * What the resolver found for one command. `executablePath` is absolute and
 * verified to exist; `childSearchPath` is the PATH value to hand the child
 * process, or null when the hit came from the process's own PATH (in which
 * case the inherited environment is already correct).
 */
export type AgentCommandResolution = {
  executablePath: string | null;
  childSearchPath: string | null;
  source: AgentCommandSource;
};

export type ResolveAgentCommandDependencies = {
  accessSync?: typeof fs.accessSync;
  env?: NodeJS.ProcessEnv;
  execFileSync?: typeof execFileSync;
  existsSync?: typeof fs.existsSync;
  /** Clock, injectable so cache-TTL tests need no sleeping. */
  nowMs?: () => number;
  platform?: NodeJS.Platform;
  /** Overrides the login shell; defaults to `$SHELL`, then platform fallbacks. */
  shell?: string;
};

type ResolvedDependencies = Required<ResolveAgentCommandDependencies>;

const NOT_FOUND: AgentCommandResolution = {
  executablePath: null,
  childSearchPath: null,
  source: 'not-found',
};

const resolutionCache = new Map<string, { resolution: AgentCommandResolution; expiresAt: number }>();

/**
 * Drops every cached resolution. Tests use it between cases; production code
 * has no reason to call it (a hit is meant to live as long as the process).
 */
export function clearAgentCommandCache(): void {
  resolutionCache.clear();
}

function resolveDependencies(overrides: ResolveAgentCommandDependencies): ResolvedDependencies {
  return {
    accessSync: overrides.accessSync ?? fs.accessSync,
    env: overrides.env ?? process.env,
    execFileSync: overrides.execFileSync ?? execFileSync,
    existsSync: overrides.existsSync ?? fs.existsSync,
    nowMs: overrides.nowMs ?? Date.now,
    platform: overrides.platform ?? process.platform,
    shell: overrides.shell ?? '',
  };
}

function getPathApi(platform: NodeJS.Platform): path.PlatformPath {
  return platform === 'win32' ? path.win32 : path.posix;
}

/** `path.delimiter` follows the host; the delimiter must follow the *target* platform. */
function getPathDelimiter(platform: NodeJS.Platform): string {
  return platform === 'win32' ? ';' : ':';
}

function getPathEnvKey(env: NodeJS.ProcessEnv): string {
  return Object.keys(env).find((key) => key.toLowerCase() === 'path') || 'PATH';
}

function isExecutable(candidate: string, deps: ResolvedDependencies): boolean {
  try {
    deps.accessSync(candidate, fs.constants.X_OK);
    return true;
  } catch {
    return false;
  }
}

function searchPathEntries(command: string, searchPath: string, deps: ResolvedDependencies): string | null {
  const pathApi = getPathApi(deps.platform);
  const extensions = deps.platform === 'win32'
    ? ['', ...(deps.env.PATHEXT ?? '.COM;.EXE;.BAT;.CMD').split(';').filter(Boolean)]
    : [''];
  for (const directory of searchPath.split(getPathDelimiter(deps.platform)).filter(Boolean)) {
    for (const extension of extensions) {
      const candidate = pathApi.join(directory, command + extension);
      if (isExecutable(candidate, deps)) {
        return candidate;
      }
    }
  }
  return null;
}

/**
 * Shells the login-shell lookup is attempted with, first entry first: the
 * user's declared shell when it exists, then the platform's usual ones. zsh
 * leads on macOS because nvm's init lands in ~/.zshrc, which only an
 * interactive zsh sources — a bash fallback there would report not-installed
 * on a fully working machine.
 */
function loginShellCandidates(deps: ResolvedDependencies): string[] {
  const declared = deps.shell || deps.env.SHELL?.trim() || '';
  const fallbacks = deps.platform === 'darwin'
    ? ['/bin/zsh', '/bin/bash', '/bin/sh']
    : ['/bin/bash', '/bin/zsh', '/bin/sh'];
  const seen = new Set<string>();
  return [declared, ...fallbacks].filter((candidate) => {
    if (!candidate || seen.has(candidate) || !deps.existsSync(candidate)) return false;
    seen.add(candidate);
    return true;
  });
}

/** Minimal quoting for embedding an internal constant command name in `-c`. */
function shellQuote(value: string): string {
  return `"${value.replace(/(["\\$`])/g, '\\$1')}"`;
}

/**
 * Asks a login shell for the command's location and its PATH in one run.
 * `-i` is load-bearing: nvm's init lives in ~/.zshrc / ~/.bashrc, which only
 * interactive shells source. The sentinel framing keeps rc-file noise (motd,
 * update banners) from corrupting the parse.
 */
function resolveViaLoginShell(command: string, deps: ResolvedDependencies): AgentCommandResolution {
  const script = `p=$(command -v -- ${shellQuote(command)} 2>/dev/null); printf '%s' "${CMD_MARK}\${p}${PATH_MARK}\${PATH}${END_MARK}"`;
  for (const shell of loginShellCandidates(deps)) {
    let output: string;
    try {
      output = deps.execFileSync(shell, ['-lic', script], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
        timeout: LOGIN_SHELL_TIMEOUT_MS,
        windowsHide: true,
      }) as unknown as string;
    } catch {
      continue;
    }
    const cmdEnd = output.indexOf(CMD_MARK);
    const pathStart = cmdEnd < 0 ? -1 : output.indexOf(PATH_MARK, cmdEnd + CMD_MARK.length);
    const pathEnd = pathStart < 0 ? -1 : output.indexOf(END_MARK, pathStart + PATH_MARK.length);
    if (cmdEnd < 0 || pathStart < 0 || pathEnd < 0) continue;
    const resolved = output.slice(cmdEnd + CMD_MARK.length, pathStart).trim();
    const shellPath = output.slice(pathStart + PATH_MARK.length, pathEnd).trim();
    if (resolved && isExecutable(resolved, deps)) {
      return { executablePath: resolved, childSearchPath: shellPath || null, source: 'login-shell' };
    }
    // A shell that ran and answered "nothing" has given the user's real PATH;
    // falling through to the next shell would only find installs the user does
    // not use. (A shell that *errored* is different — the catch above moves on.)
    return NOT_FOUND;
  }
  return NOT_FOUND;
}

/**
 * The Windows half of the story: a service process inherits the system PATH
 * but not the user's persistent one, which is where npm-global shims live.
 * Reads `HKCU\Environment\Path`, merges it after the process PATH, and
 * searches the union.
 */
function resolveViaWindowsUserPath(command: string, deps: ResolvedDependencies): AgentCommandResolution {
  let output: string;
  try {
    // reg.exe echoes values in the console OEM codepage too; the same
    // mojibake hazard as the where.exe lookup (see claude-cli-path.ts) — a
    // literal C:\Users\dev entry must survive as UTF-8 in the merged PATH.
    output = deps.execFileSync('cmd.exe', ['/d', '/s', '/c', 'chcp 65001>nul & reg query HKCU\\Environment /v Path'], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      timeout: 5_000,
      windowsHide: true,
    }) as unknown as string;
  } catch {
    return NOT_FOUND;
  }
  const match = output.match(/^\s*Path\s+REG_(?:EXPAND_)?SZ\s+(.*)$/im);
  if (!match) return NOT_FOUND;
  const userPath = match[1].trim().replace(/%([^%]+)%/g, (_all, name: string) => {
    const key = Object.keys(deps.env).find((envKey) => envKey.toLowerCase() === name.toLowerCase());
    return key ? deps.env[key] ?? '' : '';
  });

  const processKey = getPathEnvKey(deps.env);
  const delimiter = getPathDelimiter(deps.platform);
  const processEntries = (deps.env[processKey] ?? '').split(delimiter).filter(Boolean);
  const seen = new Set(processEntries.map((entry) => entry.toLowerCase()));
  const merged = [...processEntries];
  for (const entry of userPath.split(';').filter(Boolean)) {
    if (!seen.has(entry.toLowerCase())) {
      seen.add(entry.toLowerCase());
      merged.push(entry);
    }
  }
  const mergedPath = merged.join(delimiter);

  const hit = searchPathEntries(command, mergedPath, deps);
  if (!hit) return NOT_FOUND;
  return { executablePath: hit, childSearchPath: mergedPath, source: 'windows-user-path' };
}

/**
 * Resolves an agent CLI command to the absolute executable the runtime should
 * spawn, searching the process PATH, then the user's login shell (macOS/Linux),
 * then the persistent user Path (Windows). Answers are cached; see the module
 * header for the contract.
 *
 * Consumers: `claude-cli-path.ts` and `codex-cli-path.ts` (probe and launch
 * resolution), the opencode/cursor runtime providers (`planAgentSpawn`), and
 * `isAgentCommandRunnable` below.
 */
export function resolveAgentCommand(
  command: string,
  dependencyOverrides: ResolveAgentCommandDependencies = {},
): AgentCommandResolution {
  const deps = resolveDependencies(dependencyOverrides);
  const cacheKey = command;
  const cached = resolutionCache.get(cacheKey);
  if (cached && cached.expiresAt > deps.nowMs()) {
    return cached.resolution;
  }

  let resolution = NOT_FOUND;
  const processHit = searchPathEntries(command, deps.env[getPathEnvKey(deps.env)] ?? '', deps);
  if (processHit) {
    resolution = { executablePath: processHit, childSearchPath: null, source: 'process-path' };
  } else if (deps.platform === 'win32') {
    resolution = resolveViaWindowsUserPath(command, deps);
  } else {
    resolution = resolveViaLoginShell(command, deps);
  }

  resolutionCache.set(cacheKey, {
    resolution,
    expiresAt: resolution.executablePath ? Number.POSITIVE_INFINITY : deps.nowMs() + MISS_CACHE_TTL_MS,
  });
  return resolution;
}

/**
 * Returns `env` with its PATH entry replaced by `searchPath`, preserving the
 * existing key's spelling (`Path` vs `PATH`). Returns the input unchanged when
 * there is nothing to apply, so callers can use the result unconditionally.
 *
 * Consumers: the provider runtimes, which hand the result to the spawned
 * agent so npm launchers and the agent's own subprocesses see the user's PATH.
 */
export function applyAgentSearchPath(
  env: NodeJS.ProcessEnv,
  searchPath: string | null,
): NodeJS.ProcessEnv {
  if (!searchPath) return env;
  return { ...env, [getPathEnvKey(env)]: searchPath };
}

export type IsAgentCommandRunnableDependencies = ResolveAgentCommandDependencies
  & Omit<CommandRunnableDependencies, 'env'>;

/**
 * Answers "can this agent CLI really launch", resolving it against the user's
 * PATH first and probing the resolved executable with that PATH — the service
 * process's own PATH proves nothing either way.
 *
 * Consumers: the opencode and cursor auth providers (as their default
 * `isCommandRunnable`), which report `installed` from exactly this fact.
 */
export function isAgentCommandRunnable(
  command: string,
  args: string[] = ['--version'],
  dependencyOverrides: IsAgentCommandRunnableDependencies = {},
): boolean {
  const resolution = resolveAgentCommand(command, dependencyOverrides);
  if (!resolution.executablePath) return false;
  const env = applyAgentSearchPath(dependencyOverrides.env ?? process.env, resolution.childSearchPath);
  return isCommandRunnable(resolution.executablePath, args, {
    env,
    execPath: dependencyOverrides.execPath,
    spawnSync: dependencyOverrides.spawnSync,
  });
}

/**
 * One spawn decision for the provider runtimes that exec an agent CLI
 * themselves (opencode, cursor): what to spawn, what to prepend to its
 * arguments, and the environment to hand it. A JavaScript launcher runs
 * through the current Node, mirroring what the SDKs do with it, because a
 * `.js` is not directly executable and its `env node` shebang would need a
 * node on PATH even with the resolution in hand.
 */
export type AgentSpawnPlan = {
  file: string;
  argsPrefix: string[];
  env: NodeJS.ProcessEnv;
  /** False when nothing resolved and the plan is the legacy bare-name passthrough. */
  found: boolean;
};

const SCRIPT_LAUNCHER_EXTENSIONS = ['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx'];

/**
 * Consumers: the opencode and cursor runtime providers' spawn sites.
 */
export function planAgentSpawn(
  command: string,
  options: { env?: NodeJS.ProcessEnv; deps?: ResolveAgentCommandDependencies & { execPath?: string } } = {},
): AgentSpawnPlan {
  const baseEnv = options.env ?? process.env;
  const resolution = resolveAgentCommand(command, options.deps ?? {});
  if (!resolution.executablePath) {
    return { file: command, argsPrefix: [], env: baseEnv, found: false };
  }
  const env = applyAgentSearchPath(baseEnv, resolution.childSearchPath);
  const isScript = SCRIPT_LAUNCHER_EXTENSIONS.some((extension) =>
    resolution.executablePath!.toLowerCase().endsWith(extension));
  if (isScript) {
    return { file: options.deps?.execPath ?? process.execPath, argsPrefix: [resolution.executablePath], env, found: true };
  }
  return { file: resolution.executablePath, argsPrefix: [], env, found: true };
}
