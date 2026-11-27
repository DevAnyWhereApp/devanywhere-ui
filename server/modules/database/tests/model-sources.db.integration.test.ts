import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  closeConnection,
  getConnection,
  initializeDatabase,
  modelSourcesDb,
} from '@/modules/database/index.js';

test('model sources repository stores base-url/api-key rows and resolves model lookups', async () => {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'model-sources-db-'));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await writeFile(databasePath, '');
  await initializeDatabase();

  try {
    const columns = getConnection().prepare('PRAGMA table_info(model_sources)').all() as Array<{
      name: string;
    }>;
    assert.deepEqual(columns.map((column) => column.name), [
      'id',
      'label',
      'anthropic_base_url',
      'openai_base_url',
      'anthropic_models',
      'openai_models',
      'api_key',
      'token_key',
      'openai_wire_api',
      'is_default_anthropic',
      'is_default_openai',
      'created_at',
      'updated_at',
    ]);
    assert.deepEqual(modelSourcesDb.listModelSources(), []);

    const source = modelSourcesDb.createModelSource({
      label: 'Moonshot Gateway',
      anthropicBaseUrl: null,
      openaiBaseUrl: 'https://api.moonshot.cn/v1',
      anthropicModels: ['kimi-k3'],
      openaiModels: ['kimi-k3'],
      apiKey: 'sk-test-1',
    });
    assert.equal(source.id, 1);
    assert.equal(source.label, 'Moonshot Gateway');
    assert.equal(source.api_key, 'sk-test-1');
    // token_key falls back to the env var the shim injects by default.
    assert.equal(source.token_key, 'ANTHROPIC_AUTH_TOKEN');
    // wire_api falls back to 'chat' (the pre-codex-0.166 behavior) when omitted.
    assert.equal(source.openai_wire_api, 'chat');
    assert.equal(source.is_default_anthropic, 0);
    assert.equal(source.is_default_openai, 0);

    const responses = modelSourcesDb.createModelSource({
      label: 'MiniMax Responses',
      anthropicBaseUrl: null,
      openaiBaseUrl: 'https://api.minimax.cn/v1',
      anthropicModels: [],
      openaiModels: ['MiniMax-M3.1-Flash'],
      apiKey: 'sk-test-responses',
      openaiWireApi: 'responses',
    });
    assert.equal(responses.openai_wire_api, 'responses');

    const readBack = modelSourcesDb.getModelSource(source.id);
    assert.equal(readBack?.label, 'Moonshot Gateway');
    // *_models arrive as serialized JSON arrays; (de)serialization belongs here.
    assert.deepEqual(JSON.parse(readBack?.anthropic_models ?? '[]'), ['kimi-k3']);

    const second = modelSourcesDb.createModelSource({
      label: 'Other Gateway',
      anthropicBaseUrl: 'https://other.example.com',
      openaiBaseUrl: null,
      anthropicModels: ['claude-sonnet'],
      openaiModels: [],
      apiKey: 'sk-test-2',
      tokenKey: 'OPENAI_API_KEY',
    });
    assert.equal(second.token_key, 'OPENAI_API_KEY');

    assert.equal(modelSourcesDb.setDefaultModelSource(source.id, 'openai'), true);
    assert.equal(modelSourcesDb.getModelSource(source.id)?.is_default_openai, 1);
    // Setting a default in the other family does not disturb the first family.
    assert.equal(modelSourcesDb.setDefaultModelSource(second.id, 'anthropic'), true);
    assert.equal(modelSourcesDb.getModelSource(source.id)?.is_default_anthropic, 0);
    assert.equal(modelSourcesDb.getModelSource(second.id)?.is_default_anthropic, 1);

    // Same-family defaults are mutually exclusive: a second default clears the first.
    const third = modelSourcesDb.createModelSource({
      label: 'Third Gateway',
      anthropicBaseUrl: 'https://third.example.com',
      openaiBaseUrl: null,
      anthropicModels: [],
      openaiModels: [],
      apiKey: 'sk-test-3',
    });
    assert.equal(modelSourcesDb.setDefaultModelSource(third.id, 'anthropic'), true);
    assert.equal(modelSourcesDb.getModelSource(second.id)?.is_default_anthropic, 0);
    assert.equal(modelSourcesDb.getModelSource(third.id)?.is_default_anthropic, 1);

    const openaiHit = modelSourcesDb.findSourceForModel('openai', 'kimi-k3');
    assert.equal(openaiHit?.id, source.id);
    // The same model name in the anthropic list of another row must not match.
    assert.equal(modelSourcesDb.findSourceForModel('openai', 'claude-sonnet'), null);
    assert.equal(modelSourcesDb.findSourceForModel('openai', 'never-listed'), null);
    const anthropicHit = modelSourcesDb.findSourceForModel('anthropic', 'kimi-k3');
    assert.equal(anthropicHit?.id, source.id);

    // Omitted apiKey preserves the stored value; provided fields update in place.
    const updated = modelSourcesDb.updateModelSource(source.id, { label: 'Moonshot GW' });
    assert.equal(updated?.label, 'Moonshot GW');
    assert.equal(updated?.api_key, 'sk-test-1');
    assert.equal(modelSourcesDb.getModelSource(source.id)?.api_key, 'sk-test-1');
    const rekeyed = modelSourcesDb.updateModelSource(source.id, { apiKey: 'sk-rotated' });
    assert.equal(rekeyed?.api_key, 'sk-rotated');

    // wire_api PATCH flips in place; an update that omits it keeps the stored value.
    assert.equal(
      modelSourcesDb.updateModelSource(source.id, { openaiWireApi: 'responses' })?.openai_wire_api,
      'responses',
      'PATCH flips wire_api in place',
    );
    assert.equal(
      modelSourcesDb.updateModelSource(source.id, { label: 'Moonshot GW' })?.openai_wire_api,
      'responses',
      'an update that omits wire_api keeps the stored value',
    );

    assert.equal(modelSourcesDb.deleteModelSource(third.id), true);
    assert.equal(modelSourcesDb.deleteModelSource(third.id), false);
    assert.equal(modelSourcesDb.getModelSource(third.id), null);
    assert.equal(modelSourcesDb.listModelSources().length, 3);
  } finally {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
});

test('model sources CHECK constraint rejects rows without a single base url', async () => {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'model-sources-check-'));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await writeFile(databasePath, '');
  await initializeDatabase();

  try {
    assert.throws(
      () =>
        modelSourcesDb.createModelSource({
          label: 'Nowhere',
          anthropicBaseUrl: null,
          openaiBaseUrl: null,
          anthropicModels: [],
          openaiModels: [],
          apiKey: 'sk-test',
        }),
      /CHECK constraint failed/,
    );
  } finally {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
});

// The exact shape model_sources had before the openai_wire_api migration: an
// install that registered sources while wire_api was still hard-pinned.
const LEGACY_MODEL_SOURCES_TABLE_SCHEMA_SQL = `
CREATE TABLE IF NOT EXISTS model_sources (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    anthropic_base_url TEXT,
    openai_base_url TEXT,
    anthropic_models TEXT NOT NULL DEFAULT '[]',
    openai_models TEXT NOT NULL DEFAULT '[]',
    api_key TEXT NOT NULL,
    token_key TEXT NOT NULL DEFAULT 'ANTHROPIC_AUTH_TOKEN',
    is_default_anthropic INTEGER NOT NULL DEFAULT 0,
    is_default_openai INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    CHECK (anthropic_base_url IS NOT NULL OR openai_base_url IS NOT NULL)
);
`;

test('migrations add openai_wire_api (default chat) to an upgraded model_sources table', async () => {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'model-sources-wire-api-'));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await writeFile(databasePath, '');

  // Build the pre-migration world exactly like an upgraded install: the legacy
  // model_sources table (old shape, one real row) exists before the app's
  // initializeDatabase runs; CREATE TABLE IF NOT EXISTS leaves it untouched and
  // runMigrations repairs the shape.
  const db = getConnection();
  db.exec(LEGACY_MODEL_SOURCES_TABLE_SCHEMA_SQL);
  db.prepare(`
    INSERT INTO model_sources (label, openai_base_url, anthropic_models, openai_models, api_key)
    VALUES ('Legacy MiniMax', 'https://api.minimax.cn/v1', '[]', '["MiniMax-M3.1-Flash"]', 'sk-legacy')
  `).run();

  await initializeDatabase();

  try {
    const wireApiColumn = (db.prepare('PRAGMA table_info(model_sources)').all() as Array<{
      name: string;
      type: string;
      dflt_value: string | null;
      notnull: number;
    }>).find((column) => column.name === 'openai_wire_api');
    assert.ok(wireApiColumn, 'openai_wire_api column added');
    assert.equal(wireApiColumn.type, 'TEXT');
    assert.equal(wireApiColumn.notnull, 1);
    assert.equal(wireApiColumn.dflt_value, "'chat'");

    // The pre-existing row keeps working and reads back the safe default.
    const legacyRow = modelSourcesDb.findSourceForModel('openai', 'MiniMax-M3.1-Flash');
    assert.equal(legacyRow?.openai_wire_api, 'chat');

    // New writes can select the Responses wire API.
    modelSourcesDb.updateModelSource(legacyRow?.id ?? 0, { openaiWireApi: 'responses' });
    assert.equal(
      modelSourcesDb.findSourceForModel('openai', 'MiniMax-M3.1-Flash')?.openai_wire_api,
      'responses',
    );
  } finally {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
