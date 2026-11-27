import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import { dvaSourceRegistryService } from '@/modules/dva/index.js';
import type { DvaSourceRegistryService } from '@/modules/dva/index.js';
import type { IProviderModels } from '@/shared/interfaces.js';
import type {
  ProviderCurrentActiveModel,
  ProviderModelOption,
  ProviderModelsDefinition,
} from '@/shared/types.js';
import {
  buildDefaultProviderCurrentActiveModel,
  readOptionalString,
  readUrlHost,
} from '@/shared/utils.js';

/**
 * Kimi Code model catalog: model_sources registry entries (injected
 * `KIMI_MODEL_*` sources, both families) lead, the user's native kimi
 * `config.toml` third-party models follow read-only (design decision 3), and
 * neither present means an empty catalog — kimi has no hardcoded model list,
 * its default model is whatever the CLI itself picks (`default_model`).
 *
 * Consumers: `providerRegistry` (the models facet of `KimiProvider`), reached
 * through `providerModelsService.getProviderModels` by the model picker and the
 * session model resolution chain.
 */

/** One parsed `[providers.<name>]` table; only what the catalog needs is kept. */
type KimiConfigProvider = {
  type: string | null;
  baseUrl: string | null;
};

/** One parsed `[models."<alias>"]` entry before it is joined with its provider. */
type KimiConfigModel = {
  alias: string;
  provider: string | null;
  displayName: string | null;
};

type SectionTarget =
  | { kind: 'provider'; name: string }
  | { kind: 'model'; entry: KimiConfigModel }
  | { kind: 'other' };

const QUOTED_SEGMENT = /^"((?:[^"\\]|\\.)*)"/;

/** TOML basic-string unescape for the escapes that can appear in these keys/values. */
function unquoteToml(value: string): string {
  return value.replace(/\\(["\\])/g, '$1');
}

/**
 * Reads one quoted-or-bare key segment after a table prefix. Returns null when
 * the segment cannot be read; a non-empty `rest` means a sub-table
 * (`[providers."x".oauth]`), which is deliberately not a provider/model table.
 */
function readTableSegment(rest: string): { name: string; rest: string } | null {
  const quoted = rest.match(QUOTED_SEGMENT);
  if (quoted) {
    return { name: unquoteToml(quoted[1]), rest: rest.slice(quoted[0].length) };
  }
  const bare = rest.match(/^[^.\]]+/);
  if (bare) {
    return { name: bare[0].trim(), rest: rest.slice(bare[0].length) };
  }
  return null;
}

const TABLE_HEADER = /^\[([^\]]+)\]$/;
const STRING_PAIR = /^([A-Za-z0-9_-]+)\s*=\s*"((?:[^"\\]|\\.)*)"\s*(?:#.*)?$/;

/**
 * Parses the `[providers.*]` + `[models."<alias>"]` tables out of kimi's
 * `config.toml` text into read-only model options.
 *
 * Deliberately regex-based line reading instead of a TOML parser (the
 * `dvaReadCodexConfig` tolerance style): the user hand-edits this file and it
 * may be invalid as a whole while the entries we need are still readable — any
 * malformed line is skipped, never thrown. Values: the alias (what kimi itself
 * addresses the model by, e.g. `provider/model`) is the option value; the
 * human `display_name` leads the label; the referenced provider's endpoint
 * host fills the description so entries from different relays tell themselves
 * apart. Aliases repeated later in the file lose to the first entry, and a
 * model whose referenced provider is not declared is dropped — it cannot be
 * validated, and kimi could not route it either.
 */
export function parseKimiNativeCatalog(configTomlText: string): ProviderModelOption[] {
  const providers = new Map<string, KimiConfigProvider>();
  const models: KimiConfigModel[] = [];
  let current: SectionTarget = { kind: 'other' };

  for (const rawLine of configTomlText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (line.length === 0) {
      continue;
    }
    const header = line.match(TABLE_HEADER);
    if (header) {
      const inner = header[1].trim();
      const providerRest = inner.match(/^providers\.(.+)$/);
      const modelRest = !providerRest ? inner.match(/^models\.(.+)$/) : null;
      const tableRest = providerRest ?? modelRest;
      if (tableRest) {
        const segment = readTableSegment(tableRest[1]);
        if (segment && segment.rest.length === 0 && segment.name.length > 0) {
          if (providerRest) {
            providers.set(segment.name, { type: null, baseUrl: null });
            current = { kind: 'provider', name: segment.name };
          } else {
            const entry: KimiConfigModel = { alias: segment.name, provider: null, displayName: null };
            models.push(entry);
            current = { kind: 'model', entry };
          }
          continue;
        }
      }
      current = { kind: 'other' };
      continue;
    }

    const pair = line.match(STRING_PAIR);
    if (!pair) {
      continue;
    }
    const key = pair[1];
    const value = unquoteToml(pair[2]);
    if (current.kind === 'provider') {
      const provider = providers.get(current.name);
      if (provider && key === 'type') {
        provider.type = value;
      } else if (provider && key === 'base_url') {
        provider.baseUrl = value;
      }
    } else if (current.kind === 'model') {
      const model = current.entry;
      if (key === 'provider') {
        model.provider = value;
      } else if (model && key === 'display_name') {
        model.displayName = value;
      }
    }
  }

  const options: ProviderModelOption[] = [];
  const seen = new Set<string>();
  for (const model of models) {
    if (seen.has(model.alias)) {
      continue;
    }
    seen.add(model.alias);
    const provider = model.provider ? providers.get(model.provider) : undefined;
    if (!provider) {
      continue;
    }
    const host = provider.baseUrl ? readUrlHost(provider.baseUrl) : null;
    options.push({
      value: model.alias,
      label: model.displayName || model.alias,
      ...(host ? { description: host } : {}),
    });
  }
  return options;
}

/** Top-level `default_model` scalar; null when absent — the user's own kimi default. */
function readKimiDefaultModel(configTomlText: string): string | null {
  const match = configTomlText.match(/^default_model\s*=\s*"((?:[^"\\]|\\.)*)"\s*$/m);
  return match ? unquoteToml(match[1]) : null;
}

type KimiProviderModelsDependencies = {
  /** Env seam for the `KIMI_CODE_HOME` override (kimi's own override; tests point it at a temp home). */
  env?: NodeJS.ProcessEnv;
  homedir?: () => string;
  /** Registry service seam; tests inject a stub so no test touches the real model_sources table. */
  registry?: Pick<DvaSourceRegistryService, 'modelsForProvider'>;
};

/**
 * The Kimi models facet: registry sources lead, native config.toml entries
 * follow, both empty means an empty catalog. `getCurrentActiveModel` reads
 * kimi's top-level `default_model` (【实测】 the key exists in real
 * config.toml) and falls back to the catalog default.
 */
export class KimiProviderModels implements IProviderModels {
  private readonly env: NodeJS.ProcessEnv;
  private readonly homedir: () => string;
  private readonly registry: Pick<DvaSourceRegistryService, 'modelsForProvider'>;

  constructor(dependencies: KimiProviderModelsDependencies = {}) {
    this.env = dependencies.env ?? process.env;
    this.homedir = dependencies.homedir ?? os.homedir;
    this.registry = dependencies.registry ?? dvaSourceRegistryService;
  }

  async getSupportedModels(): Promise<ProviderModelsDefinition> {
    const configText = this.readConfigToml();
    const sourceOptions = this.registryOptions();
    const nativeOptions = parseKimiNativeCatalog(configText ?? '');
    if (sourceOptions.length === 0 && nativeOptions.length === 0) {
      return { OPTIONS: [], DEFAULT: '' };
    }
    // Same-value duplicates resolve in favor of the registry (登记簿优先, the
    // dvaModelsDefinition ruling): the injected source outranks a native alias.
    const sourceValues = new Set(sourceOptions.map((option) => option.value));
    const options = [...sourceOptions, ...nativeOptions.filter((option) => !sourceValues.has(option.value))];
    const defaultModel = configText ? readKimiDefaultModel(configText) : null;
    const values = new Set(options.map((option) => option.value));
    return {
      OPTIONS: options,
      DEFAULT: defaultModel && values.has(defaultModel) ? defaultModel : options[0].value,
    };
  }

  async getCurrentActiveModel(_sessionId?: string): Promise<ProviderCurrentActiveModel> {
    const configText = this.readConfigToml();
    const defaultModel = configText ? readKimiDefaultModel(configText) : null;
    if (defaultModel) {
      return { model: defaultModel };
    }
    return buildDefaultProviderCurrentActiveModel(await this.getSupportedModels());
  }

  /**
   * kimi serves both registry families (design decision 7); 'claude'/'codex'
   * are the service's existing projections of the anthropic/openai families.
   * Cross-family same-name duplicates dedupe anthropic-first, the same order
   * `resolveKimiSourceForModel` consults the families in.
   */
  private registryOptions(): ProviderModelOption[] {
    try {
      const options: ProviderModelOption[] = [];
      const seen = new Set<string>();
      for (const familyProvider of ['claude', 'codex'] as const) {
        for (const option of this.registry.modelsForProvider(familyProvider)) {
          if (seen.has(option.value)) {
            continue;
          }
          seen.add(option.value);
          options.push(option);
        }
      }
      return options;
    } catch {
      return [];
    }
  }

  /** Raw config.toml text, or null when unreadable/missing — never throws. */
  private readConfigToml(): string | null {
    try {
      return fs.readFileSync(this.resolveConfigPath(), 'utf8');
    } catch {
      return null;
    }
  }

  /** `$KIMI_CODE_HOME/config.toml`, else `~/.kimi-code/config.toml` (read-only; the NO list forbids writes). */
  private resolveConfigPath(): string {
    const override = readOptionalString(this.env.KIMI_CODE_HOME);
    const kimiHome = override ?? path.join(this.homedir(), '.kimi-code');
    return path.join(kimiHome, 'config.toml');
  }
}
