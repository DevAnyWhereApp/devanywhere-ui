// model-sources.routes.ts — dva 模型来源登记 REST 面（/api/dva/model-sources）。
// 纪律（api_key 三不）：REST 永不回读明文——所有响应只出 MaskedModelSource
// （'****' + 尾 4 位）；apiKey 不进日志、不进错误消息。路由只做解析/校验/
// 调用/应答：CRUD 持久化在 Task 1 仓储，删除回落语义由 Task 2 登记服务在
// 同一库上自然生效（行没了 → findSourceForModel 未命中 → envForModel {}）。
import express, { type Request, type Response } from 'express';

import type { ModelSourceFamily, ModelSourceRow } from '@/modules/database/index.js';
import { modelSourcesDb } from '@/modules/database/index.js';
import type { ModelSourceRecord, ModelSourceWireApi } from '@/shared/types.js';
import { AppError, asyncHandler, createApiSuccessResponse } from '@/shared/utils.js';

/**
 * REST 出口形状：登记行的 camelCase 视图，apiKey 以掩码形态出现
 * （'****' + 尾 4 位）。apiKey 明文永不出此边界——响应体、日志、错误消息
 * 三处皆无（Task 2 服务文件头注记的"REST 掩码是 Task 3 的职责"即本文件）。
 */
export type MaskedModelSource = Omit<ModelSourceRecord, 'apiKey'> & { apiKeyMasked: string };

/** 路由依赖的仓储面；生产缺省 modelSourcesDb，测试注入内存桩。 */
export type ModelSourcesStore = Pick<
  typeof modelSourcesDb,
  | 'listModelSources'
  | 'getModelSource'
  | 'createModelSource'
  | 'updateModelSource'
  | 'deleteModelSource'
  | 'setDefaultModelSource'
>;

const maskApiKey = (apiKey: string): string => `****${apiKey.slice(-4)}`;

/**
 * apiKey 入口校验：掩码形态是 '****' + 尾 4 位，短 key 会让掩码退化为
 * 可还原的全文/近全文（终审 Fix：短 key 掩码泄露）。POST/PATCH 出现 apiKey
 * 时 trim 后长度必须 ≥ 8——恰好 8 位时掩码仍隐藏前 4 位；更短则 400 且不落库。
 */
function readApiKey(body: Record<string, unknown>): string {
  const apiKey = readRequiredString(body, 'apiKey', 'MODEL_SOURCE_API_KEY_REQUIRED');
  if (apiKey.length < 8) {
    throw new AppError('apiKey must be at least 8 characters.', {
      code: 'MODEL_SOURCE_API_KEY_TOO_SHORT',
      statusCode: 400,
    });
  }
  return apiKey;
}

function parseModels(serialized: string): string[] {
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((model): model is string => typeof model === 'string');
  } catch {
    return [];
  }
}

/**
 * row（snake_case、JSON string 数组）→ MaskedModelSource。
 * 与 Task 2 服务内 toRecord 分属两层：那是登记解析的内部视图（含明文、
 * 服务端内部流动），这是 REST 出口视图（掩码后离进程）；两侧各自有测试钉住，
 * 不共享映射以避免明文形状被误扩散到 REST 层。
 */
function toMaskedSource(row: ModelSourceRow): MaskedModelSource {
  return {
    id: row.id,
    label: row.label,
    anthropicBaseUrl: row.anthropic_base_url,
    openaiBaseUrl: row.openai_base_url,
    anthropicModels: parseModels(row.anthropic_models),
    openaiModels: parseModels(row.openai_models),
    apiKeyMasked: maskApiKey(row.api_key),
    tokenKey: row.token_key,
    // 与 model-sources.service.ts 的 toRecord 同一收敛规则：union 外的残留值回 'chat'。
    openaiWireApi: row.openai_wire_api === 'responses' ? 'responses' : 'chat',
    isDefaultAnthropic: row.is_default_anthropic === 1,
    isDefaultOpenai: row.is_default_openai === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function readRequestBody(payload: unknown): Record<string, unknown> {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new AppError('Request body must be an object.', {
      code: 'INVALID_REQUEST_BODY',
      statusCode: 400,
    });
  }
  return payload as Record<string, unknown>;
}

function readRequiredString(
  body: Record<string, unknown>,
  field: string,
  code: string,
): string {
  const value = body[field];
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(`${field} is required.`, {
      code,
      statusCode: 400,
    });
  }
  return value.trim();
}

/** 端点：string 归一化 trim、空串归 null；null 透传；其余类型 400。 */
function readOptionalUrl(body: Record<string, unknown>, field: string): string | null {
  const value = body[field];
  if (value === undefined || value === null) {
    return null;
  }
  if (typeof value !== 'string') {
    throw new AppError(`${field} must be a string or null.`, {
      code: 'MODEL_SOURCE_URL_INVALID',
      statusCode: 400,
    });
  }
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

/** 模型清单：缺省 []；出现则必须是字符串数组（非数组/混型一律 400）。 */
function readModels(body: Record<string, unknown>, field: string): string[] {
  const value = body[field];
  if (value === undefined) {
    return [];
  }
  if (!Array.isArray(value) || value.some((entry) => typeof entry !== 'string')) {
    throw new AppError(`${field} must be an array of strings.`, {
      code: 'MODEL_SOURCE_MODELS_INVALID',
      statusCode: 400,
    });
  }
  return value;
}

function readTokenKey(body: Record<string, unknown>): string | undefined {
  const value = body.tokenKey;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError('tokenKey must be a non-empty string.', {
      code: 'MODEL_SOURCE_TOKEN_KEY_INVALID',
      statusCode: 400,
    });
  }
  return value.trim();
}

/**
 * openai_wire_api 入口校验：合法值只有 'chat' | 'responses'，缺省（undefined）
 * 落库为列默认 'chat'。codex 0.166.0 在 config 加载时直接拒绝 'chat'——responses
 * 是 MiniMax 等 Responses-only relay 的必需值，所以两种都必须可登记。
 */
function readWireApi(body: Record<string, unknown>): ModelSourceWireApi | undefined {
  const value = body.openaiWireApi;
  if (value === undefined || value === null) {
    return undefined;
  }
  if (value !== 'chat' && value !== 'responses') {
    throw new AppError('openaiWireApi must be "chat" or "responses".', {
      code: 'MODEL_SOURCE_WIRE_API_INVALID',
      statusCode: 400,
    });
  }
  return value;
}

function parseCreatePayload(payload: unknown) {
  const body = readRequestBody(payload);
  const label = readRequiredString(body, 'label', 'MODEL_SOURCE_LABEL_REQUIRED');
  const anthropicBaseUrl = readOptionalUrl(body, 'anthropicBaseUrl');
  const openaiBaseUrl = readOptionalUrl(body, 'openaiBaseUrl');
  if (!anthropicBaseUrl && !openaiBaseUrl) {
    throw new AppError('At least one base URL (anthropicBaseUrl or openaiBaseUrl) is required.', {
      code: 'MODEL_SOURCE_BASE_URL_REQUIRED',
      statusCode: 400,
    });
  }

  return {
    label,
    anthropicBaseUrl,
    openaiBaseUrl,
    anthropicModels: readModels(body, 'anthropicModels'),
    openaiModels: readModels(body, 'openaiModels'),
    apiKey: readApiKey(body),
    tokenKey: readTokenKey(body),
    openaiWireApi: readWireApi(body),
  };
}

/** PATCH 只收集出现的字段；apiKey 缺省即缺省——仓储层 undefined = 保留原值。 */
function parsePatchPayload(payload: unknown) {
  const body = readRequestBody(payload);
  const patch: {
    label?: string;
    anthropicBaseUrl?: string | null;
    openaiBaseUrl?: string | null;
    anthropicModels?: string[];
    openaiModels?: string[];
    apiKey?: string;
    tokenKey?: string;
    openaiWireApi?: ModelSourceWireApi;
  } = {};

  if (body.label !== undefined) {
    patch.label = readRequiredString(body, 'label', 'MODEL_SOURCE_LABEL_REQUIRED');
  }
  if (body.anthropicBaseUrl !== undefined) {
    patch.anthropicBaseUrl = readOptionalUrl(body, 'anthropicBaseUrl');
  }
  if (body.openaiBaseUrl !== undefined) {
    patch.openaiBaseUrl = readOptionalUrl(body, 'openaiBaseUrl');
  }
  if (body.anthropicModels !== undefined) {
    patch.anthropicModels = readModels(body, 'anthropicModels');
  }
  if (body.openaiModels !== undefined) {
    patch.openaiModels = readModels(body, 'openaiModels');
  }
  if (body.apiKey !== undefined) {
    patch.apiKey = readApiKey(body);
  }
  if (body.tokenKey !== undefined) {
    patch.tokenKey = readTokenKey(body);
  }
  if (body.openaiWireApi !== undefined) {
    patch.openaiWireApi = readWireApi(body);
  }

  return patch;
}

function parseSourceId(value: unknown): number {
  const raw = typeof value === 'string' ? value : '';
  if (!/^\d+$/.test(raw)) {
    throw new AppError('Model source id must be a positive integer.', {
      code: 'INVALID_MODEL_SOURCE_ID',
      statusCode: 400,
    });
  }
  const id = Number.parseInt(raw, 10);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw new AppError('Model source id must be a positive integer.', {
      code: 'INVALID_MODEL_SOURCE_ID',
      statusCode: 400,
    });
  }
  return id;
}

function parseDefaultFamily(payload: unknown): ModelSourceFamily {
  const body = readRequestBody(payload);
  const family = body.family;
  if (family === undefined || family === null) {
    throw new AppError('family is required.', {
      code: 'MODEL_SOURCE_FAMILY_REQUIRED',
      statusCode: 400,
    });
  }
  if (family !== 'anthropic' && family !== 'openai') {
    throw new AppError('family must be "anthropic" or "openai".', {
      code: 'INVALID_MODEL_SOURCE_FAMILY',
      statusCode: 400,
    });
  }
  return family;
}

function notFound(id: number): AppError {
  return new AppError(`Model source ${id} was not found.`, {
    code: 'MODEL_SOURCE_NOT_FOUND',
    statusCode: 404,
  });
}

/**
 * 构造模型来源 REST 路由。挂到 dva 主 router 的 `/model-sources` 路径下，
 * 随 `/api/dva` 一同被 authenticateToken 保护。仓储缺省为真实 modelSourcesDb。
 */
export function createModelSourcesRouter(
  sources: ModelSourcesStore = modelSourcesDb,
): express.Router {
  const router = express.Router();

  router.get('/', asyncHandler(async (_req: Request, res: Response) => {
    res.json(createApiSuccessResponse({ sources: sources.listModelSources().map(toMaskedSource) }));
  }));

  router.post('/', asyncHandler(async (req: Request, res: Response) => {
    const input = parseCreatePayload(req.body);
    const row = sources.createModelSource(input);
    res.status(201).json(createApiSuccessResponse({ source: toMaskedSource(row) }));
  }));

  router.patch('/:id', asyncHandler(async (req: Request, res: Response) => {
    const id = parseSourceId(req.params.id);
    const patch = parsePatchPayload(req.body);
    const current = sources.getModelSource(id);
    if (!current) {
      throw notFound(id);
    }
    // 合并态校验：PATCH 只改出现的字段，但"≥1 端点"是行级约束——把 patch
    // 合并到现值上再验，避免清掉最后一个端点时 SQLite CHECK 以裸 500 冒出。
    const mergedAnthropicBaseUrl = patch.anthropicBaseUrl !== undefined
      ? patch.anthropicBaseUrl
      : current.anthropic_base_url;
    const mergedOpenaiBaseUrl = patch.openaiBaseUrl !== undefined
      ? patch.openaiBaseUrl
      : current.openai_base_url;
    if (!mergedAnthropicBaseUrl && !mergedOpenaiBaseUrl) {
      throw new AppError('At least one base URL (anthropicBaseUrl or openaiBaseUrl) must remain set.', {
        code: 'MODEL_SOURCE_BASE_URL_REQUIRED',
        statusCode: 400,
      });
    }
    const row = sources.updateModelSource(id, patch);
    if (!row) {
      throw notFound(id);
    }
    res.json(createApiSuccessResponse({ source: toMaskedSource(row) }));
  }));

  router.delete('/:id', asyncHandler(async (req: Request, res: Response) => {
    const id = parseSourceId(req.params.id);
    if (!sources.deleteModelSource(id)) {
      throw notFound(id);
    }
    res.json(createApiSuccessResponse({ id, deleted: true }));
  }));

  router.post('/:id/default', asyncHandler(async (req: Request, res: Response) => {
    const id = parseSourceId(req.params.id);
    const family = parseDefaultFamily(req.body);
    if (!sources.setDefaultModelSource(id, family)) {
      throw notFound(id);
    }
    const row = sources.getModelSource(id);
    if (!row) {
      throw notFound(id);
    }
    res.json(createApiSuccessResponse({ source: toMaskedSource(row) }));
  }));

  return router;
}
