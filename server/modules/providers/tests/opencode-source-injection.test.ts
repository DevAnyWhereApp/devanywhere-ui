import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';

import { closeConnection, initializeDatabase, modelSourcesDb } from '@/modules/database/index.js';
import { OpenCodeProviderModels } from '@/modules/providers/list/opencode/opencode-models.provider.js';
import { opencodeRuntime } from '@/modules/providers/list/opencode/opencode-runtime.provider.js';
import { clearAgentCommandCache } from '@/shared/login-shell-command.js';

/**
 * Model-source registry injection for the OpenCode runtime + catalog (Task 6).
 *
 * Isolation follows the repository-integration-test pattern (same as the
 * codex-source-injection suite): a tmp sqlite via DATABASE_PATH (real
 * dvaSourceRegistryService singleton, zero new test seams) and a tmp
 * DEVANYWHERE_HOME so the generated opencode configs land in a scratch config
 * dir. A fake opencode executable on PATH captures its argv plus the injected
 * env keys through OPENCODE_ARGS_CAPTURE.
 *
 * The machine's real OpenCode state (auth store, config dir, provider API
 * keys) also feeds the connected-provider filter, so `isolateRegistries` pins
 * `OPENCODE_AUTH_DIR` / `OPENCODE_CONFIG_DIR_OVERRIDE` to the scratch home and
 * strips the provider API keys — nothing readable means the predefined
 * catalog is what every test sees, on every machine.
 */

type Capture = {
  args: string[];
  configEnv: string | null;
  sourceKey: string | null;
};

/** Provider API keys OpenCode reads straight from the environment. */
const OPENCODE_CONNECTED_STATE_ENV_KEYS = ['OPENCODE_API_KEY', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY'];

async function isolateRegistries(t: TestContext): Promise<{ home: string }> {
  const dbDir = await mkdtemp(path.join(os.tmpdir(), 'opencode-src-inj-db-'));
  const home = await mkdtemp(path.join(os.tmpdir(), 'opencode-src-inj-home-'));
  const previousEnv = new Map<string, string | undefined>();
  for (const key of ['DATABASE_PATH', 'DEVANYWHERE_HOME', 'OPENCODE_AUTH_DIR', 'OPENCODE_CONFIG_DIR_OVERRIDE', ...OPENCODE_CONNECTED_STATE_ENV_KEYS]) {
    previousEnv.set(key, process.env[key]);
  }

  closeConnection();
  process.env.DATABASE_PATH = path.join(dbDir, 'auth.db');
  await writeFile(process.env.DATABASE_PATH, '');
  await initializeDatabase();
  process.env.DEVANYWHERE_HOME = home;
  process.env.OPENCODE_AUTH_DIR = home;
  process.env.OPENCODE_CONFIG_DIR_OVERRIDE = home;
  for (const key of OPENCODE_CONNECTED_STATE_ENV_KEYS) {
    delete process.env[key];
  }

  t.after(async () => {
    closeConnection();
    for (const [key, value] of previousEnv) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
    await rm(dbDir, { recursive: true, force: true });
    await rm(home, { recursive: true, force: true });
  });

  return { home };
}

async function createFakeOpenCodeExecutable(binDir: string): Promise<void> {
  const scriptPath = path.join(binDir, 'opencode.js');
  await writeFile(scriptPath, `
const capturePath = process.env.OPENCODE_ARGS_CAPTURE;
if (capturePath) {
  require('node:fs').writeFileSync(capturePath, JSON.stringify({
    args: process.argv.slice(2),
    configEnv: process.env.OPENCODE_CONFIG ?? null,
    sourceKey: process.env.DVA_SRC_1_KEY ?? null,
  }));
}
console.log(JSON.stringify({ type: 'text', sessionID: 'open-live-src', text: 'assistant response' }));
console.log(JSON.stringify({ type: 'step_finish', sessionID: 'open-live-src' }));
`, 'utf8');

  if (process.platform === 'win32') {
    await writeFile(path.join(binDir, 'opencode.cmd'), '@echo off\r\nnode "%~dp0opencode.js" %*\r\n', 'utf8');
    return;
  }
  const commandPath = path.join(binDir, 'opencode');
  await writeFile(commandPath, '#!/bin/sh\nnode "$(dirname "$0")/opencode.js" "$@"\n', 'utf8');
  await chmod(commandPath, 0o755);
}

const findEnvKey = (name: string) =>
  Object.keys(process.env).find((key) => key.toLowerCase() === name.toLowerCase()) || name;

async function runOpenCodeOnce(
  t: TestContext,
  model: string,
): Promise<{ capture: Capture; binDir: string }> {
  const binDir = await mkdtemp(path.join(os.tmpdir(), 'opencode-src-inj-bin-'));
  const capturePath = path.join(binDir, 'capture.json');
  const pathKey = findEnvKey('PATH');
  const pathExtKey = findEnvKey('PATHEXT');
  const previousPath = process.env[pathKey];
  const previousPathExt = process.env[pathExtKey];
  const previousCapture = process.env.OPENCODE_ARGS_CAPTURE;
  const messages: unknown[] = [];
  const writer: {
    userId: null;
    sessionId: string | null;
    send: (message: unknown) => void;
    setSessionId: (sessionId: string) => void;
  } = {
    userId: null,
    sessionId: null,
    send(message: unknown) {
      messages.push(message);
    },
    setSessionId(sessionId: string) {
      this.sessionId = sessionId;
    },
  };
  const context = {
    resolveProviderSessionId: () => null,
    resolveResumeModel: async (_sessionId: unknown, requested: unknown) => requested,
    getProviderModels: async () => ({ OPTIONS: [], DEFAULT: model }),
    normalizeMessage: () => [],
    isProviderInstalled: async () => true,
  };

  await createFakeOpenCodeExecutable(binDir);
  process.env[pathKey] = `${binDir}${path.delimiter}${previousPath || ''}`;
  process.env.OPENCODE_ARGS_CAPTURE = capturePath;
  if (process.platform === 'win32') {
    process.env[pathExtKey] = previousPathExt?.toUpperCase().includes('.CMD')
      ? previousPathExt
      : `.COM;.EXE;.BAT;.CMD${previousPathExt ? `;${previousPathExt}` : ''}`;
  }
  clearAgentCommandCache();

  try {
    await opencodeRuntime.run('hey there', { model, cwd: binDir }, writer, context);
  } finally {
    if (previousPath === undefined) {
      delete process.env[pathKey];
    } else {
      process.env[pathKey] = previousPath;
    }
    if (previousPathExt === undefined) {
      delete process.env[pathExtKey];
    } else {
      process.env[pathExtKey] = previousPathExt;
    }
    if (previousCapture === undefined) {
      delete process.env.OPENCODE_ARGS_CAPTURE;
    } else {
      process.env.OPENCODE_ARGS_CAPTURE = previousCapture;
    }
    clearAgentCommandCache();
  }

  assert.ok(
    messages.some((message: any) => message.kind === 'complete' && message.exitCode === 0),
    'run should complete cleanly so the capture reflects the real spawn plan',
  );
  return { capture: JSON.parse(await readFile(capturePath, 'utf8')), binDir };
}

test('opencode runtime serves a registry model through the generated config with the key only in env', async (t) => {
  const { home } = await isolateRegistries(t);
  modelSourcesDb.createModelSource({
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3'],
    apiKey: 'sk-registry-secret',
  });

  const { capture } = await runOpenCodeOnce(t, 'kimi-k3');

  const modelIndex = capture.args.indexOf('--model');
  assert.notEqual(modelIndex, -1);
  assert.equal(capture.args[modelIndex + 1], 'dva_src_1/kimi-k3');

  const configPath = path.join(home, 'opencode-sources', 'src-1.json');
  assert.equal(capture.configEnv, configPath);
  assert.equal(capture.sourceKey, 'sk-registry-secret');
  assert.ok(existsSync(configPath));
  const written = readFileSync(configPath, 'utf8');
  assert.ok(written.includes('{env:DVA_SRC_1_KEY}'));
  assert.ok(!written.includes('sk-registry-secret'), 'api key must never reach the config file');
});

test('opencode runtime keeps serving a resumed dva_src_<id>/<model> selection', async (t) => {
  await isolateRegistries(t);
  modelSourcesDb.createModelSource({
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3'],
    apiKey: 'sk-registry-secret',
  });

  // A resumed session can carry the already-composed provider/model form;
  // injection must still engage instead of double-prefixing or missing.
  const { capture } = await runOpenCodeOnce(t, 'dva_src_1/kimi-k3');

  const modelIndex = capture.args.indexOf('--model');
  assert.equal(capture.args[modelIndex + 1], 'dva_src_1/kimi-k3');
  assert.ok(capture.configEnv?.endsWith(path.join('opencode-sources', 'src-1.json')));
  assert.equal(capture.sourceKey, 'sk-registry-secret');
});

test('opencode runtime leaves spawn env and argv untouched when the registry misses', async (t) => {
  await isolateRegistries(t);

  const { capture } = await runOpenCodeOnce(t, 'opencode/gpt-5.6-terra');

  const modelIndex = capture.args.indexOf('--model');
  assert.equal(capture.args[modelIndex + 1], 'opencode/gpt-5.6-terra');
  assert.equal(capture.configEnv, null);
  assert.equal(capture.sourceKey, null);
});

test('opencode catalog lists registry-sourced models ahead of the predefined catalog', async (t) => {
  await isolateRegistries(t);
  modelSourcesDb.createModelSource({
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3'],
    apiKey: 'sk-registry-secret',
  });

  // The CLI listing is machine state too: a real `opencode models` output wins
  // over the predefined catalog. An empty listing (the constructor seam) pins
  // the merge to the predefined side.
  const definition = await new OpenCodeProviderModels(async () => []).getSupportedModels();

  assert.equal(definition.OPTIONS[0].value, 'kimi-k3');
  assert.equal(definition.OPTIONS[0].label, 'kimi-k3 · Moonshot Gateway');
  assert.equal(definition.OPTIONS[0].description, '来源注入');
  assert.equal(definition.DEFAULT, 'kimi-k3');
  // Predefined catalog entries survive the merge (registry values are bare
  // names, predefined ones are provider-prefixed — different namespaces, so
  // nothing is deduped away).
  assert.ok(definition.OPTIONS.some((option) => option.value === 'opencode/gpt-5.6-terra'));
  const occurrences = definition.OPTIONS.filter((option) => option.value === 'kimi-k3');
  assert.equal(occurrences.length, 1);
});
