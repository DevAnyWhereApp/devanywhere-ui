import assert from 'node:assert/strict';
import { existsSync, readFileSync, statSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';

import { dvaOpenCodeSourceConfig } from '@/modules/dva/opencode-source-config.js';
import type { ModelSourceRecord } from '@/shared/types.js';

/**
 * DevAnyWhere 自有 OpenCode 配置生成（Task 6）。
 *
 * Shape contract (task-6 brief): `{ provider: { 'dva_src_<id>': { npm:
 * '@ai-sdk/openai-compatible', name: label, options: { baseURL, apiKey:
 * '{env:DVA_SRC_<id>_KEY}' }, models: { <m>: { name: <m> } } } } }` written
 * under `getConfigDir()/opencode-sources/src-<id>.json`; the api key only ever
 * leaves this process as a child-env value, never inside the config file.
 * Idempotent: an unchanged body must not be rewritten (mtime stable).
 */

function makeRecord(overrides: Partial<ModelSourceRecord> = {}): ModelSourceRecord {
  return {
    id: 1,
    label: 'Moonshot Gateway',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://api.moonshot.cn/v1',
    anthropicModels: [],
    openaiModels: ['kimi-k3', 'kimi-k2.6'],
    apiKey: 'sk-registry-secret',
    tokenKey: 'ANTHROPIC_AUTH_TOKEN',
    openaiWireApi: 'chat',
    isDefaultAnthropic: false,
    isDefaultOpenai: false,
    createdAt: '2026-11-05T00:00:00.000Z',
    updatedAt: '2026-11-05T00:00:00.000Z',
    ...overrides,
  };
}

async function isolateConfigDir(t: TestContext): Promise<string> {
  const previousHome = process.env.DEVANYWHERE_HOME;
  const home = await mkdtemp(path.join(os.tmpdir(), 'dva-oc-src-cfg-'));
  process.env.DEVANYWHERE_HOME = home;
  t.after(async () => {
    if (previousHome === undefined) {
      delete process.env.DEVANYWHERE_HOME;
    } else {
      process.env.DEVANYWHERE_HOME = previousHome;
    }
    await rm(home, { recursive: true, force: true });
  });
  return home;
}

test('generates the opencode provider config with the {env:...} key reference', async (t) => {
  const home = await isolateConfigDir(t);

  const result = dvaOpenCodeSourceConfig(makeRecord());

  const configPath = path.join(home, 'opencode-sources', 'src-1.json');
  assert.equal(result?.configPath, configPath);
  assert.deepEqual(result?.env, { DVA_SRC_1_KEY: 'sk-registry-secret' });
  assert.ok(existsSync(configPath));

  const written = JSON.parse(readFileSync(configPath, 'utf8'));
  assert.deepEqual(written, {
    provider: {
      dva_src_1: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Moonshot Gateway',
        options: {
          baseURL: 'https://api.moonshot.cn/v1',
          apiKey: '{env:DVA_SRC_1_KEY}',
        },
        models: {
          'kimi-k3': { name: 'kimi-k3' },
          'kimi-k2.6': { name: 'kimi-k2.6' },
        },
      },
    },
  });
  // api_key 三不：the file carries only the env reference, never the key.
  assert.ok(!readFileSync(configPath, 'utf8').includes('sk-registry-secret'));
});

test('repeated generation with unchanged content does not rewrite the file', async (t) => {
  await isolateConfigDir(t);
  const record = makeRecord();

  dvaOpenCodeSourceConfig(record);
  const configPath = path.join(process.env.DEVANYWHERE_HOME!, 'opencode-sources', 'src-1.json');
  const firstMtime = statSync(configPath).mtimeMs;

  dvaOpenCodeSourceConfig(record);
  assert.equal(statSync(configPath).mtimeMs, firstMtime, 'unchanged body must skip the write');

  dvaOpenCodeSourceConfig(makeRecord({ openaiModels: ['kimi-k3'] }));
  assert.notEqual(
    statSync(configPath).mtimeMs,
    firstMtime,
    'changed body must be rewritten (content compare cannot rely on mtime alone)',
  );
  const rewritten = JSON.parse(readFileSync(configPath, 'utf8'));
  assert.deepEqual(Object.keys(rewritten.provider.dva_src_1.models), ['kimi-k3']);
});

test('returns null instead of throwing when the source cannot serve openai models', async (t) => {
  const home = await isolateConfigDir(t);

  assert.equal(dvaOpenCodeSourceConfig(makeRecord({ openaiBaseUrl: null })), null);
  assert.equal(dvaOpenCodeSourceConfig(makeRecord({ openaiBaseUrl: '' })), null);
  assert.equal(existsSync(path.join(home, 'opencode-sources')), false);
});

test('returns null instead of throwing when the config directory is not writable', async (t) => {
  const home = await isolateConfigDir(t);
  // Occupy the opencode-sources target path with a regular file → mkdir fails.
  await writeFile(path.join(home, 'opencode-sources'), 'not a directory');

  assert.equal(dvaOpenCodeSourceConfig(makeRecord()), null);
});
