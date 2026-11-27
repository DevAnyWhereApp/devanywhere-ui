// kimi-source-env.ts — kimi 的 KIMI_MODEL_* 来源注入（model_sources 登记簿 → 子进程 env）。
//
// Kimi Code 的第三方模型走官方 `KIMI_MODEL_*` env 族在进程出生点内存合成临时
// provider（不落 config.toml，design 决策 2/7）；来源数据就是 model_sources
// 登记簿，anthropic 族模型 → PROVIDER_TYPE=anthropic、openai 族 → openai，
// 查找键与 claude/codex/opencode 同一 findSourceForModel(family, model)。
//
// 纪律与 model-sources.service.ts 同源：绝不抛错、绝不注入半截 env——
// api_key 或族端点缺失一律返回 {}（半截 env 会把 key 打到厂商默认端点，
// 2026-11-05 登记簿服务同款裁决）。api_key 明文只经返回值离开本模块，
// 不进日志、不进 REST、不进 WS。
import type { ModelSourceRecord } from '@/shared/types.js';

import { dvaSourceRegistryService } from './model-sources.service.js';
import type { DvaSourceRegistryService } from './model-sources.service.js';

/**
 * kimi 运行时的来源绑定：`family` 决定 KIMI_MODEL_PROVIDER_TYPE，`domain`
 * 是会话-来源亲和的绑定键（登记行 id，label 可被改名而 id 稳定）。
 * Consumed by the kimi chat runtime（resolveSourceForModel 的返回形状）。
 */
export type KimiSourceBinding = {
  family: 'anthropic' | 'openai';
  domain: string;
};

/** 登记簿没有上下文窗口字段，一律注入官方缺省（官方 env-vars 文档值）。 */
const KIMI_MODEL_MAX_CONTEXT_SIZE_DEFAULT = '262144';

/** 解析服务依赖的最小面；测试经 createDvaSourceRegistryService 注入桩。 */
type KimiSourceRegistry = Pick<DvaSourceRegistryService, 'findSourceForModel'>;

/**
 * 推导 record 对 model 的服务族：登记在 anthropic_models 里即 anthropic，
 * 否则 openai_models，两处都没有时按存在的族端点兜底（上下文窗口后缀等
 * 变体名）。推导序与 resolveKimiSourceForModel 的族查找序一致
 * （anthropic 优先），两条路径对同一 record 永远得出同一家族。
 */
function kimiFamilyForRecord(record: ModelSourceRecord, model: string): 'anthropic' | 'openai' {
  if (record.anthropicModels.includes(model)) {
    return 'anthropic';
  }
  if (record.openaiModels.includes(model)) {
    return 'openai';
  }
  return record.anthropicBaseUrl ? 'anthropic' : 'openai';
}

/**
 * 由一条已命中的来源记录构造 KIMI_MODEL_* env（整族或空）。
 * Consumed by buildKimiSourceEnvForFamily（kimi 运行时默认 env 构造的底层）
 * 与本模块测试。openai_wire_api='responses' 的来源也回落 PROVIDER_TYPE
 * 'openai'：官方文档只列 kimi/anthropic/openai，responses 是否可用列
 * T8 spike ④【待验证】，落定前不注入文档外值。
 */
export function buildKimiSourceEnv(record: ModelSourceRecord, model: string): Record<string, string> {
  try {
    if (!record.apiKey) {
      return {};
    }
    const family = kimiFamilyForRecord(record, model);
    const baseUrl = family === 'anthropic' ? record.anthropicBaseUrl : record.openaiBaseUrl;
    if (!baseUrl) {
      return {};
    }
    return {
      KIMI_MODEL_NAME: model,
      KIMI_MODEL_API_KEY: record.apiKey,
      KIMI_MODEL_PROVIDER_TYPE: family,
      KIMI_MODEL_BASE_URL: baseUrl,
      KIMI_MODEL_DISPLAY_NAME: record.label,
      KIMI_MODEL_MAX_CONTEXT_SIZE: KIMI_MODEL_MAX_CONTEXT_SIZE_DEFAULT,
    };
  } catch {
    return {};
  }
}

/**
 * 按模型名解析其登记来源（anthropic 族优先，同 model 两族并存时确定性取
 * anthropic）；`domain` 用登记行 id 字符串，供会话-来源亲和比较。
 * Consumed by the kimi chat runtime as its default resolveSourceForModel
 * dependency；未命中/无 model/登记簿异常一律 null（模型按 kimi 原生处理，
 * 零注入）。
 */
export function resolveKimiSourceForModel(
  model: string | null | undefined,
  registry: KimiSourceRegistry = dvaSourceRegistryService,
): KimiSourceBinding | null {
  if (!model) {
    return null;
  }
  try {
    const anthropic = registry.findSourceForModel('anthropic', model);
    if (anthropic) {
      return { family: 'anthropic', domain: String(anthropic.id) };
    }
    const openai = registry.findSourceForModel('openai', model);
    if (openai) {
      return { family: 'openai', domain: String(openai.id) };
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * (family, model) 形态的 env 构造——kimi 运行时的注入缝签名（Task 3 定型）
 * 到登记簿记录世界的桥：按族重新命中来源后走 buildKimiSourceEnv。
 * Consumed by the kimi chat runtime as its default buildKimiSourceEnv
 * dependency；未命中/异常一律 {}（零注入）。
 */
export function buildKimiSourceEnvForFamily(
  family: 'anthropic' | 'openai',
  model: string,
  registry: KimiSourceRegistry = dvaSourceRegistryService,
): Record<string, string> {
  try {
    const record = registry.findSourceForModel(family, model);
    return record ? buildKimiSourceEnv(record, model) : {};
  } catch {
    return {};
  }
}
