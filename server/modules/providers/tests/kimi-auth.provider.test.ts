import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { KimiProviderAuth } from '@/modules/providers/list/kimi/kimi-auth.provider.js';
import { resolveKimiRuntime } from '@/shared/kimi-cli-path.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const MISSING_KIMI: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: null,
  detail: 'Kimi Code is not installed: no kimi CLI was found on PATH (the login shell\'s PATH was checked too).',
};

const AVAILABLE_KIMI: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: '/home/user/.kimi-code/bin/kimi',
  ignoredConfiguredPath: null,
};

/**
 * Writes a credentials file at `$kimiHome/credentials/kimi-code.json`, the
 * location `kimi login` manages. Tests create a throwaway home instead of
 * touching the developer's real `~/.kimi-code`.
 */
async function writeKimiCredentials(kimiHome: string, credentials: unknown): Promise<void> {
  const credentialsDir = path.join(kimiHome, 'credentials');
  await mkdir(credentialsDir, { recursive: true });
  await writeFile(path.join(credentialsDir, 'kimi-code.json'), JSON.stringify(credentials), 'utf8');
}

async function createTempHome(): Promise<string> {
  return mkdtemp(path.join(os.tmpdir(), 'kimi-auth-test-'));
}

test('Kimi auth reports a missing binary as not installed, and the engine fact wins as error', async () => {
  const kimiHome = await createTempHome();
  try {
    await writeKimiCredentials(kimiHome, {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Date.now() + 60_000,
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => MISSING_KIMI,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    const status = await auth.getStatus();

    assert.equal(status.installed, false);
    assert.equal(status.error, MISSING_KIMI.detail);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('Kimi auth reports authenticated when a live access token exists under KIMI_CODE_HOME', async () => {
  const kimiHome = await createTempHome();
  try {
    await writeKimiCredentials(kimiHome, {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Date.now() + 60_000,
      scope: 'read write',
      token_type: 'bearer',
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => AVAILABLE_KIMI,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, true);
    assert.equal(status.method, 'oauth');
    assert.equal(status.error, undefined);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('Kimi auth reports an expired token WITHOUT a refresh token as unauthenticated', async () => {
  const kimiHome = await createTempHome();
  try {
    await writeKimiCredentials(kimiHome, {
      access_token: 'access-token',
      expires_at: Date.now() - 60_000,
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => AVAILABLE_KIMI,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, false);
    assert.match(status.error ?? '', /expired/i);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('Kimi auth treats an expired access token WITH a refresh token as authenticated (dev-win 2026-11-08: kimi -p answered while expires_at was weeks stale — the CLI refreshes silently)', async () => {
  const kimiHome = await createTempHome();
  try {
    await writeKimiCredentials(kimiHome, {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Date.now() - 60_000,
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => AVAILABLE_KIMI,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, true);
    assert.equal(status.method, 'oauth');
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('Kimi auth never throws when the credentials file is missing', async () => {
  const missingHome = path.join(os.tmpdir(), 'kimi-auth-test-does-not-exist');

  const auth = new KimiProviderAuth({
    resolveKimiRuntime: () => AVAILABLE_KIMI,
    env: { KIMI_CODE_HOME: missingHome },
  });

  const status = await auth.getStatus();

  assert.equal(status.installed, true);
  assert.equal(status.authenticated, false);
  assert.equal(status.method, null);
});

test('Kimi auth falls back to ~/.kimi-code when KIMI_CODE_HOME is unset', async () => {
  const fakeUserHome = await createTempHome();
  try {
    await writeKimiCredentials(path.join(fakeUserHome, '.kimi-code'), {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Date.now() + 60_000,
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => AVAILABLE_KIMI,
      env: {},
      homedir: () => fakeUserHome,
    });

    const status = await auth.getStatus();

    assert.equal(status.authenticated, true);
  } finally {
    await rm(fakeUserHome, { recursive: true, force: true });
  }
});

test('Kimi auth tolerates a seconds-epoch expires_at', async () => {
  const kimiHome = await createTempHome();
  try {
    await writeKimiCredentials(kimiHome, {
      access_token: 'access-token',
      refresh_token: 'refresh-token',
      expires_at: Math.floor((Date.now() + 60_000) / 1000),
    });

    const auth = new KimiProviderAuth({
      resolveKimiRuntime: () => AVAILABLE_KIMI,
      env: { KIMI_CODE_HOME: kimiHome },
    });

    const status = await auth.getStatus();

    assert.equal(status.authenticated, true);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('resolveKimiRuntime reports the login-shell resolution for an installed kimi CLI', () => {
  const availability = resolveKimiRuntime({
    resolveAgentCommand: () => ({
      executablePath: '/usr/local/bin/kimi',
      childSearchPath: '/usr/local/bin:/usr/bin',
      source: 'login-shell',
    }),
  });

  if (!availability.available) {
    assert.fail('expected the injected resolution to be available');
  }

  assert.equal(availability.source, 'login-shell');
  assert.equal(availability.executablePath, '/usr/local/bin/kimi');
  assert.equal(availability.childSearchPath, '/usr/local/bin:/usr/bin');
});

test('resolveKimiRuntime reports missing-engine when no kimi CLI resolves', () => {
  const availability = resolveKimiRuntime({
    resolveAgentCommand: () => ({
      executablePath: null,
      childSearchPath: null,
      source: 'not-found',
    }),
  });

  assert.equal(availability.available, false);
  if (availability.available) {
    assert.fail('expected the injected resolution to be unavailable');
  }

  assert.equal(availability.reason, 'missing-engine');
  assert.equal(availability.platformPackage, null);
  assert.match(availability.detail, /kimi/i);
});
