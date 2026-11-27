import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  closeConnection,
  getConnection,
  initializeDatabase,
} from '@/modules/database/index.js';
import { runMigrations } from '@/modules/database/migrations.js';

/**
 * The provider_models shape every install before zcode support carries: the
 * CHECK enumerates exactly the four legacy providers. Rebuilding this table
 * (create → copy → rename) must preserve rows and ids while widening the
 * CHECK, so upgraded installs can persist zcode custom models.
 */
const LEGACY_PROVIDER_MODELS_TABLE_SQL = `
CREATE TABLE provider_models (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    provider TEXT NOT NULL CHECK (provider IN ('claude', 'cursor', 'codex', 'opencode')),
    model_id TEXT NOT NULL,
    model_name TEXT NOT NULL,
    sort_order INTEGER NOT NULL DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
    UNIQUE(provider, model_id)
);
`;

const PROVIDER_MODELS_COLUMNS = [
  'id',
  'provider',
  'model_id',
  'model_name',
  'sort_order',
  'created_at',
  'updated_at',
];

type ProviderModelRow = {
  id: number;
  provider: string;
  model_id: string;
  model_name: string;
  sort_order: number;
};

type TemporaryDatabase = {
  previousDatabasePath: string | undefined;
  tempDirectory: string;
};

const openTemporaryDatabase = async (tempDirectoryPrefix: string): Promise<TemporaryDatabase> => {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), tempDirectoryPrefix));
  const databasePath = path.join(tempDirectory, 'auth.db');

  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  await writeFile(databasePath, '');
  await initializeDatabase();
  return { previousDatabasePath, tempDirectory };
};

const closeTemporaryDatabase = async (database: TemporaryDatabase): Promise<void> => {
  closeConnection();
  if (database.previousDatabasePath === undefined) {
    delete process.env.DATABASE_PATH;
  } else {
    process.env.DATABASE_PATH = database.previousDatabasePath;
  }
  await rm(database.tempDirectory, { recursive: true, force: true });
};

test('rebuilding provider_models widens the provider CHECK and keeps every legacy row', async () => {
  const database = await openTemporaryDatabase('provider-models-zcode-');

  try {
    const db = getConnection();

    // Downgrade to the pre-zcode shape so runMigrations sees an upgraded
    // install: legacy CHECK in place, legacy rows present, index dropped with
    // the table.
    db.exec('DROP TABLE provider_models');
    db.exec(LEGACY_PROVIDER_MODELS_TABLE_SQL);
    db.prepare(`
      INSERT INTO provider_models (provider, model_id, model_name, sort_order)
      VALUES ('claude', 'default', 'Claude Default', 0)
    `).run();
    db.prepare(`
      INSERT INTO provider_models (provider, model_id, model_name, sort_order)
      VALUES ('codex', 'gpt-5.4', 'Codex GPT', 1)
    `).run();

    // Sanity: the legacy CHECK really is the four-value one, so the assertion
    // below proves the migration widened it rather than it never being narrow.
    assert.throws(
      () => db.prepare(`
        INSERT INTO provider_models (provider, model_id, model_name)
        VALUES ('zcode', 'glm-4.6', 'ZCode GLM')
      `).run(),
    );

    runMigrations(db);

    const columns = db.prepare('PRAGMA table_info(provider_models)').all() as Array<{ name: string }>;
    assert.deepEqual(columns.map((column) => column.name), PROVIDER_MODELS_COLUMNS);

    const tableSql = (db
      .prepare("SELECT sql FROM sqlite_master WHERE type = 'table' AND name = 'provider_models'")
      .get() as { sql: string }).sql;
    assert.match(tableSql, /'zcode'/, 'the rebuilt CHECK must enumerate zcode');

    const legacyRows = db
      .prepare('SELECT id, provider, model_id, model_name, sort_order FROM provider_models ORDER BY id')
      .all() as ProviderModelRow[];
    assert.deepEqual(legacyRows, [
      { id: 1, provider: 'claude', model_id: 'default', model_name: 'Claude Default', sort_order: 0 },
      { id: 2, provider: 'codex', model_id: 'gpt-5.4', model_name: 'Codex GPT', sort_order: 1 },
    ]);

    // A zcode custom model must now persist, continuing after the legacy ids.
    const inserted = db.prepare(`
      INSERT INTO provider_models (provider, model_id, model_name, sort_order)
      VALUES ('zcode', 'glm-4.6', 'ZCode GLM', 2)
    `).run();
    assert.equal(inserted.changes, 1);
    const zcodeRow = db
      .prepare("SELECT id, provider, model_id FROM provider_models WHERE provider = 'zcode'")
      .get() as { id: number; provider: string; model_id: string };
    assert.equal(zcodeRow.provider, 'zcode');
    assert.equal(zcodeRow.model_id, 'glm-4.6');
    assert.ok(zcodeRow.id > 2, 'autoincrement must continue after the legacy rows');

    // The provider-order index is recreated on the rebuilt table.
    const indexColumns = (db
      .prepare('PRAGMA index_info(idx_provider_models_provider_order)')
      .all() as Array<{ name: string }>)
      .map((column) => column.name);
    assert.deepEqual(indexColumns, ['provider', 'sort_order', 'id']);
  } finally {
    await closeTemporaryDatabase(database);
  }
});

test('re-running migrations on an already-widened provider_models is a no-op for its rows', async () => {
  const database = await openTemporaryDatabase('provider-models-zcode-idem-');

  try {
    const db = getConnection();
    db.prepare(`
      INSERT INTO provider_models (provider, model_id, model_name, sort_order)
      VALUES ('zcode', 'glm-4.6', 'ZCode GLM', 0)
    `).run();

    runMigrations(db);
    runMigrations(db);

    const rows = db
      .prepare('SELECT id, provider, model_id, model_name FROM provider_models')
      .all() as ProviderModelRow[];
    assert.equal(rows.length, 1);
    assert.equal(rows[0].provider, 'zcode');
  } finally {
    await closeTemporaryDatabase(database);
  }
});

test('a fresh install creates provider_models that already accepts zcode', async () => {
  const database = await openTemporaryDatabase('provider-models-zcode-fresh-');

  try {
    const db = getConnection();
    db.prepare(`
      INSERT INTO provider_models (provider, model_id, model_name)
      VALUES ('zcode', 'glm-4.6', 'ZCode GLM')
    `).run();

    const zcodeRow = db
      .prepare("SELECT provider, model_id FROM provider_models WHERE provider = 'zcode'")
      .get() as { provider: string; model_id: string };
    assert.deepEqual(zcodeRow, { provider: 'zcode', model_id: 'glm-4.6' });
  } finally {
    await closeTemporaryDatabase(database);
  }
});
