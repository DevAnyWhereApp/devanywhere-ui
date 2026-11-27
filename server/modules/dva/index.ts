// dvaRoutes: used by the server entrypoint to mount DVA-specific endpoints under /api/dva.
export { dvaRoutes } from './dva.module.js';
// probeTccDirectory: used by the File Tree composition root to guard browse-filesystem
// and create-folder against macOS TCC domains that would otherwise hang on a prompt.
export { probeTccDirectory } from './dva.module.js';

// DevAnyWhere 接入发现 resolver（providers.json 三元组）的公开 API。
// 全部入口永不抛错：文件缺失、解析失败、未授权一律返回安全缺省（{} 或 null），绝不弄崩宿主。

// dvaEnvForModel: used by the Claude runtime provider to inject the provider triple env for the selected model.
export { dvaEnvForModel } from './provider-resolver.js';
// dvaEnvForSession: used by the WebSocket shell service to re-inject the original triple on session resume.
export { dvaEnvForSession } from './provider-resolver.js';
// dvaModelsDefinition: used by the Claude models provider to list discovery-driven models before the hardcoded catalog.
export { dvaModelsDefinition } from './provider-resolver.js';
// dvaCodexModelsDefinition: used by the Codex models provider to list registry-sourced models merged ahead of config.toml catalog entries.
export { dvaCodexModelsDefinition } from './provider-resolver.js';
// dvaOpenCodeModelsDefinition: used by the OpenCode models provider to merge registry-sourced models ahead of the predefined catalog.
export { dvaOpenCodeModelsDefinition } from './provider-resolver.js';
// setDvaSourceRegistryForTests: test seam used by the provider-resolver composition tests to inject
// a stub registry service (so no test touches the real model_sources table); production never calls it.
export { setDvaSourceRegistryForTests } from './provider-resolver.js';

// 模型来源登记解析服务（model_sources 表）：登记簿优先，未命中安全缺省（null / {} / []），
// 三元组回落由 provider-resolver 的组合层完成。全部入口永不抛错。apiKey 明文仅限服务端内部。
export {
  // createDvaSourceRegistryService: used by tests to inject a stub modelSourcesDb (dependency injection).
  createDvaSourceRegistryService,
  // dvaSourceRegistryService: used by Task 3 REST routes, Task 4 provider-resolver composition,
  // Task 5/6 provider runtimes, Task 7 shell env injection, and Task 8 codex shim.
  dvaSourceRegistryService,
  // dvaEnvKeyForSource: used by Task 5 codex --config and Task 6 opencode config generation as the
  // single source of truth for the DVA_SRC_<id>_KEY env name.
  dvaEnvKeyForSource,
} from './model-sources.service.js';
export type {
  // DvaSourceRegistryService: service contract, used by Task 3 route tests to type stub services.
  DvaSourceRegistryService,
} from './model-sources.service.js';

export {
  // dvaEnsureCodexShim: used by the WebSocket shell service to regenerate the PATH-prepended
  // codex shim before every new PTY shell (decision 7-A); returns { shimDir } — non-null only
  // when a default openai-family source and a resolvable codex binary both exist.
  dvaEnsureCodexShim,
} from './codex-shim.js';
export type {
  // DvaEnsureCodexShimDeps: injectable seams of dvaEnsureCodexShim, used by codex-shim tests
  // (stub registry/engine + tmp state root); production calls it with no arguments.
  DvaEnsureCodexShimDeps,
  // DvaEnsureCodexShimResult: shimDir-or-null contract the shell service consumes for PATH prepend.
  DvaEnsureCodexShimResult,
} from './codex-shim.js';

// 模型来源登记 REST 面（/api/dva/model-sources）：CRUD/默认位/掩码。apiKey 三不——
// REST 永不回读明文、不进日志、不进错误消息；全部出口为 MaskedModelSource。
export {
  // createModelSourcesRouter: used by dva.routes.ts to mount the registry REST surface under /api/dva
  // (and by route tests to inject an in-memory store).
  createModelSourcesRouter,
} from './model-sources.routes.js';
export type {
  // MaskedModelSource: REST-safe source shape ('****' + last 4 of the key), used by the future
  // settings UI and route tests.
  MaskedModelSource,
  // ModelSourcesStore: repository surface the router depends on, used by route tests to inject
  // an in-memory stub of modelSourcesDb.
  ModelSourcesStore,
} from './model-sources.routes.js';
// ModelSourceRecord: camelCase source row (apiKey plaintext, server-internal), used by Task 3/5/6/7.
// ModelSourceInput: create payload accepted by the REST POST, used by Task 3 routes.
export type { ModelSourceInput, ModelSourceRecord } from '@/shared/types.js';

// Codex config.toml 解析族的单一事实源是 codex-config.ts（provider-resolver.ts 不再持有副本）。
export {
  // dvaCodexConfigAuth: used by the Codex auth provider as the config.toml fallback credential source.
  dvaCodexConfigAuth,
  // dvaCodexProviderForModel / dvaCodexCoherenceNote: used by the Codex runtime provider for
  // model→provider pairing (--config model_provider) and to surface top-level mismatch corrections.
  dvaCodexProviderForModel,
  dvaCodexCoherenceNote,
  // dvaCodexModelsFromConfig: used by the Codex models provider to list config.toml/catalog-driven models.
  dvaCodexModelsFromConfig,
  // dvaCodexSourceProviderConfig: used by the Codex runtime provider's registry branch to build the
  // dva_src_<id> provider table (wire_api per source) fed to the SDK as options.config.
  dvaCodexSourceProviderConfig,
} from './codex-config.js';

// DevAnyWhere 自有 OpenCode 配置生成（model_sources → opencode provider 声明）。
// api_key 三不：配置文件只写 {env:...} 引用，key 明文只经返回 env 进子进程；全部入口永不抛错。
export {
  // dvaOpenCodeSourceConfig: used by the OpenCode runtime provider to materialize the
  // dva_src_<id> provider config consumed via OPENCODE_CONFIG on the spawn env.
  dvaOpenCodeSourceConfig,
} from './opencode-source-config.js';
export type {
  // DvaOpenCodeSourceConfig: generated config path + child-env entries, used by the OpenCode runtime provider.
  DvaOpenCodeSourceConfig,
} from './opencode-source-config.js';

// kimi 的 KIMI_MODEL_* 来源注入（model_sources 登记簿 → kimi acp 子进程 env）。
// 全部入口永不抛错：未命中/异常返回 null / {}（模型按 kimi 原生处理，零注入）。
export {
  // buildKimiSourceEnv: record→KIMI_MODEL_* 整族 env 构造，buildKimiSourceEnvForFamily 的底层；
  // 也被本模块测试直接消费。
  buildKimiSourceEnv,
  // buildKimiSourceEnvForFamily: used by the kimi chat runtime as its default buildKimiSourceEnv
  // dependency ((family, model) seam → registry record lookup → env family).
  buildKimiSourceEnvForFamily,
  // resolveKimiSourceForModel: used by the kimi chat runtime as its default resolveSourceForModel
  // dependency (anthropic-family-first source resolution, domain = registry row id).
  resolveKimiSourceForModel,
} from './kimi-source-env.js';
export type {
  // KimiSourceBinding: family + affinity-domain binding shape the kimi chat runtime's
  // resolveSourceForModel seam returns.
  KimiSourceBinding,
} from './kimi-source-env.js';
