import { readFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';

import { resolveZcodeExecutable, zcodeBuiltinProviderEnv } from '@/shared/zcode-cli-path.js';
import type { IProviderModels } from '@/shared/interfaces.js';
import type {
  AnyRecord,
  ProviderCurrentActiveModel,
  ProviderModelOption,
  ProviderModelsDefinition,
  ProviderRuntimeAvailability,
} from '@/shared/types.js';
import { buildDefaultProviderCurrentActiveModel, readJsonRecord } from '@/shared/utils.js';

/**
 * 【实测】Minimal GLM catalog transcribed 2026-11-06 from the real bundled
 * builtin provider config on this machine —
 * `/Applications/ZCode.app/Contents/Resources/config/provider/zcode-builtin.json`,
 * `config.providerConfigRules.providerRules[0]` (providerId
 * `account:zai-individual-coding-plan`, providerName "Z.AI Individual Coding
 * Plan", `config.builtinModelIds`). It only answers when the real file cannot
 * be read or carries no shape we recognize, so a standalone `zcode` CLI
 * install without the desktop app still gets a usable catalog. The real file
 * is ~250KB with 34 template rules and 10 account rules; this keeps just the
 * first instantiated provider's models.
 */
const ZCODE_FALLBACK_BUILTIN_MODELS: ProviderModelOption[] = [
  {
    value: 'account:zai-individual-coding-plan/GLM-5.3',
    label: 'GLM-5.3 · Z.AI Individual Coding Plan',
  },
  {
    value: 'account:zai-individual-coding-plan/GLM-5.3-Flash',
    label: 'GLM-5.3-Flash · Z.AI Individual Coding Plan',
  },
];

/** ZCode home directory; DVA_ZCODE_HOME exists so tests never touch the real one. */
function dvaZcodeHome(): string {
  return process.env.DVA_ZCODE_HOME || path.join(os.homedir(), '.zcode');
}

const asTrimmedString = (value: unknown): string | null => {
  if (typeof value !== 'string') {
    return null;
  }
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
};

const asStringArray = (value: unknown): string[] => {
  if (!Array.isArray(value)) {
    return [];
  }
  const strings: string[] = [];
  for (const item of value) {
    const string = asTrimmedString(item);
    if (string) {
      strings.push(string);
    }
  }
  return strings;
};

/** Appends items already absent from the accumulator, preserving first-seen order. */
const appendUnique = (target: string[], items: string[]): void => {
  for (const item of items) {
    if (!target.includes(item)) {
      target.push(item);
    }
  }
};

const appendOptionUnique = (options: ProviderModelOption[], option: ProviderModelOption): void => {
  if (!options.some((existing) => existing.value === option.value)) {
    options.push(option);
  }
};

/**
 * Expands one rule entry into `<providerId>/<modelId>` options.
 *
 * Accepts both rule spellings seen in the wild: instantiated provider rules
 * (`providerId`/`providerName` + `config.builtinModelIds`/`config.personalModelIds`,
 * measured in the real builtin file and the personal rules spec) and template
 * rules (`templateId` + `templateNameMap`, measured in the same builtin file).
 * Entries without an id or without model ids are skipped, not errors.
 */
const extractRuleEntryOptions = (entry: unknown): ProviderModelOption[] => {
  const record = readJsonRecord(entry);
  if (!record) {
    return [];
  }

  const id = asTrimmedString(record.providerId)
    ?? asTrimmedString(record.templateId)
    ?? asTrimmedString(record.id);
  if (!id) {
    return [];
  }

  const config = readJsonRecord(record.config);
  const nameMap = readJsonRecord(record.templateNameMap);
  const providerName = asTrimmedString(record.providerName)
    ?? asTrimmedString(record.name)
    ?? asTrimmedString(nameMap?.['en-US'])
    ?? asTrimmedString(nameMap?.['zh-CN']);

  const modelIds: string[] = [];
  appendUnique(modelIds, asStringArray(config?.builtinModelIds));
  appendUnique(modelIds, asStringArray(config?.personalModelIds));
  appendUnique(modelIds, asStringArray(record.builtinModelIds));
  appendUnique(modelIds, asStringArray(record.personalModelIds));

  return modelIds.map((modelId) => ({
    value: `${id}/${modelId}`,
    label: providerName ? `${modelId} · ${providerName}` : modelId,
  }));
};

/** Expands a top-level `models`-style array of bare ids or `{id|modelId, name}` entries. */
const extractBareModelOptions = (value: unknown): ProviderModelOption[] => {
  if (!Array.isArray(value)) {
    return [];
  }

  const options: ProviderModelOption[] = [];
  for (const entry of value) {
    const bareId = asTrimmedString(entry);
    if (bareId) {
      appendOptionUnique(options, { value: bareId, label: bareId });
      continue;
    }
    const record = readJsonRecord(entry);
    const modelId = asTrimmedString(record?.modelId) ?? asTrimmedString(record?.id);
    if (modelId) {
      appendOptionUnique(options, {
        value: modelId,
        label: asTrimmedString(record?.name) ?? modelId,
      });
    }
  }
  return options;
};

const readFirstRuleArray = (...sources: unknown[]): ProviderModelOption[] => {
  for (const source of sources) {
    if (!Array.isArray(source) || source.length === 0) {
      continue;
    }
    const options: ProviderModelOption[] = [];
    for (const entry of source) {
      for (const option of extractRuleEntryOptions(entry)) {
        appendOptionUnique(options, option);
      }
    }
    if (options.length > 0) {
      return options;
    }
  }
  return [];
};

const readDefaultSelectionValue = (record: AnyRecord): string | null => {
  const config = readJsonRecord(record.config);
  const selection = readJsonRecord(config?.defaultModelSelection)
    ?? readJsonRecord(record.defaultModelSelection);
  if (!selection) {
    return null;
  }

  const modelId = asTrimmedString(selection.modelId);
  if (!modelId) {
    return null;
  }
  const providerId = asTrimmedString(selection.providerId);
  return providerId ? `${providerId}/${modelId}` : modelId;
};

/**
 * Tolerantly extracts `{options, defaultSelectionValue}` from one rules file's
 * text, trying each shape the ZCode config family has been seen to use.
 *
 * Shape precedence (first non-empty wins):
 *   1. `config.providerConfigRules.providerRules[]` — instantiated providers
 *      (the personal-rules shape and the real builtin file both use it);
 *   2. `config.providerConfigRules.templateRules[]` — unconfigured templates;
 *   3. a top-level `providers[]` array with the same entry contract;
 *   4. a top-level `models[]` array of bare ids or `{id|modelId, name}`.
 *
 * Unparsable text, wrong shapes, and missing keys all read as empty — the
 * caller decides what an empty result means. Never throws.
 */
const readRuleCatalog = (content: string): {
  options: ProviderModelOption[];
  defaultSelectionValue: string | null;
} => {
  const empty = { options: [] as ProviderModelOption[], defaultSelectionValue: null };
  const record = readJsonRecord(content);
  if (!record) {
    return empty;
  }

  const config = readJsonRecord(record.config);
  const providerConfigRules = readJsonRecord(config?.providerConfigRules);
  const options = readFirstRuleArray(
    providerConfigRules?.providerRules,
    providerConfigRules?.templateRules,
    record.providers,
  );

  return {
    options: options.length > 0 ? options : extractBareModelOptions(record.models),
    defaultSelectionValue: readDefaultSelectionValue(record),
  };
};

const readRuleCatalogFile = async (
  filePath: string | null,
): Promise<{ options: ProviderModelOption[]; defaultSelectionValue: string | null }> => {
  if (!filePath) {
    return { options: [], defaultSelectionValue: null };
  }

  try {
    return readRuleCatalog(await readFile(filePath, 'utf8'));
  } catch {
    return { options: [], defaultSelectionValue: null };
  }
};

type ZcodeProviderModelsDependencies = {
  resolveZcodeExecutable?: () => ProviderRuntimeAvailability;
  zcodeBuiltinProviderEnv?: (executablePath: string) => Record<string, string>;
};

/**
 * Models facet for the ZCode provider: merges two read-only catalog sources
 * into one `ProviderModelsDefinition`, personal rules first (the same
 * "registration outranks defaults" verdict the rest of the provider facets
 * follow), builtin catalog after, deduplicated by option value with the
 * personal entry winning.
 *
 * Source ① is the personal rules file `~/.zcode/v2/provider_config.json`
 * (DVA_ZCODE_HOME overridable, same override the auth facet uses): its
 * `providerConfigRules.providerRules[].personalModelIds` expand into
 * `<providerId>/<modelId>` options, and its `defaultModelSelection` supplies
 * the DEFAULT.
 *
 * Source ② is the builtin catalog `zcode-builtin.json`, located through
 * Task 1's `zcodeBuiltinProviderEnv` derivation from the same executable
 * resolution the runtime provider spawns with — so the catalog a user sees and
 * the runtime that consumes the selected model can never disagree about the
 * install. The derivation returns one environment entry whose value is the
 * config path (`{}` when there is none, e.g. a standalone CLI install), which
 * is why the path is taken positionally below. The file's schema is not
 * pinned, so the read is tolerant: recognized shapes are extracted, and any
 * failure (no file, unparsable, unrecognized) falls back to a minimal GLM
 * list transcribed from the real bundled file.
 *
 * The two sources can therefore never both be empty, which is also why this
 * facet never returns null: `providerModelsService.getProviderModels` merges
 * `predefined.OPTIONS` unconditionally, so a null definition would throw —
 * the fallback list is the catalog floor instead.
 */
export class ZcodeProviderModels implements IProviderModels {
  private readonly resolveZcodeExecutable: () => ProviderRuntimeAvailability;
  private readonly zcodeBuiltinProviderEnv: (executablePath: string) => Record<string, string>;

  constructor(dependencies: ZcodeProviderModelsDependencies = {}) {
    this.resolveZcodeExecutable = dependencies.resolveZcodeExecutable ?? resolveZcodeExecutable;
    this.zcodeBuiltinProviderEnv = dependencies.zcodeBuiltinProviderEnv
      ?? ((executablePath) => zcodeBuiltinProviderEnv(executablePath));
  }

  async getSupportedModels(): Promise<ProviderModelsDefinition> {
    const personal = await this.readPersonalRules();
    const builtin = await this.readBuiltinCatalog();

    const options: ProviderModelOption[] = [];
    for (const option of [...personal.options, ...builtin.options]) {
      appendOptionUnique(options, option);
    }

    // Personal default first; otherwise the first builtin option ("内置首个");
    // otherwise the first merged option. Each candidate is checked in priority
    // order against the merged values (not by scanning OPTIONS, whose
    // personal-first order would shadow the builtin candidate), so the
    // composer always gets a default that actually exists.
    const mergedValues = new Set(options.map((option) => option.value));
    const defaultCandidateValues = [
      personal.defaultSelectionValue,
      builtin.options[0]?.value ?? null,
      options[0]?.value ?? null,
    ];
    const defaultOption = defaultCandidateValues.find(
      (candidateValue) => candidateValue !== null && mergedValues.has(candidateValue),
    );

    return {
      OPTIONS: options,
      DEFAULT: defaultOption ?? options[0]?.value ?? ZCODE_FALLBACK_BUILTIN_MODELS[0].value,
    };
  }

  /**
   * Returns the catalog default.
   *
   * ZCode has no per-session active-model channel to read: the runtime neither
   * records nor exposes which model a given session last ran with. The app's
   * own session rows (recorded by the Providers service on every turn) already
   * outrank this value in `resolveSessionModel`, so every lookup — with or
   * without a session id — is the catalog default.
   */
  async getCurrentActiveModel(sessionId?: string): Promise<ProviderCurrentActiveModel> {
    void sessionId;
    return buildDefaultProviderCurrentActiveModel(await this.getSupportedModels());
  }

  private async readPersonalRules(): Promise<{
    options: ProviderModelOption[];
    defaultSelectionValue: string | null;
  }> {
    const rulesPath = path.join(dvaZcodeHome(), 'v2', 'provider_config.json');
    return readRuleCatalogFile(rulesPath);
  }

  private async readBuiltinCatalog(): Promise<{
    options: ProviderModelOption[];
    defaultSelectionValue: string | null;
  }> {
    const executable = this.resolveZcodeExecutable();
    const catalog = executable.available
      ? await this.readAdjacentBuiltinCatalog(executable.executablePath)
      : { options: [], defaultSelectionValue: null };

    return catalog.options.length > 0 ? catalog : {
      options: ZCODE_FALLBACK_BUILTIN_MODELS,
      defaultSelectionValue: null,
    };
  }

  private async readAdjacentBuiltinCatalog(executablePath: string): Promise<{
    options: ProviderModelOption[];
    defaultSelectionValue: string | null;
  }> {
    // Task 1's derivation contract: the only entry this environment ever
    // carries is the builtin config path ({} when there is none), so the
    // single value is the path.
    const builtinEnv = this.zcodeBuiltinProviderEnv(executablePath);
    const builtinConfigPath = Object.values(builtinEnv).at(0) ?? null;

    return readRuleCatalogFile(builtinConfigPath);
  }
}
