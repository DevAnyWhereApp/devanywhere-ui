import assert from 'node:assert/strict';
import test from 'node:test';

import type { ModelSourceRow } from '@/modules/database/index.js';
import {
  buildKimiSourceEnv,
  buildKimiSourceEnvForFamily,
  createDvaSourceRegistryService,
  resolveKimiSourceForModel,
} from '@/modules/dva/index.js';
import type { ModelSourceRecord } from '@/shared/types.js';

// Row fixture shape mirrors model-sources.service.test.ts: snake_case storage
// rows are what createDvaSourceRegistryService consumes; the record-based
// assertions below use the camelCase projection it returns.
const ANTHROPIC_ROW: ModelSourceRow = {
  id: 7,
  label: '我的中转',
  anthropic_base_url: 'https://relay.example.com',
  openai_base_url: null,
  anthropic_models: JSON.stringify(['GLM-5', 'MiniMax-M3']),
  openai_models: '[]',
  api_key: 'reg-secret',
  token_key: 'ANTHROPIC_API_KEY',
  openai_wire_api: 'chat',
  is_default_anthropic: 1,
  is_default_openai: 0,
  created_at: '2026-11-06 00:00:00',
  updated_at: '2026-11-06 00:00:00',
};

const OPENAI_ROW: ModelSourceRow = {
  id: 9,
  label: 'DeepSeek 中转',
  anthropic_base_url: null,
  openai_base_url: 'https://api.deepseek.com',
  anthropic_models: '[]',
  openai_models: JSON.stringify(['deepseek-v4']),
  api_key: 'ds-secret',
  token_key: 'ANTHROPIC_AUTH_TOKEN',
  openai_wire_api: 'chat',
  is_default_anthropic: 0,
  is_default_openai: 1,
  created_at: '2026-11-06 00:00:00',
  updated_at: '2026-11-06 00:00:00',
};

const stubDb = (rows: ModelSourceRow[]) => ({
  findSourceForModel: (family: 'anthropic' | 'openai', model: string) =>
    rows.find((row) => {
      const column = family === 'anthropic' ? row.anthropic_models : row.openai_models;
      return (JSON.parse(column) as string[]).includes(model);
    }) ?? null,
  listModelSources: () => rows,
});

const recordOf = (row: ModelSourceRow): ModelSourceRecord => {
  const record = createDvaSourceRegistryService(stubDb([row])).findSourceForModel(
    row.anthropic_models !== '[]' ? 'anthropic' : 'openai',
    JSON.parse(row.anthropic_models !== '[]' ? row.anthropic_models : row.openai_models)[0] as string,
  );
  assert.ok(record, 'the fixture row must resolve to a record');
  return record;
};

// --------------------------- env shape ---------------------------

test('buildKimiSourceEnv maps an anthropic-family record onto the full KIMI_MODEL_* env family', () => {
  const env = buildKimiSourceEnv(recordOf(ANTHROPIC_ROW), 'GLM-5');
  assert.deepEqual(env, {
    KIMI_MODEL_NAME: 'GLM-5',
    KIMI_MODEL_API_KEY: 'reg-secret',
    KIMI_MODEL_PROVIDER_TYPE: 'anthropic',
    KIMI_MODEL_BASE_URL: 'https://relay.example.com',
    KIMI_MODEL_DISPLAY_NAME: '我的中转',
    KIMI_MODEL_MAX_CONTEXT_SIZE: '262144',
  });
});

test('buildKimiSourceEnv maps an openai-family record onto PROVIDER_TYPE openai with the openai endpoint', () => {
  const env = buildKimiSourceEnv(recordOf(OPENAI_ROW), 'deepseek-v4');
  assert.equal(env.KIMI_MODEL_PROVIDER_TYPE, 'openai');
  assert.equal(env.KIMI_MODEL_BASE_URL, 'https://api.deepseek.com');
  assert.equal(env.KIMI_MODEL_API_KEY, 'ds-secret');
  assert.equal(env.KIMI_MODEL_NAME, 'deepseek-v4');
});

test('an openai_responses wire api still maps to PROVIDER_TYPE openai', () => {
  // KIMI_MODEL_PROVIDER_TYPE documents only kimi/anthropic/openai; a
  // responses-wire source falls back to openai. Whether the synthesized
  // provider actually speaks responses is the T8 spike item ④ (【待验证】) —
  // the env must never carry an undocumented value in the meantime.
  const row: ModelSourceRow = { ...OPENAI_ROW, openai_wire_api: 'responses' };
  const env = buildKimiSourceEnv(recordOf(row), 'deepseek-v4');
  assert.equal(env.KIMI_MODEL_PROVIDER_TYPE, 'openai');
});

test('a record without an api key injects nothing rather than a half env', () => {
  const record = { ...recordOf(ANTHROPIC_ROW), apiKey: '' };
  assert.deepEqual(buildKimiSourceEnv(record, 'GLM-5'), {});
});

test('a record without its family endpoint injects nothing rather than routing to the vendor default', () => {
  // Same discipline as the registry envForModel: a key without an endpoint
  // would silently hit the vendor's default base_url — wrong vendor, real bill.
  const record = { ...recordOf(ANTHROPIC_ROW), anthropicBaseUrl: null };
  assert.deepEqual(buildKimiSourceEnv(record, 'GLM-5'), {});
  const openaiRecord = { ...recordOf(OPENAI_ROW), openaiBaseUrl: null };
  assert.deepEqual(buildKimiSourceEnv(openaiRecord, 'deepseek-v4'), {});
});

test('the family comes from the record itself: a model listed in both families resolves anthropic-first', () => {
  const row: ModelSourceRow = {
    ...ANTHROPIC_ROW,
    openai_base_url: 'https://api.deepseek.com',
    openai_models: JSON.stringify(['GLM-5', 'deepseek-v4']),
  };
  const record = recordOf(row);
  assert.equal(buildKimiSourceEnv(record, 'GLM-5').KIMI_MODEL_PROVIDER_TYPE, 'anthropic');
  assert.equal(buildKimiSourceEnv(record, 'deepseek-v4').KIMI_MODEL_PROVIDER_TYPE, 'openai');
  // A model in neither list (e.g. a context-window-suffix variant) falls back
  // to the family whose endpoint exists, matching the anthropic-first order.
  assert.equal(buildKimiSourceEnv(record, 'GLM-5[1m]').KIMI_MODEL_PROVIDER_TYPE, 'anthropic');
});

// --------------------------- source resolution ---------------------------

test('resolveKimiSourceForModel prefers the anthropic family and binds the source row id as the domain', () => {
  const service = createDvaSourceRegistryService(stubDb([ANTHROPIC_ROW, OPENAI_ROW]));
  assert.deepEqual(resolveKimiSourceForModel('GLM-5', service), { family: 'anthropic', domain: '7' });
  assert.deepEqual(resolveKimiSourceForModel('deepseek-v4', service), { family: 'openai', domain: '9' });
});

test('resolveKimiSourceForModel returns null for a miss and for an absent model', () => {
  const service = createDvaSourceRegistryService(stubDb([ANTHROPIC_ROW]));
  assert.equal(resolveKimiSourceForModel('unknown-model', service), null);
  assert.equal(resolveKimiSourceForModel(null, service), null);
  assert.equal(resolveKimiSourceForModel(undefined, service), null);
  assert.equal(resolveKimiSourceForModel('', service), null);
});

test('resolveKimiSourceForModel swallows a throwing registry and returns null', () => {
  const service = createDvaSourceRegistryService({
    findSourceForModel: () => {
      throw new Error('db gone');
    },
    listModelSources: () => {
      throw new Error('db gone');
    },
  });
  assert.equal(resolveKimiSourceForModel('GLM-5', service), null);
});

test('buildKimiSourceEnvForFamily looks the record up by family and builds the same env', () => {
  const service = createDvaSourceRegistryService(stubDb([ANTHROPIC_ROW, OPENAI_ROW]));
  assert.deepEqual(buildKimiSourceEnvForFamily('anthropic', 'GLM-5', service), {
    KIMI_MODEL_NAME: 'GLM-5',
    KIMI_MODEL_API_KEY: 'reg-secret',
    KIMI_MODEL_PROVIDER_TYPE: 'anthropic',
    KIMI_MODEL_BASE_URL: 'https://relay.example.com',
    KIMI_MODEL_DISPLAY_NAME: '我的中转',
    KIMI_MODEL_MAX_CONTEXT_SIZE: '262144',
  });
  assert.deepEqual(buildKimiSourceEnvForFamily('openai', 'unknown-model', service), {});
});
