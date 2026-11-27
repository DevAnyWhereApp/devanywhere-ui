import { getConnection } from '@/modules/database/connection.js';
import type { ModelSourceWireApi } from '@/shared/types.js';

export type ModelSourceFamily = 'anthropic' | 'openai';

/**
 * One row of the `model_sources` table, exactly as stored.
 *
 * `anthropic_models` and `openai_models` are serialized JSON string arrays;
 * serializing and interpreting them is this repository's job, so consumers
 * never see a half-parsed shape. `openai_wire_api` is read back verbatim —
 * normalizing legacy/garbage values to `'chat'` is the service's job.
 */
export type ModelSourceRow = {
  id: number;
  label: string;
  anthropic_base_url: string | null;
  openai_base_url: string | null;
  anthropic_models: string;
  openai_models: string;
  api_key: string;
  token_key: string;
  openai_wire_api: string;
  is_default_anthropic: 0 | 1;
  is_default_openai: 0 | 1;
  created_at: string;
  updated_at: string;
};

/** Fields accepted by `createModelSource`; at least one base URL must be non-null (enforced by the table CHECK). */
export type ModelSourceInsert = {
  label: string;
  anthropicBaseUrl: string | null;
  openaiBaseUrl: string | null;
  anthropicModels: string[];
  openaiModels: string[];
  apiKey: string;
  /** Defaults to `'ANTHROPIC_AUTH_TOKEN'` (the env var the shim injects) when omitted. */
  tokenKey?: string;
  /** Defaults to the column default `'chat'` when omitted. */
  openaiWireApi?: ModelSourceWireApi;
};

/** Partial update; a field left `undefined` keeps its stored value, including `apiKey`. */
export type ModelSourceUpdate = {
  label?: string;
  anthropicBaseUrl?: string | null;
  openaiBaseUrl?: string | null;
  anthropicModels?: string[];
  openaiModels?: string[];
  apiKey?: string;
  tokenKey?: string;
  openaiWireApi?: ModelSourceWireApi;
};

const MODEL_SOURCE_COLUMNS = `
  id, label, anthropic_base_url, openai_base_url,
  anthropic_models, openai_models, api_key, token_key, openai_wire_api,
  is_default_anthropic, is_default_openai, created_at, updated_at
`;

const readModelSourceRow = (id: number): ModelSourceRow | null => {
  const row = getConnection().prepare(`
    SELECT ${MODEL_SOURCE_COLUMNS}
    FROM model_sources
    WHERE id = ?
  `).get(id) as ModelSourceRow | undefined;

  return row ?? null;
};

/**
 * Model-source persistence API consumed by the dva module's model-sources
 * service (arriving in Task 2).
 *
 * Pure data layer: secrets are stored and returned verbatim — masking is the
 * service's responsibility — and the only validity rule enforced here is the
 * table's CHECK that a source carries at least one base URL.
 */
export const modelSourcesDb = {
  listModelSources(): ModelSourceRow[] {
    return getConnection().prepare(`
      SELECT ${MODEL_SOURCE_COLUMNS}
      FROM model_sources
      ORDER BY id ASC
    `).all() as ModelSourceRow[];
  },

  getModelSource(id: number): ModelSourceRow | null {
    return readModelSourceRow(id);
  },

  createModelSource(input: ModelSourceInsert): ModelSourceRow {
    const db = getConnection();
    const columns = [
      'label',
      'anthropic_base_url',
      'openai_base_url',
      'anthropic_models',
      'openai_models',
      'api_key',
    ];
    const values: unknown[] = [
      input.label,
      input.anthropicBaseUrl,
      input.openaiBaseUrl,
      JSON.stringify(input.anthropicModels),
      JSON.stringify(input.openaiModels),
      input.apiKey,
    ];
    if (input.tokenKey !== undefined) {
      columns.push('token_key');
      values.push(input.tokenKey);
    }
    if (input.openaiWireApi !== undefined) {
      columns.push('openai_wire_api');
      values.push(input.openaiWireApi);
    }

    const result = db.prepare(`
      INSERT INTO model_sources (${columns.join(', ')})
      VALUES (${columns.map(() => '?').join(', ')})
    `).run(...values);

    const row = readModelSourceRow(Number(result.lastInsertRowid));
    if (!row) {
      throw new Error('Created model source could not be read back.');
    }

    return row;
  },

  updateModelSource(id: number, input: ModelSourceUpdate): ModelSourceRow | null {
    const db = getConnection();
    if (!readModelSourceRow(id)) {
      return null;
    }

    const fields: string[] = [];
    const values: unknown[] = [];
    if (input.label !== undefined) {
      fields.push('label = ?');
      values.push(input.label);
    }
    if (input.anthropicBaseUrl !== undefined) {
      fields.push('anthropic_base_url = ?');
      values.push(input.anthropicBaseUrl);
    }
    if (input.openaiBaseUrl !== undefined) {
      fields.push('openai_base_url = ?');
      values.push(input.openaiBaseUrl);
    }
    if (input.anthropicModels !== undefined) {
      fields.push('anthropic_models = ?');
      values.push(JSON.stringify(input.anthropicModels));
    }
    if (input.openaiModels !== undefined) {
      fields.push('openai_models = ?');
      values.push(JSON.stringify(input.openaiModels));
    }
    if (input.apiKey !== undefined) {
      fields.push('api_key = ?');
      values.push(input.apiKey);
    }
    if (input.tokenKey !== undefined) {
      fields.push('token_key = ?');
      values.push(input.tokenKey);
    }
    if (input.openaiWireApi !== undefined) {
      fields.push('openai_wire_api = ?');
      values.push(input.openaiWireApi);
    }

    if (fields.length > 0) {
      db.prepare(`
        UPDATE model_sources
        SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP
        WHERE id = ?
      `).run(...values, id);
    }

    return readModelSourceRow(id);
  },

  deleteModelSource(id: number): boolean {
    const result = getConnection().prepare(`
      DELETE FROM model_sources
      WHERE id = ?
    `).run(id);

    return result.changes > 0;
  },

  setDefaultModelSource(id: number, family: ModelSourceFamily): boolean {
    const db = getConnection();
    if (!readModelSourceRow(id)) {
      return false;
    }

    const defaultColumn = family === 'anthropic' ? 'is_default_anthropic' : 'is_default_openai';
    const assignDefault = db.transaction(() => {
      // Same-family defaults are mutually exclusive: clear every sibling first.
      db.prepare(`
        UPDATE model_sources
        SET ${defaultColumn} = 0
      `).run();
      db.prepare(`
        UPDATE model_sources
        SET ${defaultColumn} = 1
        WHERE id = ?
      `).run(id);
    });
    assignDefault();

    return true;
  },

  findSourceForModel(
    family: ModelSourceFamily,
    model: string,
  ): ModelSourceRow | null {
    const modelsColumn = family === 'anthropic' ? 'anthropic_models' : 'openai_models';
    const defaultColumn = family === 'anthropic' ? 'is_default_anthropic' : 'is_default_openai';

    const row = getConnection().prepare(`
      SELECT ${MODEL_SOURCE_COLUMNS}
      FROM model_sources
      WHERE EXISTS (
        SELECT 1
        FROM json_each(model_sources.${modelsColumn})
        WHERE json_each.value = ?
      )
      ORDER BY ${defaultColumn} DESC, id ASC
      LIMIT 1
    `).get(model) as ModelSourceRow | undefined;

    return row ?? null;
  },
};
