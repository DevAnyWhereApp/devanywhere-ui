import type { ComponentUpdateOutcome, ComponentUpdateOwner } from '@/shared/types.js';

/**
 * The result of one requested update, as a value.
 *
 * `code` exists so the route can answer with a status that means something:
 * "this installation is not allowed to update itself" is a refusal (409), not a
 * server error, and an unreadable channel (503) is not the same fact as a failed
 * install (500).
 */
export type SystemUpdateResult =
  | { success: true; code: 'current' | 'updated'; version: string; message: string }
  | { success: false; code: 'unsupported' | 'unreachable' | 'failed'; error: string };

type SystemUpdateDependencies = {
  /** Who owns updates here; see `resolveComponentUpdateOwner()`. */
  updateOwner: ComponentUpdateOwner;
  /** One update attempt from the download channel. Injected for tests. */
  runUpdate(options: { force: boolean }): Promise<ComponentUpdateOutcome>;
  logInfo(message: string, detail?: string): void;
};

/**
 * Creates the update workflow used by the system module and its focused tests.
 *
 * It is deliberately thin: the channel itself (manifest → download → verify →
 * atomic install) lives in `shared/componentInstaller.js`, which the CLI runs too.
 * Two implementations of "how this product upgrades itself" is how a UI button and
 * a terminal command come to disagree about what is installed.
 */
export function createSystemUpdateService(dependencies: SystemUpdateDependencies) {
  return {
    /**
     * Installs the newest published component, or explains why it will not.
     *
     * This replaces a shelled-out `npm install -g`: the package lives on a registry
     * that mainland China cannot reach, and a component installed by a desktop app
     * has no package manager in its PATH at all. The download channel is the one
     * path that works in both places.
     */
    async updateSystem(): Promise<SystemUpdateResult> {
      const { updateOwner, runUpdate, logInfo } = dependencies;

      if (updateOwner !== 'self') {
        logInfo(`Update refused: this installation is updated by ${updateOwner === 'dev' ? 'git' : 'the desktop app'}.`);
        return {
          success: false,
          code: 'unsupported',
          error: updateOwner === 'dev'
            ? 'This is a development checkout; update it with git rather than from the download channel.'
            : 'This installation is managed by DevAnyWhere Desktop, which performs component updates itself.',
        };
      }

      // A user asking for an update bypasses the background rate limit — that is
      // the whole difference between this call and the startup check.
      const outcome = await runUpdate({ force: true });

      switch (outcome.status) {
        case 'current':
          return {
            success: true,
            code: 'current',
            version: outcome.version,
            message: `Already on the latest version (${outcome.version}).`,
          };
        case 'updated':
          return {
            success: true,
            code: 'updated',
            version: outcome.version,
            message: `Updated to ${outcome.version}. It takes effect the next time the server starts.`,
          };
        case 'unknown':
          return {
            success: false,
            code: 'unreachable',
            error: `Could not read the component manifest: ${outcome.reason ?? 'unknown error'}`,
          };
        case 'failed':
          return { success: false, code: 'failed', error: outcome.message };
        case 'not-due':
          // Unreachable from here: this call always forces. Reporting it rather
          // than returning a success keeps an impossible state visible instead of
          // silently reading as "no update needed".
          return { success: false, code: 'failed', error: 'Update was not attempted.' };
      }
    },
  };
}
