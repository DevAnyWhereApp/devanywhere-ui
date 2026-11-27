import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  dvaCodexCoherenceNote,
  dvaCodexConfigAuth,
  dvaCodexModelsFromConfig,
  dvaCodexProviderForModel,
  dvaCodexSourceProviderConfig,
} from '@/modules/dva/index.js';
import type { ModelSourceRecord } from '@/shared/types.js';

/** Runs fn with DVA_CODEX_HOME pointed at a temp dir holding the given files. */
async function withCodexHome(
  files: Record<string, string>,
  fn: (home: string) => void | Promise<void>,
): Promise<void> {
  const home = await mkdtemp(path.join(os.tmpdir(), 'dva-codex-config-'));
  const previous = process.env.DVA_CODEX_HOME;
  process.env.DVA_CODEX_HOME = home;
  try {
    for (const [name, content] of Object.entries(files)) {
      await writeFile(path.join(home, name), content, 'utf8');
    }
    await fn(home);
  } finally {
    if (previous === undefined) {
      delete process.env.DVA_CODEX_HOME;
    } else {
      process.env.DVA_CODEX_HOME = previous;
    }
    await rm(home, { recursive: true, force: true });
  }
}

const BEARER_CONFIG = `model = "deepseek-v4-pro"
model_provider = "deepseek"

[model_providers.deepseek]
name = "DeepSeek"
base_url = "https://api.deepseek.com/v1"
experimental_bearer_token = "sk-test-token"
`;

const ENV_KEY_CONFIG = `model = "MiniMax-M3"
model_provider = "minimax"

[model_providers.minimax]
name = "MiniMax"
base_url = "https://api.minimaxi.com/v1"
env_key = "DVA_TEST_MINIMAX_API_KEY"
`;

// The mismatched top-level pair the pairing logic must correct (2026-08-17
// incident: MiniMax-M3 sent to the deepseek endpoint).
const MISMATCHED_CONFIG = `model = "MiniMax-M3"
model_provider = "deepseek"

[model_providers.deepseek]
experimental_bearer_token = "sk-test-token"

[model_providers.minimax]
env_key = "DVA_TEST_MINIMAX_API_KEY"
`;

test('dvaCodexConfigAuth returns null without config.toml', async () => {
  await withCodexHome({}, () => {
    assert.equal(dvaCodexConfigAuth(), null);
  });
});

test('dvaCodexConfigAuth authenticates on experimental_bearer_token', async () => {
  await withCodexHome({ 'config.toml': BEARER_CONFIG }, () => {
    assert.deepEqual(dvaCodexConfigAuth(), {
      authenticated: true,
      email: 'API Key Auth',
      method: 'config.toml',
    });
  });
});

test('dvaCodexConfigAuth authenticates on env_key only when the env var is set', async () => {
  await withCodexHome({ 'config.toml': ENV_KEY_CONFIG }, () => {
    delete process.env.DVA_TEST_MINIMAX_API_KEY;
    assert.equal(dvaCodexConfigAuth(), null);

    process.env.DVA_TEST_MINIMAX_API_KEY = 'sk-env';
    try {
      assert.deepEqual(dvaCodexConfigAuth(), {
        authenticated: true,
        email: 'API Key Auth',
        method: 'env_key',
      });
    } finally {
      delete process.env.DVA_TEST_MINIMAX_API_KEY;
    }
  });
});

test('dvaCodexProviderForModel prefers profile files over the top-level provider', async () => {
  await withCodexHome({
    'config.toml': MISMATCHED_CONFIG,
    'work.config.toml': 'model = "my-custom-model"\nmodel_provider = "custom-prov"\n',
  }, () => {
    assert.equal(dvaCodexProviderForModel('my-custom-model'), 'custom-prov');
  });
});

test('dvaCodexProviderForModel corrects a stale top-level pair via the name heuristic', async () => {
  await withCodexHome({ 'config.toml': MISMATCHED_CONFIG }, () => {
    assert.equal(dvaCodexProviderForModel('MiniMax-M3'), 'minimax');
  });
});

test('dvaCodexProviderForModel falls back to the top-level provider without evidence', async () => {
  await withCodexHome({ 'config.toml': MISMATCHED_CONFIG }, () => {
    assert.equal(dvaCodexProviderForModel('gpt-5.5'), 'deepseek');
    assert.equal(dvaCodexProviderForModel(null), null);
    assert.equal(dvaCodexProviderForModel(''), null);
  });
  await withCodexHome({}, () => {
    assert.equal(dvaCodexProviderForModel('gpt-5.5'), null);
  });
});

test('dvaCodexCoherenceNote explains a corrected top-level pair, in Chinese', async () => {
  await withCodexHome({ 'config.toml': MISMATCHED_CONFIG }, () => {
    const note = dvaCodexCoherenceNote('MiniMax-M3');
    assert.ok(note);
    assert.match(note, /MiniMax-M3 在 config\.toml 里绑定的 provider 是 deepseek/);
    assert.match(note, /本次会话已自动改用 minimax/);
    // A non-top-level model is a normal cross-provider pick: silent.
    assert.equal(dvaCodexCoherenceNote('deepseek-v4-pro'), null);
  });
});

test('dvaCodexCoherenceNote stays silent when the top-level pair is consistent', async () => {
  await withCodexHome({ 'config.toml': ENV_KEY_CONFIG }, () => {
    assert.equal(dvaCodexCoherenceNote('MiniMax-M3'), null);
  });
});

test('dvaCodexModelsFromConfig returns null without config.toml', async () => {
  await withCodexHome({}, () => {
    assert.equal(dvaCodexModelsFromConfig(), null);
  });
});

test('dvaCodexModelsFromConfig pins the top-level model with its provider pairing', async () => {
  await withCodexHome({ 'config.toml': BEARER_CONFIG }, () => {
    const def = dvaCodexModelsFromConfig();
    assert.ok(def);
    assert.equal(def.DEFAULT, 'deepseek-v4-pro');
    assert.equal(def.OPTIONS.length, 1);
    assert.equal(def.OPTIONS[0].value, 'deepseek-v4-pro');
    assert.equal(def.OPTIONS[0].label, 'deepseek-v4-pro · deepseek');
    assert.equal(def.OPTIONS[0].description, 'codex config.toml');
    assert.equal(def.OPTIONS[0].effort?.default, 'high');
    assert.deepEqual(def.OPTIONS[0].effort?.values.map((v) => v.value), ['low', 'medium', 'high', 'max']);
  });
});

test('dvaCodexModelsFromConfig reads model_catalog_json (sorted, filtered, paired)', async () => {
  const catalog = {
    models: [
      {
        slug: 'MiniMax-M3',
        visibility: 'list',
        priority: 2,
        display_name: 'MiniMax M3',
        supported_reasoning_levels: [{ effort: 'low' }, { effort: 'high' }],
        default_reasoning_level: 'low',
      },
      { slug: 'hidden-model', visibility: 'hidden' },
      { slug: 'no-api', visibility: 'list', supported_in_api: false },
      { slug: 'deepseek-v4-pro', visibility: 'list', priority: 1 },
    ],
  };
  const originalHomedir = os.homedir;
  await withCodexHome({}, async (home) => {
    // `~/` in model_catalog_json expands against the user's home directory.
    (os as { homedir: () => string }).homedir = () => home;
    try {
      await writeFile(path.join(home, 'catalog.json'), JSON.stringify(catalog), 'utf8');
      await writeFile(
        path.join(home, 'config.toml'),
        'model = "MiniMax-M3"\nmodel_provider = "minimax"\nmodel_catalog_json = "~/catalog.json"\n\n[model_providers.minimax]\nenv_key = "DVA_TEST_MINIMAX_API_KEY"\n\n[model_providers.deepseek]\nexperimental_bearer_token = "sk-test-token"\n',
        'utf8',
      );

      const def = dvaCodexModelsFromConfig();
      assert.ok(def);
      // priority 1 before priority 2; hidden/non-API entries filtered out; the
      // top-level model is already in the catalog so it is not duplicated.
      assert.deepEqual(def.OPTIONS.map((o) => o.value), ['deepseek-v4-pro', 'MiniMax-M3']);
      assert.equal(def.DEFAULT, 'MiniMax-M3');
      assert.equal(def.OPTIONS[0].label, 'deepseek-v4-pro · deepseek');
      assert.equal(def.OPTIONS[1].label, 'MiniMax-M3 · minimax');
      assert.equal(def.OPTIONS[1].description, 'MiniMax M3');
      assert.equal(def.OPTIONS[1].effort?.default, 'low');
      assert.deepEqual(def.OPTIONS[1].effort?.values.map((v) => v.value), ['low', 'high']);
    } finally {
      (os as { homedir: () => string }).homedir = originalHomedir;
    }
  });
});

// The registry-branch provider table codex-runtime.provider.js feeds the SDK as
// `options.config` (flattened into `-c key=value` argv). codex 0.166.0 refuses
// `wire_api = "chat"` at config load (measured, e2e-leg-report §3.2), so the
// value must come from the source row instead of being pinned.
function makeSource(overrides: Partial<ModelSourceRecord> = {}): ModelSourceRecord {
  return {
    id: 1,
    label: 'MiniMax',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.minimax.cn/v1',
    anthropicModels: [],
    openaiModels: ['MiniMax-M3.1-Flash'],
    apiKey: 'sk-source-secret',
    tokenKey: 'ANTHROPIC_AUTH_TOKEN',
    openaiWireApi: 'chat',
    isDefaultAnthropic: false,
    isDefaultOpenai: true,
    createdAt: '2026-11-05 00:00:00',
    updatedAt: '2026-11-05 00:00:00',
    ...overrides,
  };
}

test('dvaCodexSourceProviderConfig builds the dva_src_<id> provider table with the source wire_api', () => {
  const responses = dvaCodexSourceProviderConfig(makeSource({ openaiWireApi: 'responses' }), 'DVA_SRC_1_KEY');
  assert.deepEqual(responses, {
    model_provider: 'dva_src_1',
    model_providers: {
      dva_src_1: {
        name: 'MiniMax',
        base_url: 'https://api.minimax.cn/v1',
        env_key: 'DVA_SRC_1_KEY',
        wire_api: 'responses',
      },
    },
  });

  const chat = dvaCodexSourceProviderConfig(makeSource({ openaiWireApi: 'chat' }), 'DVA_SRC_1_KEY');
  assert.equal(chat?.model_providers?.dva_src_1?.wire_api, 'chat');
});

test('dvaCodexSourceProviderConfig defaults to chat when the record carries no usable wire_api', () => {
  const chat = dvaCodexSourceProviderConfig(makeSource(), 'DVA_SRC_1_KEY');
  assert.equal(chat?.model_providers?.dva_src_1?.wire_api, 'chat');
});

test('dvaCodexSourceProviderConfig returns null without an openai base url', () => {
  assert.equal(dvaCodexSourceProviderConfig(makeSource({ openaiBaseUrl: null }), 'DVA_SRC_1_KEY'), null);
});
