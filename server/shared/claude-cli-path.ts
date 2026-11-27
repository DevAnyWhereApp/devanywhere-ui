import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import {
  applyAgentSearchPath,
  resolveAgentCommand,
  type AgentCommandResolution,
} from '@/shared/login-shell-command.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';
import { isCommandRunnable, type CommandRunnableDependencies } from '@/shared/utils.js';

const DEFAULT_CLAUDE_COMMAND = 'claude';
const CLAUDE_SCRIPT_EXTENSIONS = new Set(['.cjs', '.js', '.jsx', '.mjs', '.ts', '.tsx']);
const CLAUDE_WRAPPER_SEGMENTS = ['node_modules', '@anthropic-ai', 'claude-code', 'bin', 'claude.exe'] as const;

export type ResolveClaudeCodeExecutablePathDependencies = {
  execFileSync?: typeof execFileSync;
  existsSync?: typeof fs.existsSync;
  platform?: NodeJS.Platform;
  readFileSync?: typeof fs.readFileSync;
  /** User-PATH (login shell / registry) resolution; injectable so tests need no shell. */
  resolveAgentCommand?: (command: string) => AgentCommandResolution;
};

function getPathApi(platform: NodeJS.Platform) {
  return platform === 'win32' ? path.win32 : path;
}

function stripWrappingQuotes(value: string): string {
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

function isPathLike(value: string): boolean {
  return value.includes('/') || value.includes('\\');
}

function resolveClaudeWrapperBinary(
  wrapperPath: string,
  deps: Required<ResolveClaudeCodeExecutablePathDependencies>,
): string | null {
  const pathApi = getPathApi(deps.platform);
  const directCandidate = pathApi.resolve(pathApi.dirname(wrapperPath), ...CLAUDE_WRAPPER_SEGMENTS);

  if (deps.existsSync(directCandidate)) {
    return directCandidate;
  }

  let content: string;
  try {
    content = deps.readFileSync(wrapperPath, 'utf8');
  } catch {
    return null;
  }

  const matches = content.matchAll(/["']([^"'\\\r\n]*claude\.exe)["']/gi);
  for (const match of matches) {
    const rawTarget = match[1]
      .replace(/^\$basedir[\\/]/i, '')
      .replace(/^%dp0%[\\/]/i, '')
      .replace(/^%~dp0[\\/]/i, '');
    const normalizedTarget = rawTarget.replace(/[\\/]/g, pathApi.sep);
    const candidate = pathApi.isAbsolute(normalizedTarget)
      ? normalizedTarget
      : pathApi.resolve(pathApi.dirname(wrapperPath), normalizedTarget);

    if (deps.existsSync(candidate)) {
      return candidate;
    }
  }

  return null;
}

/**
 * Windows has no PATH lookup to fall back on: the SDK spawns the path we hand
 * it with a raw `child_process.spawn`, which never consults PATH or PATHEXT.
 * A bare `claude` therefore fails with "native binary not found at claude"
 * even on a machine where the CLI is installed and on PATH, so an unresolved
 * default returns undefined and lets the SDK use its own bundled binary.
 */
function resolveWindowsClaudeExecutablePath(
  configuredPath: string,
  configuredExplicitly: boolean,
  deps: Required<ResolveClaudeCodeExecutablePathDependencies>,
): string | undefined {
  const pathApi = getPathApi(deps.platform);
  const extension = pathApi.extname(configuredPath).toLowerCase();
  const explicitPath = isPathLike(configuredPath) || pathApi.isAbsolute(configuredPath);
  // An explicit CLAUDE_CLI_PATH is the operator's call even when we cannot
  // verify it; only our own `claude` default defers to the SDK.
  const unresolved = configuredExplicitly ? configuredPath : undefined;

  if (CLAUDE_SCRIPT_EXTENSIONS.has(extension)) {
    return configuredPath;
  }

  if (explicitPath && extension === '.exe') {
    return configuredPath;
  }

  if (explicitPath) {
    return resolveClaudeWrapperBinary(configuredPath, deps) ?? unresolved;
  }

  try {
    // where.exe writes its result in the console OEM codepage (GBK on a
    // Chinese install); a bare execFileSync decodes it as UTF-8, so a CJK
    // profile dir (C:\Users\dev) came back as mojibake and every wrapper
    // probe ran against a path that does not exist. Route through cmd's
    // chcp 65001 so where emits UTF-8 regardless of the system locale.
    // The pattern stays unquoted: where.exe treats a quoted argument as a
    // literal pattern (`where "claude"` finds nothing — 【实测】dev-win);
    // the configured value is a bare command name, so no quoting is needed.
    const stdout = deps.execFileSync('cmd.exe', ['/d', '/s', '/c', `chcp 65001>nul & where ${configuredPath}`], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
      windowsHide: true,
    });
    const candidates = stdout
      .split(/\r?\n/)
      .map((entry) => entry.trim())
      .filter(Boolean);

    for (const candidate of candidates) {
      if (pathApi.extname(candidate).toLowerCase() === '.exe') {
        return candidate;
      }
    }

    for (const candidate of candidates) {
      const resolved = resolveClaudeWrapperBinary(candidate, deps);
      if (resolved) {
        return resolved;
      }
    }
  } catch {
    return unresolved;
  }

  return unresolved;
}

/**
 * The launch fact for one Claude query: the executable to hand the SDK plus
 * the search PATH the spawned child needs. `childSearchPath` is non-null only
 * when the executable was found off the process PATH (the user's login shell
 * or the Windows user registry Path): the SDK raw-spawns what we hand it, and
 * an npm launcher's `#!/usr/bin/env node` shebang needs a node on PATH that a
 * launchd/systemd service does not have.
 *
 * Consumers: the Claude runtime provider (spawn side) and `resolveClaudeRuntime`
 * below (probe side) — both read this one resolution so the status card and
 * the spawned process can never disagree.
 */
export type ClaudeCodeLaunch = {
  executablePath: string | undefined;
  childSearchPath: string | null;
};

export function resolveClaudeCodeLaunch(
  configuredPath: string | undefined = process.env.CLAUDE_CLI_PATH,
  dependencies: ResolveClaudeCodeExecutablePathDependencies = {},
): ClaudeCodeLaunch {
  const deps = {
    execFileSync: dependencies.execFileSync ?? execFileSync,
    existsSync: dependencies.existsSync ?? fs.existsSync,
    platform: dependencies.platform ?? process.platform,
    readFileSync: dependencies.readFileSync ?? fs.readFileSync,
    resolveAgentCommand: dependencies.resolveAgentCommand ?? resolveAgentCommand,
  };

  const configuredExplicitly = Boolean(stripWrappingQuotes(configuredPath || ''));
  const normalizedPath = stripWrappingQuotes(configuredPath || DEFAULT_CLAUDE_COMMAND);

  if (deps.platform === 'win32') {
    // The Windows branch resolves npm wrappers to the native exe the SDK's raw
    // spawn needs; a native binary has no shebang, so no PATH augmentation.
    return {
      executablePath: resolveWindowsClaudeExecutablePath(normalizedPath, configuredExplicitly, deps),
      childSearchPath: null,
    };
  }

  // An operator's path is their call; only bare command names get looked up.
  if (isPathLike(normalizedPath) || path.isAbsolute(normalizedPath)) {
    return { executablePath: normalizedPath, childSearchPath: null };
  }

  // A bare `claude` must resolve against the *user's* PATH. A service process
  // (launchd/systemd) runs with a stripped PATH, so probing only the inherited
  // one reported "not installed" on machines where the user's terminal finds
  // claude fine — and the SDK spawn then died with "native binary not found".
  const agentResolution = deps.resolveAgentCommand(normalizedPath);
  if (agentResolution.executablePath) {
    return {
      executablePath: agentResolution.executablePath,
      childSearchPath: agentResolution.childSearchPath,
    };
  }

  // Unresolved default: undefined lets the SDK fall back to its bundled binary;
  // an explicit bare name stays the operator's call, mirroring Windows.
  return {
    executablePath: configuredExplicitly ? normalizedPath : undefined,
    childSearchPath: null,
  };
}

/**
 * Resolves the Claude Code executable to hand the SDK.
 *
 * Returns undefined when no real executable could be found and the caller did
 * not configure one, which means "let the SDK pick its own bundled binary".
 */
export function resolveClaudeCodeExecutablePath(
  configuredPath: string | undefined = process.env.CLAUDE_CLI_PATH,
  dependencies: ResolveClaudeCodeExecutablePathDependencies = {},
): string | undefined {
  return resolveClaudeCodeLaunch(configuredPath, dependencies).executablePath;
}

const CLAUDE_SDK_PACKAGE = '@anthropic-ai/claude-agent-sdk';

export type ResolveClaudeRuntimeDependencies = ResolveClaudeCodeExecutablePathDependencies & {
  arch?: string;
  env?: NodeJS.ProcessEnv;
  /** Reports whether the resolved CLI really launches; injectable so tests need no CLI. */
  isRunnable?: (command: string) => boolean;
  /** Resolves the SDK's per-platform package, mirroring the SDK's own lookup. */
  resolvePackagedBinary?: (platform: NodeJS.Platform, arch: string) => string | null;
  spawnSync?: CommandRunnableDependencies['spawnSync'];
};

/**
 * Mirrors the SDK's own bundled-binary lookup (`PE()` in the SDK bundle): the
 * per-platform package, `claude` on Unix and `claude.exe` on Windows, with the
 * musl variant preferred on a musl host. Returns the first path that exists.
 */
function findPackagedClaudeBinary(
  platform: NodeJS.Platform,
  arch: string,
  dependencies: Required<Pick<ResolveClaudeCodeExecutablePathDependencies, 'existsSync'>>,
): string | null {
  const requireFromHere = createRequire(import.meta.url);
  const binaryName = platform === 'win32' ? 'claude.exe' : 'claude';
  const musl = platform === 'linux' && isMuslRuntime();
  const packageNames = platform === 'linux'
    ? (musl
      ? [`${CLAUDE_SDK_PACKAGE}-linux-${arch}-musl`, `${CLAUDE_SDK_PACKAGE}-linux-${arch}`]
      : [`${CLAUDE_SDK_PACKAGE}-linux-${arch}`, `${CLAUDE_SDK_PACKAGE}-linux-${arch}-musl`])
    : [`${CLAUDE_SDK_PACKAGE}-${platform}-${arch}`];

  for (const packageName of packageNames) {
    try {
      const candidate = requireFromHere.resolve(`${packageName}/${binaryName}`);
      if (dependencies.existsSync(candidate)) {
        return candidate;
      }
    } catch {
      // Package not installed for this platform; try the next spelling.
    }
  }

  return null;
}

/** `process.report` reports a glibc version on glibc hosts and nothing on musl. */
function isMuslRuntime(): boolean {
  try {
    const report = typeof process.report?.getReport === 'function'
      ? process.report.getReport() as { header?: { glibcVersionRuntime?: string } }
      : null;
    return report != null && report.header?.glibcVersionRuntime === undefined;
  } catch {
    return false;
  }
}

/**
 * Answers "can the Claude runtime start on this machine" - the question the auth
 * status reports and the runtime acts on.
 *
 * Two sources, in the runtime's own order:
 *
 * 1. The CLI this process would hand the SDK: `CLAUDE_CLI_PATH`, else `claude`
 *    resolved against the user's PATH (the login shell's, so a service process
 *    with a stripped PATH sees what the user's terminal sees). It must actually
 *    launch, and it is probed with that same search PATH - resolving a path is
 *    not evidence by itself, and probing with the service PATH would prove the
 *    wrong thing.
 * 2. The binary the SDK ships in `@anthropic-ai/claude-agent-sdk-<platform>-<arch>`
 *    - the half of the optional engine layer that covers Claude. Without both,
 *    the SDK throws "Native CLI binary for <platform>-<arch> not found" when a
 *    query starts.
 *
 * Consumers: the Claude auth provider (reports the fact) and, through it, the
 * settings cards.
 */
export function resolveClaudeRuntime(
  dependencyOverrides: ResolveClaudeRuntimeDependencies = {},
): ProviderRuntimeAvailability {
  const platform = dependencyOverrides.platform ?? process.platform;
  const arch = dependencyOverrides.arch ?? process.arch;
  const existsSync = dependencyOverrides.existsSync ?? fs.existsSync;
  const isRunnable = dependencyOverrides.isRunnable ?? ((command: string, env?: NodeJS.ProcessEnv) => (
    isCommandRunnable(command, ['--version'], { spawnSync: dependencyOverrides.spawnSync, env })
  ));
  const resolvePackagedBinary = dependencyOverrides.resolvePackagedBinary
    ?? ((targetPlatform: NodeJS.Platform, targetArch: string) => (
      findPackagedClaudeBinary(targetPlatform, targetArch, { existsSync })
    ));

  const launch = resolveClaudeCodeLaunch(dependencyOverrides.env?.CLAUDE_CLI_PATH, dependencyOverrides);
  let ignoredConfiguredPath: string | null = null;
  if (launch.executablePath) {
    const probeEnv = applyAgentSearchPath(dependencyOverrides.env ?? process.env, launch.childSearchPath);
    if (isRunnable(launch.executablePath, probeEnv)) {
      return { available: true, source: 'configured', executablePath: launch.executablePath, ignoredConfiguredPath: null };
    }
    ignoredConfiguredPath = launch.executablePath;
  }

  const packagedBinaryPath = resolvePackagedBinary(platform, arch);
  if (packagedBinaryPath) {
    return { available: true, source: 'packaged', executablePath: packagedBinaryPath, ignoredConfiguredPath };
  }

  const platformPackage = `${CLAUDE_SDK_PACKAGE}-${platform}-${arch}`;
  return {
    available: false,
    reason: 'missing-engine',
    platformPackage,
    detail: ignoredConfiguredPath && ignoredConfiguredPath !== DEFAULT_CLAUDE_COMMAND
      ? `Claude engine is not installed: no runnable Claude CLI was found (tried ${ignoredConfiguredPath}) and ${platformPackage} is missing.`
      : `Claude engine is not installed: ${platformPackage} is missing and no claude CLI was found on PATH (the login shell's PATH was checked too).`,
  };
}
