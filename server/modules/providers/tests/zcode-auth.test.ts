import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ZcodeProviderAuth } from '@/modules/providers/list/zcode/zcode-auth.provider.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

const MISSING_EXECUTABLE: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: null,
  detail: 'ZCode is not installed: no zcode CLI was found on PATH.',
};

const AVAILABLE_EXECUTABLE: ProviderRuntimeAvailability = {
  available: true,
  source: 'login-shell',
  executablePath: '/usr/local/bin/zcode',
  ignoredConfiguredPath: null,
  childSearchPath: null,
};

/**
 * Sets DVA_ZCODE_HOME to a temp directory so credential reads never touch the
 * real ~/.zcode, mirroring the DVA_CODEX_HOME test override.
 */
const useTempZcodeHome = async (prefix: string): Promise<string> => {
  const tempHome = await fs.mkdtemp(path.join(os.tmpdir(), prefix));
  process.env.DVA_ZCODE_HOME = tempHome;
  return tempHome;
};

const restoreZcodeHome = async (tempHome: string): Promise<void> => {
  delete process.env.DVA_ZCODE_HOME;
  await fs.rm(tempHome, { recursive: true, force: true });
};

test('Zcode auth reports an unresolvable executable as not installed', async () => {
  const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => MISSING_EXECUTABLE });

  const status = await auth.getStatus();

  assert.equal(status.provider, 'zcode');
  assert.equal(status.installed, false);
  assert.equal(status.authenticated, false);
  assert.equal(status.error, MISSING_EXECUTABLE.detail);
});

test('Zcode auth reports authenticated when the credentials file has any entry', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-yes-');
  try {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(
      path.join(tempHome, 'v2', 'credentials.json'),
      JSON.stringify({ zai: { api_key: 'secret' } }, null, 2),
      'utf8',
    );

    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, true);
    assert.equal(status.method, 'credentials_file');
    assert.equal(status.email, null);
    assert.equal(status.error, undefined);
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

test('Zcode auth tolerates an unknown credentials shape as long as the file parses', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-shape-');
  try {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(
      path.join(tempHome, 'v2', 'credentials.json'),
      JSON.stringify({ someUnknownSystem: { token: 'whatever' } }, null, 2),
      'utf8',
    );

    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.authenticated, true);
    assert.equal(status.method, 'credentials_file');
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

test('Zcode auth reports not logged in when the credentials file is missing', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-missing-');
  try {
    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, false);
    assert.equal(status.method, null);
    assert.match(status.error ?? '', /zcode login/);
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

test('Zcode auth reports not logged in when the credentials file is not valid JSON', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-badjson-');
  try {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(path.join(tempHome, 'v2', 'credentials.json'), '{ not json', 'utf8');

    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, false);
    assert.match(status.error ?? '', /zcode login/);
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

// Pins pinning the "at least one entry" contract: `{}` parses as a JSON object
// but carries no credential entry, and `[]` is not a record at all. Neither is
// a login — the remediation is the same `zcode login` either way. These two
// tests exist so a future relaxation (e.g. "file exists ⇒ authenticated")
// fails loudly instead of silently reporting sessions that cannot run.
test('Zcode auth reports not logged in for an empty-object credentials file', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-emptyobj-');
  try {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(path.join(tempHome, 'v2', 'credentials.json'), '{}', 'utf8');

    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, false);
    assert.equal(status.method, null);
    assert.match(status.error ?? '', /zcode login/);
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

test('Zcode auth reports not logged in for an array credentials file', async () => {
  const tempHome = await useTempZcodeHome('zcode-auth-array-');
  try {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(path.join(tempHome, 'v2', 'credentials.json'), '[]', 'utf8');

    const auth = new ZcodeProviderAuth({ resolveZcodeExecutable: () => AVAILABLE_EXECUTABLE });
    const status = await auth.getStatus();

    assert.equal(status.installed, true);
    assert.equal(status.authenticated, false);
    assert.equal(status.method, null);
    assert.match(status.error ?? '', /zcode login/);
  } finally {
    await restoreZcodeHome(tempHome);
  }
});

