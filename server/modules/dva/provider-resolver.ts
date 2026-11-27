// provider-resolver.ts — DevAnyWhere 接入发现 resolver（claude 侧）。
// 原生 TS 移植自安装时补丁层 desktop/lib/providerpatch.js 的 RESOLVER_SOURCE
//（dva-provider-resolver.cjs）；DVA-PATCH 锚点/运行时补丁机制已整体退役。
// 只读配置根下 providers.json（getConfigDir()：DEVANYWHERE_HOME 或 ~/.devanywhere；
// DVA_PROVIDERS_JSON 可覆盖，测试用）；protectedAccess=true 时
// 另读 ~/.claude/projects/*.jsonl 反读会话模型（resume 精确复用）。任何异常返回安全缺省，绝不弄崩宿主。
// Task 4 组合：模型来源登记簿（model_sources 表，经 dvaRegistryService）优先，
// 未命中/异常回落 providers.json 三元组，无来源机器行为与 main 逐字节一致。
// codex config.toml 解析族的单一事实源在同模块 codex-config.ts，本文件不再持有副本。
//
// providers.json 文件格式是与 desktop 侧 providerscan.js（写入方）的文件契约，不许变：
// { triples: [{ label, baseUrl, token, tokenKey?, model? }], scannedAt, sources, protectedAccess? }
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { ProviderModelOption, ProviderModelsDefinition } from '@/shared/types.js';
import { getConfigDir, readUrlHost } from '@/shared/utils.js';

import { dvaSourceRegistryService } from './model-sources.service.js';
import type { DvaSourceRegistryService } from './model-sources.service.js';
import { dvaCodexModelsFromConfig } from './codex-config.js';

type DvaProviderTriple = {
  label?: string;
  baseUrl: string;
  token: string;
  /** token 注入的 env 键名，缺省 ANTHROPIC_AUTH_TOKEN（providerscan 也可能写 ANTHROPIC_API_KEY）。 */
  tokenKey?: string;
  model?: string | null;
};

type DvaProvidersFile = {
  triples?: DvaProviderTriple[];
  protectedAccess?: boolean;
};

function providersFile(): string {
  // providers.json lives in the config root (DEVANYWHERE_HOME or ~/.devanywhere);
  // DVA_PROVIDERS_JSON keeps precedence for the desktop scan contract and tests.
  return process.env.DVA_PROVIDERS_JSON || path.join(getConfigDir(), 'providers.json');
}

function readProvidersFile(): DvaProvidersFile | null {
  try {
    return JSON.parse(fs.readFileSync(providersFile(), 'utf8')) as DvaProvidersFile | null;
  } catch {
    return null;
  }
}

function loadTriples(): DvaProviderTriple[] {
  const triples = readProvidersFile()?.triples;
  return Array.isArray(triples) ? triples : [];
}

// 来源登记簿组合绑定点：生产恒为 dvaSourceRegistryService 单例；测试经
// setDvaSourceRegistryForTests 注入桩（本文件全部登记簿查询只走这里，
// 保证测试永不触碰真实 model_sources 表）。
let dvaRegistryService: DvaSourceRegistryService = dvaSourceRegistryService;

/**
 * 测试接缝：替换 provider-resolver 组合层所咨询的来源登记服务。
 * Consumed by the provider-resolver composition tests to inject a stub registry
 * service over a stub model_sources db; production code never calls this.
 */
export function setDvaSourceRegistryForTests(service: DvaSourceRegistryService): void {
  dvaRegistryService = service;
}

// 登记簿查询统一出口：登记簿服务自身已吞异常返回安全缺省，这里再兜一层——
// 接缝注入的桩可能直接抛；任何异常归为 {} / []，组合层据此回落三元组。
function registryEnvForModel(model: string): Record<string, string> {
  try {
    return dvaRegistryService.envForModel('anthropic', model);
  } catch {
    return {};
  }
}

function registryOptionsForClaude(): ProviderModelOption[] {
  try {
    return dvaRegistryService.modelsForProvider('claude');
  } catch {
    return [];
  }
}

function registryOptionsForCodex(): ProviderModelOption[] {
  try {
    return dvaRegistryService.modelsForProvider('codex');
  } catch {
    return [];
  }
}

function registryOptionsForOpenCode(): ProviderModelOption[] {
  try {
    return dvaRegistryService.modelsForProvider('opencode');
  } catch {
    return [];
  }
}

function envForTriple(t: DvaProviderTriple): Record<string, string> {
  const env: Record<string, string> = { ANTHROPIC_BASE_URL: t.baseUrl };
  env[t.tokenKey || 'ANTHROPIC_AUTH_TOKEN'] = t.token;
  if (t.model) {
    env.ANTHROPIC_MODEL = t.model;
    env.ANTHROPIC_SMALL_FAST_MODEL = t.model;
    env.ANTHROPIC_DEFAULT_SONNET_MODEL = t.model;
    env.ANTHROPIC_DEFAULT_OPUS_MODEL = t.model;
    env.ANTHROPIC_DEFAULT_HAIKU_MODEL = t.model;
    env.CLAUDE_CODE_SUBAGENT_MODEL = t.model;
  }
  return env;
}

// 上下文窗口提示后缀（如 MiniMax-M3[1m]）不是模型身份：会话记录落盘裸 API 名，
// catalog 可能带提示后缀——比较时双侧剥离，注入仍用 catalog 全名
//（2026-08-11 实机实锤：精确匹配漏配 → resume 落回默认三元组 mimo-v2.5）。
function bareModel(m: string): string {
  return String(m).replace(/\s*\[[^\]]*\]\s*$/, '');
}

/**
 * 按模型名取注入 env——登记簿优先、三元组回落（ANTHROPIC_BASE_URL/AUTH_TOKEN/全模型映射）。
 * Consumed by the Claude runtime provider (chat spawn env 注入) and by dvaEnvForSession;
 * shell resume（#9）经 dvaEnvForSession 间接走这里。永不抛错：登记未命中/文件缺失返回 {}。
 */
export function dvaEnvForModel(model: string | null | undefined): Record<string, string> {
  if (!model || model === 'default') return {};
  const q = bareModel(model);
  // Task 4 组合（登记簿优先）：命中登记来源即返回其 env，绝不回落三元组——
  // 同名模型两处并存时登记来源是唯一权威（Review Focus #3）。
  // 查找先全名后裸名：catalog 值可带上下文窗口提示后缀（MiniMax-M3[1m]）而
  // 会话记录落盘裸名，与三元组 bareModel 对称（2026-08-11 实机先例：裸名对不上
  // 会让 resume 静默落回三元组）。
  const direct = registryEnvForModel(model);
  if (Object.keys(direct).length) return direct;
  if (q !== model) {
    const bare = registryEnvForModel(q);
    if (Object.keys(bare).length) return bare;
  }
  const bareHit = registryOptionsForClaude().find((o) => bareModel(o.value) === q);
  if (bareHit) {
    const env = registryEnvForModel(bareHit.value);
    if (Object.keys(env).length) return env;
  }
  const t = loadTriples().find((x) => x.model && bareModel(x.model) === q);
  return t ? envForTriple(t) : {};
}

/** 接入发现模型清单——登记来源（"来源注入"项）与三元组（"接入发现"项）合并，
 * 登记簿优先；两者皆无返回 null（调用方回退硬编码）。
 * Consumed by the Claude models provider (getSupportedModels 优先于硬编码 OPTIONS)。
 */
export function dvaModelsDefinition(): ProviderModelsDefinition | null {
  const triples = loadTriples().filter((t): t is DvaProviderTriple & { model: string } => Boolean(t.model));
  const sourceOptions = registryOptionsForClaude();
  if (!triples.length && !sourceOptions.length) return null;
  const effort = {
    default: 'high',
    values: [{ value: 'low' }, { value: 'medium' }, { value: 'high' }, { value: 'max' }],
  };
  // Ruling（2026-11-05 已裁决）：同模型名以登记来源为准——登记覆盖三元组同名项，
  // 不同名则并集；登记项整体排前。两处都声明同名模型时仅此规则消除重复展示。
  const sourceValues = new Set(sourceOptions.map((o) => o.value));
  const tripleOptions = triples
    .map((t) => ({
      value: t.model,
      label: `${t.model} · ${readUrlHost(t.baseUrl)}`,
      description: `接入发现 · ${t.label}`,
      effort,
    }))
    .filter((o) => !sourceValues.has(o.value));
  return {
    OPTIONS: [...sourceOptions, ...tripleOptions],
    DEFAULT: sourceOptions[0]?.value ?? triples[0].model,
  };
}

/**
 * Codex 模型目录组合——登记来源（"来源注入"项，openai 族，登记簿优先）与
 * config.toml 目录（dvaCodexModelsFromConfig 的 catalog/top-level 项）合并；
 * 两者皆无返回 null（调用方回退硬编码清单）。
 * Consumed by the Codex models provider (getSupportedModels 优先于硬编码 OPTIONS)。
 */
export function dvaCodexModelsDefinition(): ProviderModelsDefinition | null {
  const configModels = dvaCodexModelsFromConfig();
  const sourceOptions = registryOptionsForCodex();
  if (!sourceOptions.length) return configModels;
  if (!configModels) return { OPTIONS: sourceOptions, DEFAULT: sourceOptions[0].value };
  // Ruling（2026-11-05，与 dvaModelsDefinition 同一裁决）：同模型名以登记来源为准——登记覆盖 config.toml 同名项，不同名则并集，登记项整体排前。
  const sourceValues = new Set(sourceOptions.map((o) => o.value));
  return {
    OPTIONS: [...sourceOptions, ...configModels.OPTIONS.filter((o) => !sourceValues.has(o.value))],
    DEFAULT: sourceOptions[0].value,
  };
}

/**
 * OpenCode 模型目录组合——登记来源（"来源注入"项，openai 族，登记簿优先）排在
 * 预置目录（opencode-models.provider.ts 传入的已过 provider 连通性过滤的清单）之前。
 * 与 dvaCodexModelsDefinition 的裁决一致：同 value 以登记来源为准；登记项是裸模型名、
 * 预置项是 provider 前缀名（opencode/gpt-5.6 等），属不同命名空间，通常不互相去重。
 * Ruling（2026-11-05 三机实测增补）：登记簿出簿口（modelsForProvider）已按模型名去重、
 * 同名首现者胜出，本层的 sourceValues 过滤与之同口径——目录里同一登记模型绝不再出现
 * 第二条（实测病灶：catalogModels 同名重复）。
 * 永不抛错：登记查询失败原样返回传入的 base。
 * Consumed by the OpenCode models provider (getSupportedModels 的目录并入)。
 */
export function dvaOpenCodeModelsDefinition(base: ProviderModelsDefinition): ProviderModelsDefinition {
  try {
    const sourceOptions = registryOptionsForOpenCode();
    if (!sourceOptions.length) return base;
    // 登记项必须整体幸存：base 已经过"连通 provider"过滤（readConnectedOpenCodeProviderIds
    // 只认识用户 CLI 里的 provider），dva_src 来源不在其视野内，所以这里不做二次过滤。
    const sourceValues = new Set(sourceOptions.map((o) => o.value));
    return {
      OPTIONS: [...sourceOptions, ...base.OPTIONS.filter((o) => !sourceValues.has(o.value))],
      DEFAULT: sourceOptions[0].value,
    };
  } catch {
    return base;
  }
}

function readSessionModel(sessionId: string): string | null {
  try {
    const root = process.env.DVA_CLAUDE_PROJECTS_DIR || path.join(os.homedir(), '.claude', 'projects');
    for (const dir of fs.readdirSync(root)) {
      const f = path.join(root, dir, `${sessionId}.jsonl`);
      if (!fs.existsSync(f)) continue;
      // 只读文件尾 64KB，取最后一个真实模型记录（滤掉 <synthetic> 等系统合成条目——
      // 它们写在真实模型之后，2026-08-09 实机实锤会把解析带偏）。
      const fd = fs.openSync(f, 'r');
      try {
        const size = fs.fstatSync(fd).size;
        const len = Math.min(size, 65536);
        const buf = Buffer.alloc(len);
        fs.readSync(fd, buf, 0, len, Math.max(0, size - len));
        const models = [...buf.toString('utf8').matchAll(/"model"\s*:\s*"([^"]+)"/g)]
          .map((m) => m[1])
          .filter((v) => v && !v.startsWith('<'));
        return models.length ? models[models.length - 1] : null;
      } finally {
        fs.closeSync(fd);
      }
    }
  } catch {
    // 找不到回退 null
  }
  return null;
}

/**
 * 按会话 id 反读 ~/.claude/projects/*.jsonl 取会话模型并返回对应三元组 env（resume 精确复用）。
 * Consumed by the websocket shell service（#9 shell resume env 注入，port/shell-singlewriter 分支）。
 * protectedAccess 门：providers.json 的 protectedAccess 由 manager 在扫描时按 config.providerScanConsent
 * 写入；未授权绝不碰 ~/.claude（否则每次 spawn 都引爆 AppData 授权弹窗——2026-08-09 TCC 实锤）。
 */
export function dvaEnvForSession(sessionId: string | null | undefined): Record<string, string> {
  if (!sessionId) return {};
  if (readProvidersFile()?.protectedAccess !== true) return {};
  return dvaEnvForModel(readSessionModel(sessionId));
}

