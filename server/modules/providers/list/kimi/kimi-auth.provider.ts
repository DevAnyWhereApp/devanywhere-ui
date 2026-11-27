import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { resolveKimiRuntime } from '@/shared/kimi-cli-path.js';
import type { IProviderAuth } from '@/shared/interfaces.js';
import type { ProviderAuthStatus, ProviderRuntimeAvailability } from '@/shared/types.js';
import { readObjectRecord, readOptionalString } from '@/shared/utils.js';

type KimiCredentialsStatus = {
  authenticated: boolean;
  email: string | null;
  method: string | null;
  error?: string;
};

type KimiProviderAuthDependencies = {
  resolveKimiRuntime?: () => ProviderRuntimeAvailability;
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
};

/**
 * Normalizes the `expires_at` field of `credentials/kimi-code.json` to
 * milliseconds since the epoch.
 *
 * The field's unit is not contractually fixed (measured key name, unmeasured
 * unit), so numeric values are disambiguated by magnitude — epoch seconds
 * today are ~1.8e9 while milliseconds are ~1.7e12 — and numeric strings are
 * accepted the same way. A non-numeric string is parsed as a date; anything
 * else means "no usable expiry".
 */
const readExpiresAtMs = (value: unknown): number | undefined => {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value > 1e12 ? value : value * 1000;
  }
  if (typeof value === 'string') {
    const trimmed = value.trim();
    if (!trimmed) {
      return undefined;
    }
    if (/^\d+$/.test(trimmed)) {
      const numeric = Number(trimmed);
      return numeric > 1e12 ? numeric : numeric * 1000;
    }
    const parsed = Date.parse(trimmed);
    return Number.isNaN(parsed) ? undefined : parsed;
  }

  return undefined;
};

/**
 * Kimi Code authentication status.
 *
 * Reads the device-code OAuth credentials `kimi login` writes to
 * `$KIMI_CODE_HOME/credentials/kimi-code.json` (default `~/.kimi-code`) —
 * read-only, per the integration NO list; login itself runs through the
 * embedded terminal, never through this class.
 *
 * Consumers: `providerRegistry` (the auth facet of `KimiProvider`), reached
 * through `providerAuthService.getProviderAuthStatus` by the settings
 * auth-status endpoints; the Kimi settings card renders this.
 */
export class KimiProviderAuth implements IProviderAuth {
  private readonly resolveKimiRuntime: () => ProviderRuntimeAvailability;
  private readonly env: NodeJS.ProcessEnv;
  private readonly homedir: () => string;

  constructor(dependencies: KimiProviderAuthDependencies = {}) {
    this.resolveKimiRuntime = dependencies.resolveKimiRuntime ?? resolveKimiRuntime;
    this.env = dependencies.env ?? process.env;
    this.homedir = dependencies.homedir ?? os.homedir;
  }

  /**
   * Returns Kimi Code availability and credential status.
   *
   * The engine fact outranks the credential fact (same as the Codex facet):
   * credentials without a `kimi` binary cannot run a turn, so the missing-
   * binary detail is what the status card must show.
   */
  async getStatus(): Promise<ProviderAuthStatus> {
    const engine = this.resolveKimiRuntime();
    const installed = engine.available;
    const credentials = await this.checkCredentials();

    return {
      installed,
      provider: 'kimi',
      authenticated: credentials.authenticated,
      email: credentials.email,
      method: credentials.method,
      error: installed
        ? (credentials.authenticated ? undefined : credentials.error || 'Not authenticated')
        : engine.detail,
    };
  }

  /**
   * Reads the credentials file and checks the OAuth token's liveness.
   *
   * Never throws on the read path: a missing, unreadable, or malformed file is
   * an unauthenticated status with a reason, not an exception — a status poll
   * must not become a server error because the user has not logged in yet.
   *
   * Access-token expiry is NOT the login boundary: the CLI silently refreshes
   * an expired access token while a refresh token exists (measured 2026-11-08
   * on dev-win, kimi 2.0.2 — `expires_at` weeks in the past, yet `kimi -p`
   * answered live and the auth facet's static read was the only "expired"
   * signal in the room). A session is therefore authenticated when the access
   * token is live OR a refresh token is present; only a refresh-less expired
   * access token reports the login as expired.
   */
  private async checkCredentials(): Promise<KimiCredentialsStatus> {
    try {
      const content = await readFile(this.resolveCredentialsPath(), 'utf8');
      const credentials = readObjectRecord(JSON.parse(content)) ?? {};
      const accessToken = readOptionalString(credentials.access_token);
      if (!accessToken) {
        return { authenticated: false, email: null, method: null, error: 'No valid tokens found' };
      }

      const expiresAtMs = readExpiresAtMs(credentials.expires_at);
      if (expiresAtMs === undefined) {
        return {
          authenticated: false,
          email: null,
          method: null,
          error: 'Kimi Code credentials record no token expiry',
        };
      }
      if (expiresAtMs <= Date.now()) {
        const refreshToken = readOptionalString(credentials.refresh_token);
        if (!refreshToken) {
          return { authenticated: false, email: null, method: null, error: 'Kimi Code login has expired' };
        }
        // Expired access token, refresh token present: the CLI refreshes on
        // demand — this is a logged-in machine, not an expired one.
        return { authenticated: true, email: 'Authenticated', method: 'oauth' };
      }

      return { authenticated: true, email: 'Authenticated', method: 'oauth' };
    } catch (error) {
      const code = (error as NodeJS.ErrnoException).code;
      return {
        authenticated: false,
        email: null,
        method: null,
        error: code === 'ENOENT'
          ? 'Kimi Code not configured'
          : error instanceof Error ? error.message : 'Failed to read Kimi Code credentials',
      };
    }
  }

  /**
   * Resolves the credentials file location: `KIMI_CODE_HOME` when the
   * environment points at one (the tests' seam; kimi's own override), else the
   * user's `~/.kimi-code`.
   */
  private resolveCredentialsPath(): string {
    const override = readOptionalString(this.env.KIMI_CODE_HOME);
    const kimiHome = override ?? path.join(this.homedir(), '.kimi-code');
    return path.join(kimiHome, 'credentials', 'kimi-code.json');
  }
}
