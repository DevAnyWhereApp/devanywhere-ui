// opencode-source-config.ts — DevAnyWhere 自有 OpenCode 配置生成（model_sources → opencode provider 声明）。
// Task 6：命中模型来源登记簿的 openai 族模型时，opencode runtime 不再依赖用户自己的
// opencode.json，而是由本模块幂等生成一份独立配置（getConfigDir()/opencode-sources/src-<id>.json），
// spawn 时经 OPENCODE_CONFIG 指给 CLI；`--model` 改写为 dva_src_<id>/<model> 消歧。
// api_key 三不：配置文件只写 `{env:DVA_SRC_<id>_KEY}` 引用，key 明文只经返回值的 env 进子进程。
// 全部入口永不抛错：任何 fs/入参失败返回 null，调用方回落无注入的现行行为。
import fs from 'node:fs';
import path from 'node:path';

import type { ModelSourceRecord } from '@/shared/types.js';
import { getConfigDir } from '@/shared/utils.js';

import { dvaEnvKeyForSource } from './model-sources.service.js';

/** 生成结果：配置文件路径 + 需并入子进程 env 的键值（含 key 明文，仅此一处出进程）。 */
export type DvaOpenCodeSourceConfig = {
  configPath: string;
  env: Record<string, string>;
};

/**
 * 为一条模型来源记录生成/复用其 opencode 配置文件。
 *
 * 文件形状（opencode provider 声明，@ai-sdk/openai-compatible 方言）：
 * `{ provider: { 'dva_src_<id>': { npm, name, options: { baseURL, apiKey: '{env:KEY}' },
 * models: { <m>: { name: <m> } } } } }`。幂等：目标文件内容与新内容逐字节一致则跳过写盘
 * （mtime 不变；内容比较与 hash 比较等价，免 crypto 依赖）。openaiBaseUrl 缺失返回 null
 * （key 不应被发往默认端点）。任何异常返回 null，绝不弄崩宿主。
 * Consumed by the OpenCode runtime provider (spawn env/argv 注入)；测试经 DEVANYWHERE_HOME
 * 隔离配置根。
 */
export function dvaOpenCodeSourceConfig(record: ModelSourceRecord): DvaOpenCodeSourceConfig | null {
  try {
    if (!record || !record.openaiBaseUrl) {
      return null;
    }
    const envKey = dvaEnvKeyForSource(record);
    const providerId = `dva_src_${record.id}`;
    const config = {
      provider: {
        [providerId]: {
          npm: '@ai-sdk/openai-compatible',
          name: record.label,
          options: {
            baseURL: record.openaiBaseUrl,
            apiKey: `{env:${envKey}}`,
          },
          models: Object.fromEntries(record.openaiModels.map((model) => [model, { name: model }])),
        },
      },
    };
    const dir = path.join(getConfigDir(), 'opencode-sources');
    fs.mkdirSync(dir, { recursive: true });
    const configPath = path.join(dir, `src-${record.id}.json`);
    const next = JSON.stringify(config, null, 2);
    let current: string | null = null;
    try {
      current = fs.readFileSync(configPath, 'utf8');
    } catch {
      current = null;
    }
    if (current !== next) {
      fs.writeFileSync(configPath, next, 'utf8');
    }
    return { configPath, env: { [envKey]: record.apiKey } };
  } catch {
    return null;
  }
}
