import fs from 'node:fs';
import path from 'node:path';

import { resolveAgentCommand, type AgentCommandResolution } from '@/shared/login-shell-command.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

/**
 * Where the ZCode CLI comes from, and whether it is there at all.
 *
 * ZCode has no npm engine package to verify: it is either a CLI the user
 * installed (reachable only through their own PATH, invisible to a stripped
 * service PATH) or the runtime bundled inside the ZCode desktop app
 * (`zcode.cjs`, which is JavaScript and must be run through the current
 * Node). This module resolves both with the same order the ZCode runtime
 * will use, so the status a caller reports and the binary the runtime spawns
 * can never disagree.
 *
 * Lives beside `codex-cli-path.ts` and `claude-cli-path.ts`, which solve the
 * same class of problem for their CLIs: provider-binary resolvers with their
 * own dependency-injection surface and per-platform candidate tables.
 */

/**
 * Environment variable the ZCode runtime reads to pick up its builtin
 * provider model catalog. Only meaningful for the bundled runtime, whose
 * config file sits inside the app bundle next to the runtime itself.
 */
const ZCODE_BUILTIN_PROVIDER_CONFIG_FILE = 'ZCODE_BUILTIN_PROVIDER_CONFIG_FILE';

export type ResolveZcodeExecutableDependencies = {
  env?: NodeJS.ProcessEnv;
  platform?: NodeJS.Platform;
  statSync?: typeof fs.statSync;
  /** User-PATH (login shell / registry) resolution; injectable so tests need no shell. */
  resolveAgentCommand?: (command: string) => AgentCommandResolution;
};

export type ZcodeBuiltinProviderEnvDependencies = {
  existsSync?: typeof fs.existsSync;
};

function isFile(candidate: string, statSync: typeof fs.statSync): boolean {
  try {
    return statSync(candidate).isFile();
  } catch {
    return false;
  }
}

/**
 * The per-platform locations the ZCode desktop app installs its bundled
 * runtime at, best-effort beyond the layout verified on macOS
 * (`/Applications/ZCode.app/Contents/Resources/{glm/zcode.cjs,config/provider/zcode-builtin.json}`).
 *
 * The macOS location comes first by construction of the platform switch; the
 * Windows and Linux entries follow the app's documented install roots
 * (per-user LOCALAPPDATA, then Program Files; `/opt`, then the home
 * directory, in both the `ZCode` and `ZCodeGLM` spellings).
 */
function bundledRuntimeCandidates(deps: { env: NodeJS.ProcessEnv; platform: NodeJS.Platform }): string[] {
  const pathApi = deps.platform === 'win32' ? path.win32 : path.posix;

  if (deps.platform === 'darwin') {
    return ['/Applications/ZCode.app/Contents/Resources/glm/zcode.cjs'];
  }

  if (deps.platform === 'win32') {
    const candidates: string[] = [];
    const localAppData = (deps.env.LOCALAPPDATA ?? '').trim();
    if (localAppData) {
      candidates.push(pathApi.join(localAppData, 'Programs', 'ZCode', 'resources', 'glm', 'zcode.cjs'));
    }
    const programFiles = (deps.env.ProgramFiles ?? 'C:\\Program Files').trim();
    candidates.push(pathApi.join(programFiles, 'ZCode', 'resources', 'glm', 'zcode.cjs'));
    return candidates;
  }

  const home = (deps.env.HOME ?? '').trim();
  const linuxRoots = ['/opt/ZCode', '/opt/ZCodeGLM'];
  if (home) {
    linuxRoots.push(pathApi.join(home, 'ZCode'), pathApi.join(home, 'ZCodeGLM'));
  }
  return linuxRoots.map((root) => pathApi.join(root, 'resources', 'glm', 'zcode.cjs'));
}

/**
 * Resolves the ZCode runtime the chat should spawn.
 *
 * Precedence, in order, and why each step is where it is:
 *
 * 1. The user's own `zcode`, resolved through the process PATH and then their
 *    login shell's PATH (or the Windows user registry Path) via the shared
 *    `resolveAgentCommand` infra. An operator-installed CLI outranks the
 *    bundled runtime because it is the one the user chose to keep current;
 *    the shared resolver is what keeps a launchd/systemd service from missing
 *    it. Any hit reports as `login-shell` — the availability union has no
 *    finer-grained source, and `childSearchPath` still carries the PATH the
 *    hit came from.
 * 2. The runtime bundled inside the ZCode desktop app (`zcode.cjs`) — what a
 *    user who only installed the app still has. It is JavaScript, so the
 *    caller runs it as `node <executablePath>`; `zcodeBuiltinProviderEnv`
 *    supplies the config it needs.
 * 3. Neither: unavailable, with the places that were checked.
 *
 * Consumers: the ZCode auth provider (reports the fact to the UI) and the
 * ZCode runtime provider (spawns exactly this binary, or refuses with this
 * detail).
 */
export function resolveZcodeExecutable(
  dependencyOverrides: ResolveZcodeExecutableDependencies = {},
): ProviderRuntimeAvailability {
  const dependencies = {
    env: dependencyOverrides.env ?? process.env,
    platform: dependencyOverrides.platform ?? process.platform,
    statSync: dependencyOverrides.statSync ?? fs.statSync,
  };

  const agentResolution = (dependencyOverrides.resolveAgentCommand ?? resolveAgentCommand)('zcode');
  if (agentResolution.executablePath) {
    return {
      available: true,
      source: 'login-shell',
      executablePath: agentResolution.executablePath,
      ignoredConfiguredPath: null,
      childSearchPath: agentResolution.childSearchPath,
    };
  }

  for (const candidate of bundledRuntimeCandidates(dependencies)) {
    if (isFile(candidate, dependencies.statSync)) {
      return { available: true, source: 'bundled', executablePath: candidate, ignoredConfiguredPath: null };
    }
  }

  return {
    available: false,
    reason: 'missing-engine',
    platformPackage: null,
    detail: 'ZCode is not installed: no zcode CLI was found on PATH (the login shell\'s PATH was checked too) and no ZCode desktop app runtime was found.',
  };
}

/**
 * Returns the environment the ZCode runtime needs on top of the inherited
 * one, or `{}` when there is nothing to add — never a throw, because a
 * missing config file is an ordinary state for a standalone CLI install.
 *
 * Only the bundled runtime carries a builtin-provider config file, and it
 * always sits at `<bundle root>/config/provider/zcode-builtin.json` relative
 * to the runtime's own directory (`<bundle root>/glm/zcode.cjs`), so the
 * derivation needs only the executable path: anything whose adjacent config
 * file is absent gets an empty environment, which keeps a standalone `zcode`
 * from inheriting a config file it was never meant to see.
 *
 * Consumers: the ZCode runtime provider, which merges this into the spawned
 * CLI's environment when the resolution came back as `source: 'bundled'`.
 */
export function zcodeBuiltinProviderEnv(
  executablePath: string,
  dependencyOverrides: ZcodeBuiltinProviderEnvDependencies = {},
): Record<string, string> {
  const existsSync = dependencyOverrides.existsSync ?? fs.existsSync;

  if (!executablePath.trim()) {
    return {};
  }

  const configPath = path.join(
    path.dirname(executablePath),
    '..',
    'config',
    'provider',
    'zcode-builtin.json',
  );
  if (!existsSync(configPath)) {
    return {};
  }

  return { [ZCODE_BUILTIN_PROVIDER_CONFIG_FILE]: configPath };
}
