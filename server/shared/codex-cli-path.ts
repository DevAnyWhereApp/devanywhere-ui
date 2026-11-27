import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

import { resolveAgentCommand, type AgentCommandResolution } from '@/shared/login-shell-command.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

/**
 * Where the Codex runtime binary comes from, and whether it is there at all.
 *
 * The Codex SDK spawns a native binary that the npm package `@openai/codex`
 * loads from a per-platform package (`@openai/codex-<platform>-<arch>`), and it
 * has no PATH fallback: when that optional dependency is absent the client
 * throws "Unable to locate Codex CLI binaries" the moment it is constructed.
 *
 * That makes "is Codex available?" a fact about a *file*, not about credentials
 * and not about `codex` being on PATH. This module answers that question with
 * the same resolution the runtime performs, so the status a caller reports and
 * the binary the runtime spawns can never disagree.
 *
 * Lives beside `claude-cli-path.ts`, which solves the same class of problem for
 * the Claude CLI, rather than in `utils.ts`: both are provider-binary resolvers
 * with their own dependency-injection surface and platform tables.
 */

/** One platform's npm package and the Rust target triple inside it. */
export type CodexPlatformTarget = {
  platformPackage: string;
  targetTriple: string;
};

/**
 * npm platform package and inner directory for every platform this component
 * publishes. Mirrors the table in `@openai/codex-sdk` and `@openai/codex`
 * (their `PLATFORM_PACKAGE_BY_TARGET`), which is the only reason the values can
 * be trusted to stay in step with the binary the SDK will spawn.
 */
const CODEX_PLATFORM_TARGETS: Record<string, CodexPlatformTarget> = {
  'linux-x64': { platformPackage: '@openai/codex-linux-x64', targetTriple: 'x86_64-unknown-linux-musl' },
  'linux-arm64': { platformPackage: '@openai/codex-linux-arm64', targetTriple: 'aarch64-unknown-linux-musl' },
  'darwin-x64': { platformPackage: '@openai/codex-darwin-x64', targetTriple: 'x86_64-apple-darwin' },
  'darwin-arm64': { platformPackage: '@openai/codex-darwin-arm64', targetTriple: 'aarch64-apple-darwin' },
  'win32-x64': { platformPackage: '@openai/codex-win32-x64', targetTriple: 'x86_64-pc-windows-msvc' },
  'win32-arm64': { platformPackage: '@openai/codex-win32-arm64', targetTriple: 'aarch64-pc-windows-msvc' },
};

export type ResolveCodexExecutableDependencies = {
  existsSync?: typeof fs.existsSync;
  env?: NodeJS.ProcessEnv;
  arch?: string;
  findPackagedBinary?: (target: CodexPlatformTarget) => string | null;
  platform?: NodeJS.Platform;
  statSync?: typeof fs.statSync;
  /** User-PATH (login shell / registry) resolution; injectable so tests need no shell. */
  resolveAgentCommand?: (command: string) => AgentCommandResolution;
};

function isFile(candidate: string, dependencies: Required<Pick<ResolveCodexExecutableDependencies, 'statSync'>>): boolean {
  try {
    return dependencies.statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/**
 * A bare command name (`codex`) is a PATH lookup the SDK's `spawn` performs for
 * us, so it cannot be verified from here; anything with a separator is a path we
 * can check.
 */
function looksLikePath(value: string): boolean {
  return value.includes('/') || value.includes('\\');
}

/**
 * Windows refuses to spawn a path without an extension: CreateProcess fails on
 * `C:\...\npm\codex` (ENOENT) even though the file exists — npm's global dir
 * ships the extension-less POSIX shim next to the spawnable `codex.cmd` (and
 * `codex.exe` when present). Measured dev-win: `spawn C:\Users\dev\AppData\
 * Roaming\npm\codex ENOENT`. Probe `<p>.cmd` then `<p>.exe` and take the first
 * that exists; keep the original when neither does (no degradation). Bare
 * command names pass through: their extension resolution is the PATH lookup's
 * own PATHEXT job, and probing here would stat cwd-relative nonsense.
 */
function withWindowsExecutableExtension(
  candidate: string,
  platform: NodeJS.Platform,
  dependencies: Required<Pick<ResolveCodexExecutableDependencies, 'statSync'>>,
): string {
  if (platform !== 'win32' || !looksLikePath(candidate)) return candidate;
  if (path.win32.extname(candidate)) return candidate;
  for (const extension of ['.cmd', '.exe'] as const) {
    const probe = `${candidate}${extension}`;
    if (isFile(probe, dependencies)) return probe;
  }
  return candidate;
}

/**
 * measured dev-win (wave 4): `@openai/codex-sdk` spawns its resolved path
 * with a bare `spawn` (no shell), and Node >= 20.12 refuses `.cmd` with
 * EINVAL — so the wave-3 `.cmd` answer is still not spawnable. A global npm
 * install ships the real binary inside the launcher package at
 * `<npmRoot>\node_modules\@openai\codex\node_modules\@openai\codex-win32-x64\
 * vendor\<triple>\bin\codex.exe` (ssh-verified on dev-win). Probe x86_64 then
 * aarch64 and take the first hit; a miss returns null so the caller keeps the
 * wave-3 `.cmd` choice. Only npm-global shims qualify (basename `codex` or
 * `codex.cmd` with a directory to derive the package root from).
 */
function resolveWindowsNpmVendorCodex(
  candidate: string,
  dependencies: Required<Pick<ResolveCodexExecutableDependencies, 'statSync'>>,
): string | null {
  const parsed = path.win32.parse(candidate);
  if (!parsed.dir || (parsed.base !== 'codex' && parsed.base !== 'codex.cmd')) return null;
  const launcherRoot = path.win32.join(parsed.dir, 'node_modules', '@openai', 'codex');
  for (const targetTriple of ['x86_64-pc-windows-msvc', 'aarch64-pc-windows-msvc'] as const) {
    const exePath = path.win32.join(
      launcherRoot,
      'node_modules',
      '@openai',
      'codex-win32-x64',
      'vendor',
      targetTriple,
      'bin',
      'codex.exe',
    );
    if (isFile(exePath, dependencies)) return exePath;
  }
  return null;
}

/**
 * Finds the packaged binary the way `@openai/codex-sdk` does: resolve the
 * platform package, then require its `vendor/<target-triple>/bin/codex` (or the
 * older `vendor/<triple>/codex/codex` layout) to exist.
 *
 * Resolving `@openai/codex/package.json` first mirrors the SDK's own walk, so a
 * nested install keeps working; when that launcher package is absent the
 * platform package alone still satisfies the lookup.
 */
function findPackagedCodexBinary(
  target: CodexPlatformTarget,
  platform: NodeJS.Platform,
  dependencies: Required<Pick<ResolveCodexExecutableDependencies, 'statSync'>>,
): string | null {
  const requireFromHere = createRequire(import.meta.url);
  const binaryName = platform === 'win32' ? 'codex.exe' : 'codex';

  let requireFromCodexPackage = requireFromHere;
  try {
    requireFromCodexPackage = createRequire(requireFromHere.resolve('@openai/codex/package.json'));
  } catch {
    // The platform package alone is enough for both the SDK and the launcher.
  }

  let vendorRoot: string;
  try {
    const platformPackageJson = requireFromCodexPackage.resolve(`${target.platformPackage}/package.json`);
    vendorRoot = path.join(path.dirname(platformPackageJson), 'vendor');
  } catch {
    return null;
  }

  const packageRoot = path.join(vendorRoot, target.targetTriple);
  const binaryPath = path.join(packageRoot, 'bin', binaryName);
  if (isFile(binaryPath, dependencies) && isFile(path.join(packageRoot, 'codex-package.json'), dependencies)) {
    return binaryPath;
  }

  const legacyBinaryPath = path.join(packageRoot, 'codex', binaryName);
  if (isFile(legacyBinaryPath, dependencies)) {
    return legacyBinaryPath;
  }

  return null;
}

/**
 * Resolves the Codex runtime binary, preferring an operator-configured path.
 *
 * Precedence, in order, and why each step is where it is:
 *
 * 1. `DVA_CODEX_PATH` naming an existing file, or a bare command name the SDK
 *    will resolve through PATH - the operator's explicit choice wins, which is
 *    the behavior the runtime already had.
 * 2. The packaged platform binary - what the component ships when the optional
 *    engine layer is installed.
 * 3. The user's own `codex`, resolved through their login shell's PATH (or the
 *    Windows user registry Path). A launchd/systemd service runs with a
 *    stripped PATH, so without this step a machine with Codex installed
 *    reported "not installed" and chat could not start.
 * 4. Neither: unavailable, with the package name that is missing.
 *
 * A configured path that looks like a path and does not exist is *not* accepted
 * and *not* silently dropped: it is reported through `ignoredConfiguredPath` so
 * the fallback is visible instead of being a mystery.
 *
 * Consumers: the Codex auth provider (reports the fact to the UI) and the Codex
 * runtime provider (spawns exactly this binary, or refuses with this detail).
 */
export function resolveCodexExecutable(
  dependencyOverrides: ResolveCodexExecutableDependencies = {},
): ProviderRuntimeAvailability {
  const dependencies = {
    existsSync: dependencyOverrides.existsSync ?? fs.existsSync,
    env: dependencyOverrides.env ?? process.env,
    arch: dependencyOverrides.arch ?? process.arch,
    platform: dependencyOverrides.platform ?? process.platform,
    statSync: dependencyOverrides.statSync ?? fs.statSync,
  };
  const target = CODEX_PLATFORM_TARGETS[`${dependencies.platform}-${dependencies.arch}`] ?? null;
  const findPackagedBinary = dependencyOverrides.findPackagedBinary
    ?? ((platformTarget: CodexPlatformTarget) => (
      findPackagedCodexBinary(platformTarget, dependencies.platform, dependencies)
    ));

  const configuredPath = (dependencies.env.DVA_CODEX_PATH ?? '').trim();
  let ignoredConfiguredPath: string | null = null;

  if (configuredPath) {
    if (!looksLikePath(configuredPath)) {
      return { available: true, source: 'configured', executablePath: configuredPath, ignoredConfiguredPath: null };
    }
    if (isFile(configuredPath, dependencies)) {
      return {
        available: true,
        source: 'configured',
        executablePath: withWindowsExecutableExtension(configuredPath, dependencies.platform, dependencies),
        ignoredConfiguredPath: null,
      };
    }
    ignoredConfiguredPath = configuredPath;
  }

  if (!target) {
    return {
      available: false,
      reason: 'unsupported-platform',
      platformPackage: null,
      detail: `No Codex engine is published for ${dependencies.platform}-${dependencies.arch}.`,
    };
  }

  const packagedBinaryPath = findPackagedBinary(target);
  if (packagedBinaryPath) {
    return {
      available: true,
      source: 'packaged',
      // On win32 this is already `codex.exe`; the pass keeps the invariant that
      // every returned executablePath is directly spawnable on the target.
      executablePath: withWindowsExecutableExtension(packagedBinaryPath, dependencies.platform, dependencies),
      ignoredConfiguredPath,
    };
  }

  const agentResolution = (dependencyOverrides.resolveAgentCommand ?? resolveAgentCommand)('codex');
  if (agentResolution.executablePath) {
    // The SDK spawns what we hand it with no shell, so a .cmd answer would
    // die with EINVAL on Node >= 20.12; when the resolution is an npm-global
    // shim, its launcher package carries the spawnable vendor exe — prefer it.
    const vendorBinaryPath = dependencies.platform === 'win32'
      ? resolveWindowsNpmVendorCodex(agentResolution.executablePath, dependencies)
      : null;
    return {
      available: true,
      source: 'login-shell',
      executablePath: vendorBinaryPath ?? withWindowsExecutableExtension(agentResolution.executablePath, dependencies.platform, dependencies),
      ignoredConfiguredPath,
      childSearchPath: agentResolution.childSearchPath,
    };
  }

  return {
    available: false,
    reason: 'missing-engine',
    platformPackage: target.platformPackage,
    detail: ignoredConfiguredPath
      ? `Codex engine is not installed: DVA_CODEX_PATH points at a missing file (${ignoredConfiguredPath}) and ${target.platformPackage} is missing.`
      : `Codex engine is not installed: the optional dependency ${target.platformPackage} is missing and no codex CLI was found on PATH (the login shell's PATH was checked too).`,
  };
}
