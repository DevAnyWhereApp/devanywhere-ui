// model-sources.service.ts — dva 模型来源登记解析服务（model_sources 表）。
// 纪律：登记簿优先、绝不弄崩宿主。本服务只查登记簿——未命中返回安全缺省
//（null / {} / []），providers.json 三元组回落由调用方组合（Task 4 把登记簿
// 接进 dvaEnvForModel / dvaModelsDefinition）；本服务绝不回读 providers.json，
// 否则 Task 4 组合时出现递归。apiKey 明文只在本文件内流动，只经 envForModel /
// defaultEnvForFamily 以子进程 env 值离开进程；REST 掩码是 Task 3 的职责。
import type { ModelSourceFamily, ModelSourceRow } from '@/modules/database/index.js';
import { modelSourcesDb } from '@/modules/database/index.js';
import type { ModelSourceRecord, ProviderModelOption } from '@/shared/types.js';

import { dvaOpenCodeSourceConfig } from './opencode-source-config.js';

/** 服务依赖的最小仓储面；测试经 createDvaSourceRegistryService 注入桩。 */
type ModelSourcesDb = Pick<typeof modelSourcesDb, 'findSourceForModel' | 'listModelSources'>;

export type DvaSourceRegistryService = {
  /** 登记簿优先解析；未命中返回 null（调用方自行回落三元组）。永不抛错。 */
  findSourceForModel(family: ModelSourceFamily, model: string): ModelSourceRecord | null;
  /** 命中返回该族注入 env；未命中/数据不全返回 {}。永不抛错。 */
  envForModel(family: ModelSourceFamily, model: string): Record<string, string>;
  /**
   * 该族默认来源（is_default_<family> 位）的注入 env：anthropic 族为端点+token
   * （与 envForModel 同规则，端点缺失返回 {}）；openai 族为 DVA_SRC_<id>_KEY，
   * hit 时（Task 6 同规则：非空 openai_models 或非空 openai_base_url）追加
   * OPENCODE_CONFIG 指向生成的自有配置。无默认来源/异常返回 {}。永不抛错。
   * Consumed by the websocket shell service (Task 7 shell PTY env 注入)。
   */
  defaultEnvForFamily(family: ModelSourceFamily): Record<string, string>;
  /** 来源级 env 键名（DVA_SRC_<id>_KEY），openai 族注入与 Task 5/6 runtimes 共用。 */
  envKeyForSource(record: ModelSourceRecord): string;
  /** 该 provider 所吃协议族的登记模型清单（claude→anthropic，codex/opencode→openai）；
   * 出簿按模型名去重，同名首现者（登记顺序）胜出（2026-11-05 裁决，见实现处注释）。 */
  modelsForProvider(provider: 'claude' | 'codex' | 'opencode'): ProviderModelOption[];
};

function parseModels(serialized: string): string[] {
  try {
    const parsed: unknown = JSON.parse(serialized);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((m): m is string => typeof m === 'string');
  } catch {
    return [];
  }
}

/** row（snake_case、JSON string 数组）→ record（camelCase、已解析数组）。 */
function toRecord(row: ModelSourceRow): ModelSourceRecord {
  return {
    id: row.id,
    label: row.label,
    anthropicBaseUrl: row.anthropic_base_url,
    openaiBaseUrl: row.openai_base_url,
    anthropicModels: parseModels(row.anthropic_models),
    openaiModels: parseModels(row.openai_models),
    apiKey: row.api_key,
    tokenKey: row.token_key,
    // 升级库该列可能残留任意 TEXT（列加入前 codex 根本不读它）：union 之外的值
    // 一律收敛回安全缺省 'chat'。
    openaiWireApi: row.openai_wire_api === 'responses' ? 'responses' : 'chat',
    isDefaultAnthropic: row.is_default_anthropic === 1,
    isDefaultOpenai: row.is_default_openai === 1,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * 来源级 env 键名：`DVA_SRC_<id>_KEY`（大写、非字母数字转下划线）。
 * 键名携带行 id，两个来源永不相撞；与 Task 5 codex --config 的
 * `dva_src_<id>` provider 名同 id，方便对拍。单一事实源：Task 6 的
 * opencode 配置生成与 Task 7 shell env 注入也走这里（或经 service 方法）。
 */
export function dvaEnvKeyForSource(record: ModelSourceRecord): string {
  const idPart = String(record.id).toUpperCase().replace(/[^A-Z0-9]/g, '_');
  return `DVA_SRC_${idPart}_KEY`;
}

/**
 * 构造来源登记解析服务；`db` 缺省为真实 `modelSourcesDb`，测试注入桩。
 * 全部公共方法 try/catch 兜底返回安全缺省，绝不弄崩宿主（沿用
 * provider-resolver 纪律）。
 */
export function createDvaSourceRegistryService(db: ModelSourcesDb = modelSourcesDb): DvaSourceRegistryService {
  return {
    findSourceForModel(family, model) {
      try {
        const row = db.findSourceForModel(family, model);
        return row ? toRecord(row) : null;
      } catch {
        return null;
      }
    },

    envForModel(family, model) {
      try {
        const record = this.findSourceForModel(family, model);
        if (!record) return {};
        if (family === 'anthropic') {
          // 族端点缺失时不注入半截 env（key 会被打到厂商默认端点）——安全缺省 {}。
          if (!record.anthropicBaseUrl) return {};
          return {
            ANTHROPIC_BASE_URL: record.anthropicBaseUrl,
            [record.tokenKey || 'ANTHROPIC_AUTH_TOKEN']: record.apiKey,
          };
        }
        return { [dvaEnvKeyForSource(record)]: record.apiKey };
      } catch {
        return {};
      }
    },

    defaultEnvForFamily(family) {
      try {
        const row = db
          .listModelSources()
          .find((r) => (family === 'anthropic' ? r.is_default_anthropic === 1 : r.is_default_openai === 1));
        if (!row) return {};
        const record = toRecord(row);
        if (family === 'anthropic') {
          // 与 envForModel 同规则：族端点缺失时不注入半截 env（key 会被打到厂商默认端点）。
          if (!record.anthropicBaseUrl) return {};
          return {
            ANTHROPIC_BASE_URL: record.anthropicBaseUrl,
            [record.tokenKey || 'ANTHROPIC_AUTH_TOKEN']: record.apiKey,
          };
        }
        const env: Record<string, string> = { [dvaEnvKeyForSource(record)]: record.apiKey };
        // OpenCode 件（Task 6 同 hit 规则）：非空 openai_models 或非空 openai_base_url
        // 即生成/复用自有配置并指 OPENCODE_CONFIG；生成失败只损失 OPENCODE_CONFIG，
        // key env 已在上行。配置文件本身只写 {env:...} 引用（api_key 三不）。
        if (record.openaiModels.length > 0 || record.openaiBaseUrl) {
          const generated = dvaOpenCodeSourceConfig(record);
          if (generated) {
            env.OPENCODE_CONFIG = generated.configPath;
            Object.assign(env, generated.env);
          }
        }
        return env;
      } catch {
        return {};
      }
    },

    envKeyForSource(record) {
      try {
        return dvaEnvKeyForSource(record);
      } catch {
        return 'DVA_SRC_UNKNOWN_KEY';
      }
    },

    modelsForProvider(provider) {
      try {
        const family: ModelSourceFamily = provider === 'claude' ? 'anthropic' : 'openai';
        const modelsField = family === 'anthropic' ? 'anthropicModels' : 'openaiModels';
        const seen = new Set<string>();
        // Ruling（2026-11-05 三机实测裁决，与 dvaModelsDefinition 同名口径）：登记簿
        // 出簿即按模型名去重——同名第一次出现（= 登记顺序最前者）胜出，同来源同族
        // 名单内重复、跨来源同名都不再产生第二条目录项；去重下沉到出簿口，
        // claude/codex/opencode 三个组合层天然一致。三机 e2e 实测过目录里同一
        // 登记模型出现两次（catalogModels 重复），即此口未去重之果。
        return db.listModelSources().flatMap((row) => {
          const record = toRecord(row);
          return record[modelsField].flatMap((model) => {
            if (seen.has(model)) return [];
            seen.add(model);
            return [{
              value: model,
              label: `${model} · ${record.label}`,
              description: '来源注入',
            }];
          });
        });
      } catch {
        return [];
      }
    },
  };
}

/**
 * 进程级单例（真实仓储）。消费方：Task 3 REST 路由、Task 4 provider-resolver
 * 组合层、Task 5/6 provider runtimes、Task 7 shell env 注入、Task 8 codex shim。
 */
export const dvaSourceRegistryService: DvaSourceRegistryService = createDvaSourceRegistryService();
