import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { getConfigDir } from '@/shared/utils.js';
import { getGlobalImageAssetsDir } from '@/shared/image-attachments.js';
import { getDatabasePath } from '@/modules/database/index.js';

const testDirectory = path.dirname(fileURLToPath(import.meta.url));
const applicationRoot = path.resolve(testDirectory, '..', '..', '..');
const tsxCliPath = path.join(applicationRoot, 'node_modules', 'tsx', 'dist', 'cli.mjs');
const serverTsconfigPath = path.join(applicationRoot, 'server', 'tsconfig.json');
const loadEnvModulePath = path.join(applicationRoot, 'server', 'load-env.ts');
const databaseConnectionModulePath = path.join(
  applicationRoot,
  'server',
  'modules',
  'database',
  'connection.ts',
);
const PROBE_PREFIX = '__DEVANYWHERE_CONFIG_HOME_PROBE__';

type EnvironmentOverride = Record<string, string | undefined>;

/**
 * Runs one function with temporary environment overrides, restoring the
 * previous environment afterwards. An `undefined` value deletes the variable
 * so a test can exercise the historical default regardless of the outer shell.
 */
function withEnvironment(overrides: EnvironmentOverride, run: () => void): void {
  const previous = new Map<string, string | undefined>();
  for (const [key, value] of Object.entries(overrides)) {
    previous.set(key, process.env[key]);
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    run();
  } finally {
    for (const [key, value] of previous) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  }
}

test('getConfigDir returns the historical ~/.devanywhere root when DEVANYWHERE_HOME is unset', () => {
  withEnvironment({ DEVANYWHERE_HOME: undefined }, () => {
    assert.equal(getConfigDir(), path.join(os.homedir(), '.devanywhere'));
  });
});

test('getConfigDir treats a blank DEVANYWHERE_HOME as unset', () => {
  withEnvironment({ DEVANYWHERE_HOME: '   ' }, () => {
    assert.equal(getConfigDir(), path.join(os.homedir(), '.devanywhere'));
  });
});

test('getConfigDir resolves DEVANYWHERE_HOME to an absolute directory', () => {
  withEnvironment({ DEVANYWHERE_HOME: path.join(os.tmpdir(), 'devanywhere-base') }, () => {
    assert.equal(getConfigDir(), path.join(os.tmpdir(), 'devanywhere-base'));
  });
  withEnvironment({ DEVANYWHERE_HOME: 'some/nested/root' }, () => {
    assert.equal(getConfigDir(), path.resolve('some/nested/root'));
  });
});

test('the shared assets store follows DEVANYWHERE_HOME', () => {
  withEnvironment({ DEVANYWHERE_HOME: undefined }, () => {
    assert.equal(
      getGlobalImageAssetsDir(),
      path.join(os.homedir(), '.devanywhere', 'assets'),
    );
  });
  withEnvironment({ DEVANYWHERE_HOME: os.tmpdir() }, () => {
    assert.equal(getGlobalImageAssetsDir(), path.join(os.tmpdir(), 'assets'));
  });
});

test('the default database falls into DEVANYWHERE_HOME while an explicit DATABASE_PATH wins', () => {
  const redirectedHome = os.tmpdir();
  const explicitPath = path.join(os.tmpdir(), 'explicit-auth.db');
  withEnvironment({ DEVANYWHERE_HOME: undefined, DATABASE_PATH: undefined }, () => {
    assert.equal(getDatabasePath(), path.join(os.homedir(), '.devanywhere', 'auth.db'));
  });
  withEnvironment({ DEVANYWHERE_HOME: redirectedHome, DATABASE_PATH: undefined }, () => {
    assert.equal(getDatabasePath(), path.join(redirectedHome, 'auth.db'));
  });
  withEnvironment({ DEVANYWHERE_HOME: redirectedHome, DATABASE_PATH: explicitPath }, () => {
    assert.equal(getDatabasePath(), explicitPath);
  });
});

test('the plugins registry creates its directory and config inside DEVANYWHERE_HOME', async () => {
  const redirectedHome = await mkdtemp(path.join(os.tmpdir(), 'devanywhere-home-plugins-'));
  const previous = process.env.DEVANYWHERE_HOME;
  process.env.DEVANYWHERE_HOME = redirectedHome;
  try {
    // The registry resolves its directories once at module evaluation, so the
    // first import must already see the redirected root.
    const pluginRegistry = await import('../../modules/plugins/plugin-registry.service.js');
    const pluginsDirectory = pluginRegistry.getPluginsDir();
    assert.equal(pluginsDirectory, path.join(redirectedHome, 'plugins'));
    assert.equal(fs.existsSync(pluginsDirectory), true);

    pluginRegistry.savePluginsConfig({ probe: { enabled: true } });
    assert.equal(fs.existsSync(path.join(redirectedHome, 'plugins.json')), true);
  } finally {
    if (previous === undefined) {
      delete process.env.DEVANYWHERE_HOME;
    } else {
      process.env.DEVANYWHERE_HOME = previous;
    }
    await rm(redirectedHome, { recursive: true, force: true });
  }
});

type LoadEnvProbe = {
  databasePath: string | null;
  homeDatabaseCreated: boolean;
};

/**
 * Evaluates the standalone `server/load-env.ts` bootstrap in a fresh child
 * process with the given environment and returns what it wrote into
 * `process.env`. The bootstrap mutates the environment at import time, so only
 * a new process can observe a specific `DATABASE_PATH` / `DEVANYWHERE_HOME`
 * combination. Passing `openDatabase` additionally loads the real database
 * connection module and opens the resolved default.
 */
async function runLoadEnvBootstrap(
  environment: EnvironmentOverride,
  openDatabase = false,
): Promise<LoadEnvProbe> {
  const fixtureRoot = await mkdtemp(path.join(os.tmpdir(), 'devanywhere-load-env-'));
  const scriptPath = path.join(fixtureRoot, 'load-env-probe.ts');
  await writeFile(
    scriptPath,
    [
      `import { pathToFileURL } from 'node:url';`,
      `async function main() {`,
      `  await import(pathToFileURL(${JSON.stringify(loadEnvModulePath)}).href);`,
      `  if (${openDatabase ? 'true' : 'false'}) {`,
      `    const database = await import(pathToFileURL(${JSON.stringify(databaseConnectionModulePath)}).href);`,
      `    database.getConnection().close();`,
      `  }`,
      `  console.log(${JSON.stringify(PROBE_PREFIX)} + JSON.stringify({`,
      `    databasePath: process.env.DATABASE_PATH ?? null,`,
      `    homeDatabaseCreated: ${openDatabase ? 'true' : 'false'},`,
      `  }));`,
      `}`,
      `main().catch((error) => {`,
      `  console.error(error);`,
      `  process.exit(1);`,
      `});`,
      ``,
    ].join('\n'),
    'utf8',
  );

  const childEnvironment: NodeJS.ProcessEnv = { ...process.env, ...environment };
  for (const [key, value] of Object.entries(childEnvironment)) {
    if (value === undefined) {
      delete childEnvironment[key];
    }
  }

  try {
    const stdout = execFileSync(
      process.execPath,
      [tsxCliPath, '--tsconfig', serverTsconfigPath, scriptPath],
      {
        cwd: applicationRoot,
        encoding: 'utf8',
        env: childEnvironment,
        timeout: 30_000,
      },
    );
    const resultLine = stdout
      .split(/\r?\n/)
      .find((line) => line.startsWith(PROBE_PREFIX));
    assert.ok(resultLine, `Missing bootstrap probe in child output:\n${stdout}`);
    return JSON.parse(resultLine.slice(PROBE_PREFIX.length));
  } finally {
    await rm(fixtureRoot, { recursive: true, force: true });
  }
}

test('load-env bootstrap keeps the byte-identical historical default when nothing is declared', async () => {
  const probe = await runLoadEnvBootstrap({
    DATABASE_PATH: undefined,
    DEVANYWHERE_HOME: undefined,
  });
  assert.equal(probe.databasePath, path.join(os.homedir(), '.devanywhere', 'auth.db'));
});

test('load-env bootstrap moves the default database into DEVANYWHERE_HOME', async () => {
  const redirectedHome = await mkdtemp(path.join(os.tmpdir(), 'devanywhere-home-load-env-'));
  try {
    const probe = await runLoadEnvBootstrap({
      DATABASE_PATH: undefined,
      DEVANYWHERE_HOME: redirectedHome,
    });
    assert.equal(probe.databasePath, path.join(redirectedHome, 'auth.db'));

    // The redirected default must be a real location: opening the connection
    // creates auth.db (and its parent directory) inside DEVANYWHERE_HOME.
    await runLoadEnvBootstrap(
      { DATABASE_PATH: undefined, DEVANYWHERE_HOME: redirectedHome },
      true,
    );
    assert.equal(fs.existsSync(path.join(redirectedHome, 'auth.db')), true);
  } finally {
    await rm(redirectedHome, { recursive: true, force: true });
  }
});

test('load-env bootstrap leaves an explicit DATABASE_PATH in place', async () => {
  const explicitPath = path.join(os.tmpdir(), 'explicit-auth.db');
  const probe = await runLoadEnvBootstrap({
    DATABASE_PATH: explicitPath,
    DEVANYWHERE_HOME: os.tmpdir(),
  });
  assert.equal(probe.databasePath, explicitPath);
});
