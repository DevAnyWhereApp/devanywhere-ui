import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { resolveZcodeExecutable } from '@/shared/zcode-cli-path.js';
import type { IProviderAuth } from '@/shared/interfaces.js';
import type { ProviderAuthStatus, ProviderRuntimeAvailability } from '@/shared/types.js';
import { readJsonRecord } from '@/shared/utils.js';

type ZcodeCredentialsStatus = {
  authenticated: boolean;
  email: string | null;
  method: string | null;
  error?: string;
};

type ZcodeProviderAuthDependencies = {
  resolveZcodeExecutable?: () => ProviderRuntimeAvailability;
};

/** ZCode home directory; DVA_ZCODE_HOME exists so tests never touch the real one. */
function dvaZcodeHome(): string {
  return process.env.DVA_ZCODE_HOME || path.join(os.homedir(), '.zcode');
}

/**
 * Auth facet for the ZCode provider: reports CLI/runtime availability through
 * the shared `resolveZcodeExecutable` and login state from
 * `~/.zcode/v2/credentials.json`. Consumed by `zcode.provider.ts` (Task 6
 * assembly), which wires it into the Providers registry.
 */
export class ZcodeProviderAuth implements IProviderAuth {
  private readonly resolveZcodeExecutable: () => ProviderRuntimeAvailability;

  constructor(dependencies: ZcodeProviderAuthDependencies = {}) {
    this.resolveZcodeExecutable = dependencies.resolveZcodeExecutable ?? resolveZcodeExecutable;
  }

  /**
   * Returns ZCode availability and credential status.
   *
   * Availability comes from the same resolver the runtime provider will spawn
   * with (`server/shared/zcode-cli-path.ts`), so the status card and the actual
   * turn execution can never disagree about whether a ZCode runtime exists.
   */
  async getStatus(): Promise<ProviderAuthStatus> {
    const executable = this.resolveZcodeExecutable();

    // The engine fact outranks the credential fact: credentials without a
    // runtime cannot run a turn, so the error must carry the resolver detail.
    if (!executable.available) {
      return {
        installed: false,
        provider: 'zcode',
        authenticated: false,
        email: null,
        method: null,
        error: executable.detail,
      };
    }

    const credentials = await this.checkCredentials();

    return {
      installed: true,
      provider: 'zcode',
      authenticated: credentials.authenticated,
      email: credentials.email,
      method: credentials.method,
      error: credentials.authenticated ? undefined : credentials.error || 'Not authenticated',
    };
  }

  /**
   * Reads `~/.zcode/v2/credentials.json` (zai/bigmodel dual system).
   *
   * The inner schema is not stable enough to pin, so the read is tolerant on
   * purpose: a file that exists, parses as a JSON object, and carries at least
   * one entry counts as a login — method `credentials_file`, no email (the
   * credential store has none). Missing, empty, or unparsable files all read as
   * "not logged in", whose remediation is the same `zcode login` either way.
   */
  private async checkCredentials(): Promise<ZcodeCredentialsStatus> {
    const credentialsPath = path.join(dvaZcodeHome(), 'v2', 'credentials.json');

    let content: string;
    try {
      content = await readFile(credentialsPath, 'utf8');
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      if (code === 'ENOENT') {
        return { authenticated: false, email: null, method: null, error: 'Not logged in, run zcode login' };
      }
      return {
        authenticated: false,
        email: null,
        method: null,
        error: error instanceof Error ? error.message : 'Failed to read ZCode credentials',
      };
    }

    const credentials = readJsonRecord(content);
    if (credentials && Object.keys(credentials).length > 0) {
      return { authenticated: true, email: null, method: 'credentials_file' };
    }

    return { authenticated: false, email: null, method: null, error: 'Not logged in, run zcode login' };
  }
}
