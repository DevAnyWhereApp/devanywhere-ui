import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  CLAUDE_PREDEFINED_MODELS,
  ClaudeProviderModels,
} from '@/modules/providers/list/claude/claude-models.provider.js';

// The discovery resolver reads its providers.json path from DVA_PROVIDERS_JSON; each test
// pins it to a fresh temp location and restores the original value afterwards.
const withProvidersJson = async (file: string, fn: () => Promise<void>) => {
  const original = process.env.DVA_PROVIDERS_JSON;
  process.env.DVA_PROVIDERS_JSON = file;
  try {
    await fn();
  } finally {
    if (original === undefined) {
      delete process.env.DVA_PROVIDERS_JSON;
    } else {
      process.env.DVA_PROVIDERS_JSON = original;
    }
  }
};

test('ClaudeProviderModels falls back to the predefined catalog without providers.json', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-claude-models-'));
  await withProvidersJson(path.join(dir, 'nonexistent.json'), async () => {
    const models = new ClaudeProviderModels();
    assert.equal(await models.getSupportedModels(), CLAUDE_PREDEFINED_MODELS);
    assert.deepEqual(await models.getCurrentActiveModel(), { model: CLAUDE_PREDEFINED_MODELS.DEFAULT });
  });
});

test('ClaudeProviderModels prefers the discovery triples catalog when providers.json has modelled triples', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'dva-claude-models-'));
  const file = path.join(dir, 'providers.json');
  fs.writeFileSync(file, JSON.stringify({
    triples: [
      {
        label: '我的中转',
        baseUrl: 'https://relay.example.com/v1',
        token: 'tok-secret',
        model: 'mimo-v2.5',
      },
    ],
  }), { mode: 0o600 });
  await withProvidersJson(file, async () => {
    const models = new ClaudeProviderModels();
    const def = await models.getSupportedModels();
    assert.notEqual(def, CLAUDE_PREDEFINED_MODELS);
    assert.equal(def.DEFAULT, 'mimo-v2.5');
    assert.deepEqual(def.OPTIONS.map((o) => [o.value, o.label]), [
      ['mimo-v2.5', 'mimo-v2.5 · relay.example.com'],
    ]);
    assert.deepEqual(await models.getCurrentActiveModel(), { model: 'mimo-v2.5' });
  });
});
