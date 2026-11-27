import { resolveAgentCommand, type AgentCommandResolution } from '@/shared/login-shell-command.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

/**
 * Where the Kimi Code runtime binary comes from, and whether it is there at all.
 *
 * Kimi Code is a user-owned CLI (`kimi`, installed under `~/.kimi-code/bin` or
 * wherever the user's package manager put it), so unlike Codex there is no npm
 * packaged engine to look for: "is Kimi available?" is a fact about the user's
 * PATH, asked through the login-shell resolver. That resolver is load-bearing
 * for the same reason it is for the other user CLIs — a launchd/systemd service
 * process runs with a stripped PATH that cannot see nvm/Homebrew installs, so
 * probing the process PATH alone reports "not installed" on fully working
 * machines.
 *
 * Keeping the answer in one resolver means the status the auth facet reports
 * and the binary the chat runtime (Task 2, `kimi acp`) spawns can never
 * disagree: both consume this function.
 *
 * Lives beside `codex-cli-path.ts` and `claude-cli-path.ts`, which solve the
 * same class of problem for their CLIs.
 */

export type ResolveKimiRuntimeDependencies = {
  /** User-PATH (login shell / registry) resolution; injectable so tests need no shell. */
  resolveAgentCommand?: (command: string) => AgentCommandResolution;
};

/**
 * Resolves the Kimi Code runtime binary the way the chat runtime will spawn it.
 *
 * A hit is reported with source `login-shell` and `childSearchPath` carried
 * through: spawn sites must hand that PATH to the child so npm launchers and
 * the agent's own subprocesses resolve too. A miss is `missing-engine` with
 * `platformPackage: null` (there is no packaged engine for Kimi) and a detail
 * fit to show a user, so the auth facet can report "not installed" with the
 * engine fact — credentials cannot outrank a binary that is not there.
 *
 * Consumers: the Kimi auth facet (reports the fact to the UI) and the Kimi
 * runtime provider (spawns exactly this binary, or refuses with this detail).
 */
export function resolveKimiRuntime(
  dependencyOverrides: ResolveKimiRuntimeDependencies = {},
): ProviderRuntimeAvailability {
  const resolution = (dependencyOverrides.resolveAgentCommand ?? resolveAgentCommand)('kimi');
  if (resolution.executablePath) {
    return {
      available: true,
      source: 'login-shell',
      executablePath: resolution.executablePath,
      ignoredConfiguredPath: null,
      childSearchPath: resolution.childSearchPath,
    };
  }

  return {
    available: false,
    reason: 'missing-engine',
    platformPackage: null,
    detail:
      'Kimi Code is not installed: no kimi CLI was found on PATH (the login shell\'s PATH was checked too).',
  };
}
