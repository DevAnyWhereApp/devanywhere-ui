import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';

import { Codex } from '@openai/codex-sdk';
import type { Thread, ThreadOptions } from '@openai/codex-sdk';

import { closeConnection, initializeDatabase, modelSourcesDb } from '@/modules/database/index.js';
import { CodexProviderModels } from '@/modules/providers/list/codex/codex-models.provider.js';
import { codexRuntime } from '@/modules/providers/list/codex/codex-runtime.provider.js';

/**
 * Model-source registry injection for the Codex runtime + catalog (Task 5).
 *
 * Isolation follows the repository-integration-test pattern: a tmp sqlite via
 * DATABASE_PATH (real dvaSourceRegistryService singleton, zero new test
 * seams), and a tmp DVA_CODEX_HOME so the config.toml ecosystem is fully
 * deterministic. The SDK constructor options are read back from the instance
 * (`Codex` stores them on `this.options`), captured inside the same
 * prototype-mocked startThread the other codex-runtime tests use.
 */

type CapturedCodexOptions = {
  codexPathOverride?: string;
  env?: Record<string, string>;
  config?: Record<string, unknown>;
};

async function isolateRegistries(t: TestContext): Promise<{ dbDir: string; codexHome: string }> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const previousCodexHome = process.env.DVA_CODEX_HOME;
  const dbDir = await mkdtemp(path.join(os.tmpdir(), 'codex-src-inj-db-'));
  const codexHome = await mkdtemp(path.join(os.tmpdir(), 'codex-src-inj-home-'));

  closeConnection();
  process.env.DATABASE_PATH = path.join(dbDir, 'auth.db');
  await writeFile(process.env.DATABASE_PATH, '');
  await initializeDatabase();
  process.env.DVA_CODEX_HOME = codexHome;

  t.after(async () => {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    if (previousCodexHome === undefined) {
      delete process.env.DVA_CODEX_HOME;
    } else {
      process.env.DVA_CODEX_HOME = previousCodexHome;
    }
    await rm(dbDir, { recursive: true, force: true });
    await rm(codexHome, { recursive: true, force: true });
  });

  return { dbDir, codexHome };
}

async function runCodexOnce(t: TestContext, model: string): Promise<{ options?: CapturedCodexOptions; messages: unknown[] }> {
  let options: CapturedCodexOptions | undefined;
  const thread = {
    id: 'native-thread',
    async runStreamed() {
      return {
        events: (async function* () {
          yield { type: 'thread.started', thread_id: 'native-thread' };
        })(),
      };
    },
  } as unknown as Thread;

  t.mock.method(Codex.prototype, 'startThread', function (this: unknown, _threadOptions?: ThreadOptions) {
    options = (this as { options?: CapturedCodexOptions }).options;
    return thread;
  });

  const messages: unknown[] = [];
  const context = {
    resolveProviderSessionId: () => null,
    resolveResumeModel: async (_sessionId: unknown, requested: unknown) => requested,
    getProviderModels: async () => ({ OPTIONS: [], DEFAULT: model }),
    normalizeMessage: () => [],
    isProviderInstalled: async () => true,
  };

  await codexRuntime.run('hey there', {
    model,
    cwd: process.cwd(),
  }, { isWebSocketWriter: true, send: (message: unknown) => { messages.push(message); } }, context);

  return { options, messages };
}

test('codex runtime routes a registry-served model through dva_src_<id> --config with the key only in env', async (t) => {
  await isolateRegistries(t);
  modelSourcesDb.createModelSource({
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3'],
    apiKey: 'sk-registry-secret',
  });
  process.env.DVA_CODEX_SRC_SENTINEL = 'sentinel-alive';
  t.after(() => {
    delete process.env.DVA_CODEX_SRC_SENTINEL;
  });

  const { options, messages } = await runCodexOnce(t, 'kimi-k3');

  assert.ok(
    messages.some((message: any) => message.kind === 'complete' && message.exitCode === 0),
    'run should complete cleanly so the captured options reflect the real client build',
  );
  assert.deepEqual(options?.config, {
    model_provider: 'dva_src_1',
    model_providers: {
      dva_src_1: {
        name: 'Moonshot Gateway',
        base_url: 'https://api.moonshot.cn/v1',
        env_key: 'DVA_SRC_1_KEY',
        wire_api: 'chat',
      },
    },
  });
  assert.equal(options?.env?.DVA_SRC_1_KEY, 'sk-registry-secret');
  // The merge must build on the full inherited env (applyAgentSearchPath
  // output when the engine resolved through the login shell, process.env
  // otherwise) — the SDK replaces the child env outright when env is set.
  assert.equal(options?.env?.DVA_CODEX_SRC_SENTINEL, 'sentinel-alive');
  // api_key never rides in config: only the env var NAME goes to the CLI.
  assert.ok(!JSON.stringify(options?.config ?? {}).includes('sk-registry-secret'));
});

test('codex runtime keeps the config.toml pairing untouched when the registry misses', async (t) => {
  const { codexHome } = await isolateRegistries(t);
  await writeFile(
    path.join(codexHome, 'config.toml'),
    [
      'model = "legacy-model"',
      'model_provider = "zai"',
      '',
      '[model_providers.zai]',
      'name = "Z AI"',
      'base_url = "https://api.z.ai/v1"',
      '',
    ].join('\n'),
  );

  const { options, messages } = await runCodexOnce(t, 'legacy-model');

  assert.ok(messages.some((message: any) => message.kind === 'complete' && message.exitCode === 0));
  assert.deepEqual(options?.config, { model_provider: 'zai' });
  assert.ok(!JSON.stringify(options?.config ?? {}).includes('dva_src'));
  assert.ok(!Object.keys(options?.env ?? {}).some((key) => key.startsWith('DVA_SRC_')));
});

test('codex catalog lists registry-sourced openai models ahead of config.toml and dedups same-name in the registry\'s favor', async (t) => {
  const { codexHome } = await isolateRegistries(t);
  modelSourcesDb.createModelSource({
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3'],
    apiKey: 'sk-registry-secret',
  });

  const catalogOnly = await new CodexProviderModels().getSupportedModels();
  assert.deepEqual(catalogOnly.OPTIONS, [
    {
      value: 'kimi-k3',
      label: 'kimi-k3 · Moonshot Gateway',
      description: '来源注入',
    },
  ]);
  assert.equal(catalogOnly.DEFAULT, 'kimi-k3');

  const catalogPath = path.join(codexHome, 'catalog.json');
  await writeFile(catalogPath, JSON.stringify({
    models: [
      { slug: 'kimi-k3', visibility: 'list', display_name: 'Kimi via toml' },
      { slug: 'toml-model', visibility: 'list', display_name: 'TOML Model' },
    ],
  }));
  await writeFile(
    path.join(codexHome, 'config.toml'),
    [
      'model = "toml-model"',
      'model_provider = "zai"',
      `model_catalog_json = "${catalogPath}"`,
      '',
      '[model_providers.zai]',
      'name = "Z AI"',
      'base_url = "https://api.z.ai/v1"',
      '',
    ].join('\n'),
  );

  const merged = await new CodexProviderModels().getSupportedModels();
  assert.deepEqual(merged.OPTIONS.map((option) => option.value), ['kimi-k3', 'toml-model']);
  assert.equal(merged.OPTIONS[0].description, '来源注入');
  assert.equal(merged.DEFAULT, 'kimi-k3');
});
