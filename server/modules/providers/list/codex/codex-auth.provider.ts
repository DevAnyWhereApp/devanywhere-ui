import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { dvaCodexConfigAuth } from '@/modules/dva/index.js';
import { resolveCodexExecutable } from '@/shared/codex-cli-path.js';
import type { IProviderAuth } from '@/shared/interfaces.js';
import type { ProviderAuthStatus, ProviderRuntimeAvailability } from '@/shared/types.js';
import { readObjectRecord, readOptionalString } from '@/shared/utils.js';

type CodexCredentialsStatus = {
  authenticated: boolean;
  email: string | null;
  method: string | null;
  error?: string;
};

type CodexProviderAuthDependencies = {
  resolveCodexExecutable?: () => ProviderRuntimeAvailability;
};

export class CodexProviderAuth implements IProviderAuth {
  private readonly resolveCodexExecutable: () => ProviderRuntimeAvailability;

  constructor(dependencies: CodexProviderAuthDependencies = {}) {
    this.resolveCodexExecutable = dependencies.resolveCodexExecutable ?? resolveCodexExecutable;
  }

  /**
   * Returns Codex availability and credential status.
   *
   * Availability is a fact about the runtime binary, not about `codex` being on
   * PATH: the SDK spawns the npm platform package and has no PATH fallback, so a
   * machine can have a `codex` command and still have no runnable Codex here.
   * Reporting the PATH probe as "installed" made the status card say "connected"
   * on machines where every Codex turn failed.
   */
  async getStatus(): Promise<ProviderAuthStatus> {
    const engine = this.resolveCodexExecutable();
    const installed = engine.available;
    const credentials = await this.checkCredentials();

    return {
      installed,
      provider: 'codex',
      authenticated: credentials.authenticated,
      email: credentials.email,
      method: credentials.method,
      // The engine fact outranks the credential fact: credentials without an
      // engine cannot run a turn, so "connected" would hide the real problem.
      error: installed
        ? (credentials.authenticated ? undefined : credentials.error || 'Not authenticated')
        : engine.detail,
    };
  }

  /**
   * Reads Codex auth.json and checks OAuth tokens or an API key fallback.
   */
  private async checkCredentials(): Promise<CodexCredentialsStatus> {
    try {
      const authPath = path.join(os.homedir(), '.codex', 'auth.json');
      const content = await readFile(authPath, 'utf8');
      const auth = readObjectRecord(JSON.parse(content)) ?? {};
      const tokens = readObjectRecord(auth.tokens) ?? {};
      const idToken = readOptionalString(tokens.id_token);
      const accessToken = readOptionalString(tokens.access_token);

      if (idToken || accessToken) {
        return {
          authenticated: true,
          email: idToken ? this.readEmailFromIdToken(idToken) : 'Authenticated',
          method: 'credentials_file',
        };
      }

      if (readOptionalString(auth.OPENAI_API_KEY)) {
        return { authenticated: true, email: 'API Key Auth', method: 'api_key' };
      }

      // Third-party providers (cc-switch & co.) keep credentials in config.toml
      // (provider-scoped experimental_bearer_token / env_key), not auth.json —
      // fall back before declaring Codex unauthenticated.
      const configAuth = dvaCodexConfigAuth();
      if (configAuth) {
        return configAuth;
      }

      return { authenticated: false, email: null, method: null, error: 'No valid tokens found' };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      // Same config.toml fallback for the auth.json-missing/unreadable path.
      const configAuthOnError = dvaCodexConfigAuth();
      if (configAuthOnError) {
        return configAuthOnError;
      }
      return {
        authenticated: false,
        email: null,
        method: null,
        error: code === 'ENOENT' ? 'Codex not configured' : error instanceof Error ? error.message : 'Failed to read Codex auth',
      };
    }
  }

  /**
   * Extracts the user email from a Codex id_token when a readable JWT payload exists.
   */
  private readEmailFromIdToken(idToken: string): string {
    try {
      const parts = idToken.split('.');
      if (parts.length >= 2) {
        const payload = readObjectRecord(JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8')));
        return readOptionalString(payload?.email) ?? readOptionalString(payload?.user) ?? 'Authenticated';
      }
    } catch {
      // Fall back to a generic authenticated marker if the token payload is not readable.
    }

    return 'Authenticated';
  }
}
