import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import type { ModelSourceRow } from '@/modules/database/index.js';
import {
  createDvaSourceRegistryService,
  dvaEnvForModel,
  dvaModelsDefinition,
  setDvaSourceRegistryForTests,
} from '@/modules/dva/index.js';

// The registry service never reads providers.json itself (the triple fallback is
// composed in provider-resolver by Task 4); the precedence test still pins a real
// providers.json triple next to the registry hit, so the "registry wins" assertion
// is made against a live triple, not a hypothetical one.
const ENV_KEYS = ['DVA_PROVIDERS_JSON'] as const;

type EnvKey = (typeof ENV_KEYS)[number];

const withEnv = (overrides: Partial<Record<EnvKey, string>>, fn: () => void) => {
  const original: Partial<Record<EnvKey, string | undefined>> = {};
  for (const key of ENV_KEYS) {
    original[key] = process.env[key];
  }
  for (const key of ENV_KEYS) {
    const value = overrides[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  }
};

const makeTmpDir = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'dva-source-registry-'));

const REGISTRY_ROW: ModelSourceRow = {
  id: 7,
  label: '我的中转',
  anthropic_base_url: 'https://relay.example.com',
  openai_base_url: null,
  anthropic_models: JSON.stringify(['mimo-v2.5', 'MiniMax-M3']),
  openai_models: '[]',
  api_key: 'reg-secret',
  token_key: 'ANTHROPIC_API_KEY',
  openai_wire_api: 'chat',
  is_default_anthropic: 1,
  is_default_openai: 0,
  created_at: '2026-11-05 00:00:00',
  updated_at: '2026-11-05 00:00:00',
};

const stubDb = (rows: ModelSourceRow[], findImpl?: (family: 'anthropic' | 'openai', model: string) => ModelSourceRow | null) => ({
  findSourceForModel: findImpl
    ?? ((family: 'anthropic' | 'openai', model: string) =>
      rows.find((row) => {
        const column = family === 'anthropic' ? row.anthropic_models : row.openai_models;
        return (JSON.parse(column) as string[]).includes(model);
      }) ?? null),
  listModelSources: () => rows,
});

// Task 4 把组合层接进了 dvaEnvForModel / dvaModelsDefinition：它们现在会先咨询真实
// 登记簿单例。本文件有一处对这两个组合入口的调用（下方"registry source wins"测试），
// 文件级安装空登记簿 = 让组合在该调用处落定三元组，同时保证本文件永不触碰真实
// model_sources 表（干净测试机上也不会被 better-sqlite3 建出真 auth.db）。
setDvaSourceRegistryForTests(createDvaSourceRegistryService({
  findSourceForModel: () => null,
  listModelSources: () => [],
}));

test('findSourceForModel maps the row to a camelCase record with parsed model arrays', () => {
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW]));
  assert.deepEqual(service.findSourceForModel('anthropic', 'mimo-v2.5'), {
    id: 7,
    label: '我的中转',
    anthropicBaseUrl: 'https://relay.example.com',
    openaiBaseUrl: null,
    anthropicModels: ['mimo-v2.5', 'MiniMax-M3'],
    openaiModels: [],
    apiKey: 'reg-secret',
    tokenKey: 'ANTHROPIC_API_KEY',
    openaiWireApi: 'chat',
    isDefaultAnthropic: true,
    isDefaultOpenai: false,
    createdAt: '2026-11-05 00:00:00',
    updatedAt: '2026-11-05 00:00:00',
  });
});

test('findSourceForModel carries the stored wire_api onto the record', () => {
  const responsesRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    id: 8,
    anthropic_base_url: null,
    openai_base_url: 'https://api.minimax.cn/v1',
    anthropic_models: '[]',
    openai_models: JSON.stringify(['MiniMax-M3.1-Flash']),
    openai_wire_api: 'responses',
  };
  const service = createDvaSourceRegistryService(stubDb([responsesRow]));
  assert.equal(service.findSourceForModel('openai', 'MiniMax-M3.1-Flash')?.openaiWireApi, 'responses');
});

test('findSourceForModel normalizes a legacy/garbage wire_api value to chat', () => {
  // Upgraded installs may carry any TEXT in the column (pre-0.166 codex ignored
  // it entirely); the record shape is the 'chat' | 'responses' union with the
  // safe default collapsing everything else.
  const legacyRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    openai_wire_api: 'something-ancient' as ModelSourceRow['openai_wire_api'],
  };
  const service = createDvaSourceRegistryService(stubDb([legacyRow]));
  assert.equal(service.findSourceForModel('anthropic', 'mimo-v2.5')?.openaiWireApi, 'chat');
});

test('findSourceForModel returns null on miss and swallows db errors', () => {
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW]));
  assert.equal(service.findSourceForModel('anthropic', 'no-such-model'), null);
  assert.equal(service.findSourceForModel('openai', 'mimo-v2.5'), null);

  const throwing = createDvaSourceRegistryService({
    findSourceForModel: () => {
      throw new Error('db gone');
    },
    listModelSources: () => {
      throw new Error('db gone');
    },
  });
  assert.equal(throwing.findSourceForModel('anthropic', 'mimo-v2.5'), null);
});

test('envForModel honors tokenKey=ANTHROPIC_API_KEY for the anthropic family', () => {
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW]));
  assert.deepEqual(service.envForModel('anthropic', 'mimo-v2.5'), {
    ANTHROPIC_BASE_URL: 'https://relay.example.com',
    ANTHROPIC_API_KEY: 'reg-secret',
  });
});

test('envForModel uses ANTHROPIC_AUTH_TOKEN when the record keeps the default tokenKey', () => {
  const row: ModelSourceRow = { ...REGISTRY_ROW, token_key: 'ANTHROPIC_AUTH_TOKEN' };
  const service = createDvaSourceRegistryService(stubDb([row]));
  assert.deepEqual(service.envForModel('anthropic', 'MiniMax-M3'), {
    ANTHROPIC_BASE_URL: 'https://relay.example.com',
    ANTHROPIC_AUTH_TOKEN: 'reg-secret',
  });
});

test('envForModel injects the source-scoped env key for the openai family', () => {
  const row: ModelSourceRow = {
    ...REGISTRY_ROW,
    id: 3,
    anthropic_base_url: null,
    openai_base_url: 'https://relay.example.com/v1',
    anthropic_models: '[]',
    openai_models: JSON.stringify(['kimi-k3']),
  };
  const service = createDvaSourceRegistryService(stubDb([row]));
  assert.deepEqual(service.envForModel('openai', 'kimi-k3'), {
    DVA_SRC_3_KEY: 'reg-secret',
  });
});

test('envForModel returns {} when the family base URL is missing on the matched record', () => {
  // A model can be listed in a family column while that family's base URL is null
  // (the table CHECK only requires one of the two). A half-built env would send the
  // key to the vendor default endpoint, so the safe default is no env at all.
  const row: ModelSourceRow = {
    ...REGISTRY_ROW,
    anthropic_base_url: null,
    openai_base_url: 'https://relay.example.com/v1',
  };
  const service = createDvaSourceRegistryService(stubDb([row]));
  assert.deepEqual(service.envForModel('anthropic', 'mimo-v2.5'), {});
});

test('envForModel returns {} on miss and never throws when the db is broken', () => {
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW]));
  assert.deepEqual(service.envForModel('anthropic', 'no-such-model'), {});
  assert.deepEqual(service.envForModel('openai', 'mimo-v2.5'), {});

  const throwing = createDvaSourceRegistryService({
    findSourceForModel: () => {
      throw new Error('db gone');
    },
    listModelSources: () => [],
  });
  assert.deepEqual(throwing.envForModel('anthropic', 'mimo-v2.5'), {});
});

test('registry source wins over a same-named scanned triple (Review Focus #3)', () => {
  const dir = makeTmpDir();
  const file = path.join(dir, 'providers.json');
  fs.writeFileSync(file, JSON.stringify({
    triples: [{
      label: '扫描三元组',
      baseUrl: 'https://triple.example.com',
      token: 'triple-secret',
      model: 'mimo-v2.5',
    }],
  }), { mode: 0o600 });

  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    // Both sources really exist for the same model…
    assert.equal(dvaEnvForModel('mimo-v2.5').ANTHROPIC_BASE_URL, 'https://triple.example.com');
    // …and the registry answer must be the registry's, not the triple's fan-out env.
    const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW]));
    assert.deepEqual(service.envForModel('anthropic', 'mimo-v2.5'), {
      ANTHROPIC_BASE_URL: 'https://relay.example.com',
      ANTHROPIC_API_KEY: 'reg-secret',
    });
    // The model catalog side stays registry-only as well: no 接入发现 triple items.
    assert.deepEqual(service.modelsForProvider('claude'), [
      { value: 'mimo-v2.5', label: 'mimo-v2.5 · 我的中转', description: '来源注入' },
      { value: 'MiniMax-M3', label: 'MiniMax-M3 · 我的中转', description: '来源注入' },
    ]);
    assert.equal(dvaModelsDefinition()?.OPTIONS[0]?.description?.startsWith('接入发现'), true);
  });
});

test('envKeyForSource builds DVA_SRC_<id>_KEY', () => {
  const service = createDvaSourceRegistryService(stubDb([]));
  assert.equal(service.envKeyForSource({
    id: 3,
    label: 'x',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://a.b',
    anthropicModels: [],
    openaiModels: [],
    apiKey: 'k',
    tokenKey: 'ANTHROPIC_AUTH_TOKEN',
    openaiWireApi: 'chat',
    isDefaultAnthropic: false,
    isDefaultOpenai: false,
    createdAt: '2026-11-05 00:00:00',
    updatedAt: '2026-11-05 00:00:00',
  }), 'DVA_SRC_3_KEY');
});

test('modelsForProvider lists only the provider family models across all sources', () => {
  const openaiRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    id: 9,
    label: '第二来源',
    anthropic_models: '[]',
    openai_models: JSON.stringify(['kimi-k3', 'gpt-x']),
  };
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW, openaiRow]));

  assert.deepEqual(service.modelsForProvider('claude'), [
    { value: 'mimo-v2.5', label: 'mimo-v2.5 · 我的中转', description: '来源注入' },
    { value: 'MiniMax-M3', label: 'MiniMax-M3 · 我的中转', description: '来源注入' },
  ]);
  assert.deepEqual(service.modelsForProvider('codex'), [
    { value: 'kimi-k3', label: 'kimi-k3 · 第二来源', description: '来源注入' },
    { value: 'gpt-x', label: 'gpt-x · 第二来源', description: '来源注入' },
  ]);
  assert.deepEqual(service.modelsForProvider('opencode'), [
    { value: 'kimi-k3', label: 'kimi-k3 · 第二来源', description: '来源注入' },
    { value: 'gpt-x', label: 'gpt-x · 第二来源', description: '来源注入' },
  ]);
});

test('modelsForProvider returns [] on db errors', () => {
  const service = createDvaSourceRegistryService({
    findSourceForModel: () => null,
    listModelSources: () => {
      throw new Error('db gone');
    },
  });
  assert.deepEqual(service.modelsForProvider('claude'), []);
  assert.deepEqual(service.modelsForProvider('codex'), []);
});

test('modelsForProvider dedupes same-named models across sources; first registration wins (Ruling)', () => {
  // 三机实测 2026-11-05：同一模型在登记簿层面出现两次时目录必须只出一条（同名去重、
  // 登记优先——与 dvaModelsDefinition/dvaCodexModelsDefinition 的 2026-11-05 裁决同一口径）。
  const secondRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    id: 9,
    label: '第二来源',
    anthropic_models: JSON.stringify(['MiniMax-M3']),
    openai_models: JSON.stringify(['kimi-k3', 'gpt-x']),
  };
  const service = createDvaSourceRegistryService(stubDb([REGISTRY_ROW, secondRow]));

  // 'MiniMax-M3' is listed by both sources for the anthropic family: one entry,
  // and it is the first source's (登记优先).
  assert.deepEqual(service.modelsForProvider('claude'), [
    { value: 'mimo-v2.5', label: 'mimo-v2.5 · 我的中转', description: '来源注入' },
    { value: 'MiniMax-M3', label: 'MiniMax-M3 · 我的中转', description: '来源注入' },
  ]);
  assert.deepEqual(service.modelsForProvider('codex'), [
    { value: 'kimi-k3', label: 'kimi-k3 · 第二来源', description: '来源注入' },
    { value: 'gpt-x', label: 'gpt-x · 第二来源', description: '来源注入' },
  ]);
  // Same model listed twice inside ONE source's family list dedupes as well.
  const dupInOneRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    openai_models: JSON.stringify(['kimi-k3', 'kimi-k3']),
  };
  const single = createDvaSourceRegistryService(stubDb([dupInOneRow]));
  assert.deepEqual(single.modelsForProvider('opencode'), [
    { value: 'kimi-k3', label: 'kimi-k3 · 我的中转', description: '来源注入' },
  ]);
});
