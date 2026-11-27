import assert from 'node:assert/strict';
import { once } from 'node:events';
import type { AddressInfo } from 'node:net';
import test from 'node:test';

import express, { type NextFunction, type Request, type Response } from 'express';

import type { ModelSourceRow } from '@/modules/database/index.js';
import type {
  DvaSourceRegistryService,
  MaskedModelSource,
  ModelSourcesStore,
} from '@/modules/dva/index.js';
import { createDvaSourceRegistryService, createModelSourcesRouter } from '@/modules/dva/index.js';
import { AppError } from '@/shared/utils.js';

// In-memory model_sources store with row semantics (snake_case rows, JSON string
// arrays), standing in for the repository; the registry service is the real Task 2
// service composed over the same rows, so DELETE-then-envForModel exercises the
// production fallback path end to end.
function createMemoryStore(): {
  store: ModelSourcesStore;
  registry: DvaSourceRegistryService;
} {
  const rows: ModelSourceRow[] = [];
  let nextId = 1;

  const store: ModelSourcesStore = {
    listModelSources: () => [...rows],
    getModelSource: (id) => rows.find((row) => row.id === id) ?? null,
    createModelSource: (input) => {
      const row: ModelSourceRow = {
        id: nextId++,
        label: input.label,
        anthropic_base_url: input.anthropicBaseUrl,
        openai_base_url: input.openaiBaseUrl,
        anthropic_models: JSON.stringify(input.anthropicModels),
        openai_models: JSON.stringify(input.openaiModels),
        api_key: input.apiKey,
        token_key: input.tokenKey ?? 'ANTHROPIC_AUTH_TOKEN',
        openai_wire_api: input.openaiWireApi ?? 'chat',
        is_default_anthropic: 0,
        is_default_openai: 0,
        created_at: '2026-11-05 00:00:00',
        updated_at: '2026-11-05 00:00:00',
      };
      rows.push(row);
      return row;
    },
    updateModelSource: (id, input) => {
      const row = rows.find((entry) => entry.id === id);
      if (!row) {
        return null;
      }
      if (input.label !== undefined) row.label = input.label;
      if (input.anthropicBaseUrl !== undefined) row.anthropic_base_url = input.anthropicBaseUrl;
      if (input.openaiBaseUrl !== undefined) row.openai_base_url = input.openaiBaseUrl;
      if (input.anthropicModels !== undefined) row.anthropic_models = JSON.stringify(input.anthropicModels);
      if (input.openaiModels !== undefined) row.openai_models = JSON.stringify(input.openaiModels);
      if (input.apiKey !== undefined) row.api_key = input.apiKey;
      if (input.tokenKey !== undefined) row.token_key = input.tokenKey;
      if (input.openaiWireApi !== undefined) row.openai_wire_api = input.openaiWireApi;
      row.updated_at = '2026-11-05 00:00:01';
      return row;
    },
    deleteModelSource: (id) => {
      const index = rows.findIndex((row) => row.id === id);
      if (index === -1) {
        return false;
      }
      rows.splice(index, 1);
      return true;
    },
    setDefaultModelSource: (id, family) => {
      const row = rows.find((entry) => entry.id === id);
      if (!row) {
        return false;
      }
      const defaultColumn = family === 'anthropic' ? 'is_default_anthropic' : 'is_default_openai';
      for (const entry of rows) {
        entry[defaultColumn] = 0;
      }
      row[defaultColumn] = 1;
      return true;
    },
  };

  const registry = createDvaSourceRegistryService({
    findSourceForModel: (family, model) => {
      const modelsColumn = family === 'anthropic' ? 'anthropic_models' : 'openai_models';
      const defaultColumn = family === 'anthropic' ? 'is_default_anthropic' : 'is_default_openai';
      return rows
        .filter((row) => (JSON.parse(row[modelsColumn]) as string[]).includes(model))
        .sort((a, b) => (b[defaultColumn] - a[defaultColumn]) || (a.id - b.id))[0] ?? null;
    },
    listModelSources: () => [...rows],
  });

  return { store, registry };
}

type ServerContext = {
  baseUrl: string;
  store: ModelSourcesStore;
  registry: DvaSourceRegistryService;
};

async function withModelSourcesServer(run: (context: ServerContext) => Promise<void>): Promise<void> {
  const { store, registry } = createMemoryStore();
  const app = express()
    .use(express.json())
    .use('/api/dva/model-sources', createModelSourcesRouter(store));
  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof AppError) {
      res.status(error.statusCode).json({
        success: false,
        error: { code: error.code, message: error.message },
      });
      return;
    }
    res.status(500).json({ success: false, error: { code: 'INTERNAL_ERROR' } });
  });
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');

  try {
    const address = server.address() as AddressInfo;
    await run({ baseUrl: `http://127.0.0.1:${address.port}`, store, registry });
  } finally {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

type ApiResult = {
  status: number;
  payload: { success: boolean; data?: unknown; error?: { code: string; message: string } };
  text: string;
};

async function api(
  baseUrl: string,
  method: string,
  path: string,
  body?: unknown,
): Promise<ApiResult> {
  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const text = await response.text();
  let payload: ApiResult['payload'] = { success: false };
  try {
    payload = JSON.parse(text) as ApiResult['payload'];
  } catch {
    // Non-JSON bodies are surfaced through `text` instead.
  }
  return { status: response.status, payload, text };
}

const VALID_CREATE = {
  label: '我的中转',
  anthropicBaseUrl: 'https://relay.example.com',
  openaiBaseUrl: null,
  anthropicModels: ['mimo-v2.5', 'MiniMax-M3'],
  openaiModels: [],
  apiKey: 'sk-live-1234',
};

function readSource(payload: ApiResult['payload']): MaskedModelSource {
  assert.equal(payload.success, true);
  return (payload.data as { source: MaskedModelSource }).source;
}

test('POST rejects a source without a label', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const { label: _label, ...withoutLabel } = VALID_CREATE;
    const result = await api(baseUrl, 'POST', '/api/dva/model-sources', withoutLabel);

    assert.equal(result.status, 400);
    assert.equal(result.payload.success, false);
    assert.equal(result.payload.error?.code, 'MODEL_SOURCE_LABEL_REQUIRED');
  });
});

test('POST rejects a source with no base URL on either family', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const result = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      anthropicBaseUrl: null,
    });

    assert.equal(result.status, 400);
    assert.equal(result.payload.error?.code, 'MODEL_SOURCE_BASE_URL_REQUIRED');
  });
});

test('POST rejects model lists that are not string arrays', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const notAnArray = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      anthropicModels: 'mimo-v2.5',
    });
    const mixedTypes = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      anthropicModels: ['mimo-v2.5', 42],
    });

    assert.equal(notAnArray.status, 400);
    assert.equal(notAnArray.payload.error?.code, 'MODEL_SOURCE_MODELS_INVALID');
    assert.equal(mixedTypes.status, 400);
    assert.equal(mixedTypes.payload.error?.code, 'MODEL_SOURCE_MODELS_INVALID');
  });
});

test('POST rejects a source without an api key', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const { apiKey: _apiKey, ...withoutApiKey } = VALID_CREATE;
    const result = await api(baseUrl, 'POST', '/api/dva/model-sources', withoutApiKey);

    assert.equal(result.status, 400);
    assert.equal(result.payload.error?.code, 'MODEL_SOURCE_API_KEY_REQUIRED');
  });
});

test('POST rejects apiKey shorter than 8 characters (mask would equal plaintext)', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    // 终审 Fix：掩码形态是 '****' + 尾 4 位，短 key 的掩码退化为可还原的
    // 全文/近全文。入口校验从源头杜绝——7 位必拒，8 位（恰好只露尾 4）放行。
    const seven = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      apiKey: 'sk-1234',
    });
    assert.equal(seven.status, 400);
    assert.equal(seven.payload.success, false);
    assert.equal(seven.payload.error?.code, 'MODEL_SOURCE_API_KEY_TOO_SHORT');

    // 空白 trim 后过短的同样拒绝（readRequiredString 先 trim，再走长度校验）。
    const padded = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      apiKey: '  abc  ',
    });
    assert.equal(padded.status, 400);
    assert.equal(padded.payload.error?.code, 'MODEL_SOURCE_API_KEY_TOO_SHORT');

    // 恰好 8 位：掩码 '****1234' 仍隐藏前 4 位，放行。
    const eight = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      apiKey: 'sk-12345',
    });
    assert.equal(eight.status, 201);
    assert.equal(readSource(eight.payload).apiKeyMasked, '****2345');

    // 被拒的短 key 没有落库。
    const list = await api(baseUrl, 'GET', '/api/dva/model-sources');
    const { sources } = list.payload.data as { sources: MaskedModelSource[] };
    assert.equal(sources.length, 1);
  });
});

test('PATCH rejects rotating to a short apiKey; omitting apiKey still works', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      apiKey: 'sk-old-5678',
    })).payload);

    const short = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      apiKey: 'tiny',
    });
    assert.equal(short.status, 400);
    assert.equal(short.payload.error?.code, 'MODEL_SOURCE_API_KEY_TOO_SHORT');

    // 短 key 被拒后原 key 未动。
    const stillOld = await api(baseUrl, 'GET', '/api/dva/model-sources');
    assert.deepEqual(
      (stillOld.payload.data as { sources: MaskedModelSource[] }).sources.map((s) => s.apiKeyMasked),
      ['****5678'],
    );

    const renamed = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      label: '不改 key',
    });
    assert.equal(renamed.status, 200);
    assert.equal(readSource(renamed.payload).apiKeyMasked, '****5678');
  });
});

test('POST defaults openaiWireApi to chat and accepts the responses wire API', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const omitted = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE)).payload);
    assert.equal(omitted.openaiWireApi, 'chat');

    const responses = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      label: 'MiniMax',
      anthropicBaseUrl: null,
      openaiBaseUrl: 'https://api.minimax.cn/v1',
      openaiModels: ['MiniMax-M3.1-Flash'],
      openaiWireApi: 'responses',
    });
    assert.equal(responses.status, 201);
    assert.equal(readSource(responses.payload).openaiWireApi, 'responses');

    // PATCH flips the wire API in place and omits keep the stored value.
    const flipped = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${omitted.id}`, {
      openaiWireApi: 'responses',
    });
    assert.equal(readSource(flipped.payload).openaiWireApi, 'responses');
    const relabeled = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${omitted.id}`, {
      label: '只改名字',
    });
    assert.equal(readSource(relabeled.payload).openaiWireApi, 'responses');
  });
});

test('openaiWireApi accepts only chat or responses', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const invalidCreate = await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      openaiWireApi: 'graphql',
    });
    assert.equal(invalidCreate.status, 400);
    assert.equal(invalidCreate.payload.error?.code, 'MODEL_SOURCE_WIRE_API_INVALID');

    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE)).payload);
    const invalidPatch = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      openaiWireApi: 'completions',
    });
    assert.equal(invalidPatch.status, 400);
    assert.equal(invalidPatch.payload.error?.code, 'MODEL_SOURCE_WIRE_API_INVALID');

    const nonString = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      openaiWireApi: 42,
    });
    assert.equal(nonString.status, 400);
    assert.equal(nonString.payload.error?.code, 'MODEL_SOURCE_WIRE_API_INVALID');
  });
});

test('POST creates a source and returns it masked, never the plaintext key', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const result = await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE);

    assert.equal(result.status, 201);
    const source = readSource(result.payload);
    assert.equal(source.label, '我的中转');
    assert.equal(source.anthropicBaseUrl, 'https://relay.example.com');
    assert.deepEqual(source.anthropicModels, ['mimo-v2.5', 'MiniMax-M3']);
    assert.equal(source.apiKeyMasked, '****1234');
    assert.ok(!('apiKey' in source));
    assert.ok(!result.text.includes('sk-live-1234'));
  });
});

test('GET lists sources masked without exposing any plaintext key', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE);
    await api(baseUrl, 'POST', '/api/dva/model-sources', {
      label: '第二来源',
      anthropicBaseUrl: null,
      openaiBaseUrl: 'https://relay.example.com/v1',
      anthropicModels: [],
      openaiModels: ['kimi-k3'],
      apiKey: 'sk-other-9876',
    });

    const result = await api(baseUrl, 'GET', '/api/dva/model-sources');

    assert.equal(result.status, 200);
    assert.equal(result.payload.success, true);
    const { sources } = result.payload.data as { sources: MaskedModelSource[] };
    assert.equal(sources.length, 2);
    assert.deepEqual(
      sources.map((source) => source.apiKeyMasked),
      ['****1234', '****9876'],
    );
    for (const source of sources) {
      assert.ok(!('apiKey' in source));
    }
    // Review Focus #2: the raw response body must not contain either plaintext key.
    assert.ok(!result.text.includes('sk-live-1234'));
    assert.ok(!result.text.includes('sk-other-9876'));
  });
});

test('PATCH without apiKey keeps the stored key, PATCH with apiKey rotates it', async () => {
  await withModelSourcesServer(async ({ baseUrl, registry }) => {
    const created = readSource(
      (await api(baseUrl, 'POST', '/api/dva/model-sources', {
        ...VALID_CREATE,
        apiKey: 'sk-old-5678',
      })).payload,
    );

    const renamed = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      label: '改名后的中转',
    });
    assert.equal(renamed.status, 200);
    const renamedSource = readSource(renamed.payload);
    assert.equal(renamedSource.label, '改名后的中转');
    assert.equal(renamedSource.apiKeyMasked, '****5678');
    assert.deepEqual(registry.envForModel('anthropic', 'mimo-v2.5'), {
      ANTHROPIC_BASE_URL: 'https://relay.example.com',
      ANTHROPIC_AUTH_TOKEN: 'sk-old-5678',
    });

    const rotated = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      apiKey: 'sk-new-9999',
    });
    assert.equal(rotated.status, 200);
    assert.equal(readSource(rotated.payload).apiKeyMasked, '****9999');
    assert.deepEqual(registry.envForModel('anthropic', 'mimo-v2.5'), {
      ANTHROPIC_BASE_URL: 'https://relay.example.com',
      ANTHROPIC_AUTH_TOKEN: 'sk-new-9999',
    });
  });
});

test('PATCH rejects a non-numeric id and reports an unknown id as 404', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const badId = await api(baseUrl, 'PATCH', '/api/dva/model-sources/abc', { label: 'x' });
    const missing = await api(baseUrl, 'PATCH', '/api/dva/model-sources/424242', { label: 'x' });

    assert.equal(badId.status, 400);
    assert.equal(badId.payload.error?.code, 'INVALID_MODEL_SOURCE_ID');
    assert.equal(missing.status, 404);
    assert.equal(missing.payload.error?.code, 'MODEL_SOURCE_NOT_FOUND');
  });
});

test('PATCH rejects clearing the last remaining base URL instead of hitting the CHECK constraint', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    // This source carries only the anthropic endpoint; clearing it must be a
    // controlled 400, not a raw SQLite CHECK failure surfacing as a 500.
    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      openaiBaseUrl: null,
    })).payload);

    const cleared = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      anthropicBaseUrl: null,
    });
    assert.equal(cleared.status, 400);
    assert.equal(cleared.payload.error?.code, 'MODEL_SOURCE_BASE_URL_REQUIRED');

    // An empty string normalizes to null and is rejected the same way.
    const emptied = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      anthropicBaseUrl: '',
    });
    assert.equal(emptied.status, 400);
    assert.equal(emptied.payload.error?.code, 'MODEL_SOURCE_BASE_URL_REQUIRED');
  });
});

test('PATCH keeps the source when the merged state retains at least one base URL', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', {
      ...VALID_CREATE,
      openaiBaseUrl: 'https://relay.example.com/v1',
      openaiModels: ['kimi-k3'],
    })).payload);

    // Clearing one of two endpoints is fine: the merged state still has one.
    const clearedOne = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      anthropicBaseUrl: null,
    });
    assert.equal(clearedOne.status, 200);
    const clearedSource = readSource(clearedOne.payload);
    assert.equal(clearedSource.anthropicBaseUrl, null);
    assert.equal(clearedSource.openaiBaseUrl, 'https://relay.example.com/v1');

    // A patch that does not touch the URLs at all must not trip the check either.
    const renamed = await api(baseUrl, 'PATCH', `/api/dva/model-sources/${created.id}`, {
      label: '只改名字',
    });
    assert.equal(renamed.status, 200);
    assert.equal(readSource(renamed.payload).label, '只改名字');
  });
});

test('POST /:id/default switches the same-family default exclusively', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const first = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE)).payload);
    const second = readSource(
      (await api(baseUrl, 'POST', '/api/dva/model-sources', {
        label: '第二中转',
        anthropicBaseUrl: 'https://relay-two.example.com',
        openaiBaseUrl: 'https://relay-two.example.com/v1',
        anthropicModels: ['m-a'],
        openaiModels: ['o-a'],
        apiKey: 'sk-two-2222',
      })).payload,
    );

    const result = await api(baseUrl, 'POST', `/api/dva/model-sources/${second.id}/default`, {
      family: 'anthropic',
    });
    assert.equal(result.status, 200);
    const defaulted = readSource(result.payload);
    assert.equal(defaulted.isDefaultAnthropic, true);
    // The openai default is a separate family flag and stays untouched.
    assert.equal(defaulted.isDefaultOpenai, false);

    const list = (await api(baseUrl, 'GET', '/api/dva/model-sources')).payload;
    const { sources } = list.data as { sources: MaskedModelSource[] };
    const byId = new Map(sources.map((source) => [source.id, source]));
    assert.equal(byId.get(first.id)?.isDefaultAnthropic, false);
    assert.equal(byId.get(second.id)?.isDefaultAnthropic, true);
  });
});

test('POST /:id/default validates family and id', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE)).payload);

    const badFamily = await api(baseUrl, 'POST', `/api/dva/model-sources/${created.id}/default`, {
      family: 'gemini',
    });
    const missingFamily = await api(baseUrl, 'POST', `/api/dva/model-sources/${created.id}/default`, {});
    const unknownId = await api(baseUrl, 'POST', '/api/dva/model-sources/424242/default', {
      family: 'anthropic',
    });

    assert.equal(badFamily.status, 400);
    assert.equal(badFamily.payload.error?.code, 'INVALID_MODEL_SOURCE_FAMILY');
    assert.equal(missingFamily.status, 400);
    assert.equal(missingFamily.payload.error?.code, 'MODEL_SOURCE_FAMILY_REQUIRED');
    assert.equal(unknownId.status, 404);
    assert.equal(unknownId.payload.error?.code, 'MODEL_SOURCE_NOT_FOUND');
  });
});

test('DELETE removes the source and envForModel falls back to {} for its models', async () => {
  await withModelSourcesServer(async ({ baseUrl, registry }) => {
    const created = readSource((await api(baseUrl, 'POST', '/api/dva/model-sources', VALID_CREATE)).payload);

    // The source resolves before removal…
    assert.deepEqual(registry.envForModel('anthropic', 'mimo-v2.5'), {
      ANTHROPIC_BASE_URL: 'https://relay.example.com',
      ANTHROPIC_AUTH_TOKEN: 'sk-live-1234',
    });

    const result = await api(baseUrl, 'DELETE', `/api/dva/model-sources/${created.id}`);
    assert.equal(result.status, 200);
    assert.equal(result.payload.success, true);

    // Review Focus #1 (service half): with the registry row gone, the same model
    // resolves to nothing instead of a dangling source env.
    assert.deepEqual(registry.envForModel('anthropic', 'mimo-v2.5'), {});

    const missing = await api(baseUrl, 'DELETE', `/api/dva/model-sources/${created.id}`);
    assert.equal(missing.status, 404);
    assert.equal(missing.payload.error?.code, 'MODEL_SOURCE_NOT_FOUND');
  });
});

test('DELETE rejects a non-numeric id', async () => {
  await withModelSourcesServer(async ({ baseUrl }) => {
    const result = await api(baseUrl, 'DELETE', '/api/dva/model-sources/abc');

    assert.equal(result.status, 400);
    assert.equal(result.payload.error?.code, 'INVALID_MODEL_SOURCE_ID');
  });
});
