/**
 * DevAnyWhere Codex config.toml integration.
 *
 * Native port of the Codex section of the retired install-time patch layer
 * (desktop/lib/providerpatch.js RESOLVER_SOURCE). Unlike Claude, Codex keeps
 * its auth/model truth in ~/.codex/config.toml: cc-switch projects API keys
 * into a provider-scoped `experimental_bearer_token` (or an `env_key` pointing
 * at an environment variable), and third-party model catalogs live in
 * `model_catalog_json`. The upstream UI only reads auth.json / a hardcoded
 * model list, so these helpers supply the config.toml fallback.
 *
 * Every helper is synchronous (matching the patch-layer resolver, which ran
 * inside sync spawn paths) and never throws: any filesystem/parse failure
 * returns the safe default (null) so the caller falls back to upstream
 * behavior. `DVA_CODEX_HOME` overrides the Codex home directory (used by
 * tests).
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

import type { ModelSourceRecord, ProviderModelsDefinition } from '@/shared/types.js';

/** Codex home directory; DVA_CODEX_HOME exists so tests never touch the real one. */
function dvaCodexHome(): string {
  return process.env.DVA_CODEX_HOME || path.join(os.homedir(), '.codex');
}

/** Raw config.toml text, or null when unreadable/missing. */
function dvaReadCodexConfig(): string | null {
  try {
    return fs.readFileSync(path.join(dvaCodexHome(), 'config.toml'), 'utf8');
  } catch {
    return null;
  }
}

/**
 * Reads a top-level scalar `key = "value"` from TOML text.
 *
 * Deliberately regex-based instead of a TOML parser: user-edited config.toml
 * files (cc-switch output, hand edits) can be invalid as a whole while the
 * keys we need are still readable line-by-line. Keys are internal constants,
 * so interpolating into the RegExp is safe.
 */
function dvaTomlScalar(cfg: string, key: string): string | null {
  const m = cfg.match(new RegExp('^' + key + '\\s*=\\s*"([^"]+)"\\s*$', 'm'));
  return m ? m[1] : null;
}

/** Names of all `[model_providers.<name>]` tables declared in config.toml. */
function dvaCodexProviderNames(cfg: string): string[] {
  return [...cfg.matchAll(/^\[model_providers\.([^\]]+)\]\s*$/gm)].map((x) => x[1]);
}

/** One entry of a user-curated `model_catalog_json` catalog file. */
type CodexCatalogReasoningLevel = { effort: string };

type CodexCatalogModel = {
  slug?: string;
  visibility?: string;
  supported_in_api?: boolean;
  priority?: number;
  display_name?: string;
  supported_reasoning_levels?: CodexCatalogReasoningLevel[];
  default_reasoning_level?: string;
};

/** Auth status derived from config.toml; shape matches CodexCredentialsStatus. */
type CodexConfigAuth = {
  authenticated: boolean;
  email: string;
  method: string;
};

/**
 * config.toml fallback for Codex authentication. Consumed by the Providers
 * module (codex-auth.provider.ts), which otherwise only trusts auth.json and
 * would permanently report "not configured" for cc-switch/third-party users.
 *
 * Scans every `[model_providers.*]` table: a non-empty
 * `experimental_bearer_token` authenticates directly; an `env_key` table
 * authenticates when the referenced environment variable is set.
 */
export function dvaCodexConfigAuth(): CodexConfigAuth | null {
  try {
    const cfg = fs.readFileSync(path.join(dvaCodexHome(), 'config.toml'), 'utf8');
    const blocks = cfg.match(/\[model_providers\.[^\]]+\][\s\S]*?(?=\n\[|$)/g) || [];
    for (const block of blocks) {
      if (/experimental_bearer_token\s*=\s*"[^"]+"/.test(block)) {
        return { authenticated: true, email: 'API Key Auth', method: 'config.toml' };
      }
      const envKey = block.match(/env_key\s*=\s*"([^"]+)"/);
      if (envKey && process.env[envKey[1]]) {
        return { authenticated: true, email: 'API Key Auth', method: 'env_key' };
      }
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Resolves which config.toml provider actually serves a model. Consumed by
 * the Providers module (codex-runtime.provider.js `--config model_provider`
 * injection, and dvaCodexModelsFromConfig labels below).
 *
 * Precedence: profile files (~/.codex/<name>.config.toml, the `codex -p`
 * mechanism) > name-containment heuristic (deepseek-v4-pro→deepseek,
 * MiniMax-M3→minimax) > top-level default provider. The top-level pair is NOT
 * treated as decisive: the /model picker writes `model` without `provider`,
 * leaving stale mismatched pairs behind (2026-08-17: MiniMax-M3 got sent to
 * the deepseek endpoint → 400), so heuristic/profile evidence must win.
 */
export function dvaCodexProviderForModel(model: string | null | undefined): string | null {
  if (!model) {
    return null;
  }
  const cfg = dvaReadCodexConfig();
  if (!cfg) {
    return null;
  }
  const defProvider = dvaTomlScalar(cfg, 'model_provider');
  try {
    for (const f of fs.readdirSync(dvaCodexHome())) {
      if (!f.endsWith('.config.toml')) {
        continue;
      }
      try {
        const p = fs.readFileSync(path.join(dvaCodexHome(), f), 'utf8');
        if (dvaTomlScalar(p, 'model') === model) {
          const prov = dvaTomlScalar(p, 'model_provider');
          if (prov) {
            return prov;
          }
        }
      } catch {
        // A single corrupt profile file is skipped, not fatal.
      }
    }
  } catch {
    // Unreadable home directory → fall through to the heuristic.
  }
  const lower = model.toLowerCase();
  const hit = dvaCodexProviderNames(cfg).find((n) => lower.includes(n.toLowerCase()));
  return hit || defProvider || null;
}

/**
 * User-visible note when a stale top-level model/model_provider pair was
 * corrected. Consumed by the Providers module (codex-runtime.provider.js),
 * which console.warns it before spawning.
 *
 * Only fires when the requested model IS the config's top-level model while
 * heuristic evidence points at a different provider; normal cross-provider
 * picks and evidence-free fallbacks stay silent.
 */
export function dvaCodexCoherenceNote(model: string | null | undefined): string | null {
  if (!model) {
    return null;
  }
  const cfg = dvaReadCodexConfig();
  if (!cfg) {
    return null;
  }
  if (model !== dvaTomlScalar(cfg, 'model')) {
    return null;
  }
  const defProvider = dvaTomlScalar(cfg, 'model_provider');
  const lower = model.toLowerCase();
  const hit = dvaCodexProviderNames(cfg).find((n) => lower.includes(n.toLowerCase()));
  if (!hit || hit === defProvider) {
    return null;
  }
  return model + ' 在 config.toml 里绑定的 provider 是 ' + defProvider + '，与模型归属不符——本次会话已自动改用 ' + hit + '（请检查 ~/.codex/config.toml 的 model_provider）';
}

/**
 * Builds the registry-branch provider table the codex runtime feeds the SDK as
 * `options.config` (flattened into `-c key=value` argv).
 *
 * Consumed by the Providers module (codex-runtime.provider.js registry branch).
 * `wire_api` comes from the source row: codex 0.166.0 refuses `chat` at config
 * load (measured, e2e-leg-report §3.2), so a source registered for a
 * Responses-API relay must carry `responses`; anything unusable collapses to
 * the legacy `chat` default. Returns null when the source has no OpenAI base
 * URL (a key must never be sent to the vendor default endpoint).
 */
export function dvaCodexSourceProviderConfig(
  source: ModelSourceRecord,
  envKey: string,
): { model_provider: string; model_providers: Record<string, Record<string, string>> } | null {
  if (!source?.openaiBaseUrl) {
    return null;
  }
  const providerId = `dva_src_${source.id}`;
  return {
    model_provider: providerId,
    model_providers: {
      [providerId]: {
        name: source.label,
        base_url: source.openaiBaseUrl,
        env_key: envKey,
        wire_api: source.openaiWireApi === 'responses' ? 'responses' : 'chat',
      },
    },
  };
}

/**
 * Codex model catalog from config.toml. Consumed by the Providers module
 * (codex-models.provider.ts getSupportedModels); returns null so the caller
 * falls back to the hardcoded list when no config.toml exists.
 *
 * Prefers `model_catalog_json` (user-curated catalog, `~` expanded), sorted
 * by priority and filtered to visibility=list / supported_in_api≠false; the
 * top-level `model` is pinned first as a fallback. Option labels carry the
 * resolved model→provider pairing (`slug · provider`).
 */
export function dvaCodexModelsFromConfig(): ProviderModelsDefinition | null {
  const cfg = dvaReadCodexConfig();
  if (!cfg) {
    return null;
  }
  const topModel = dvaTomlScalar(cfg, 'model');
  const options: ProviderModelsDefinition['OPTIONS'] = [];
  const seen = new Set<string>();
  const effortOf = (levels: CodexCatalogReasoningLevel[] | null | undefined, def: string | null | undefined) => ({
    default: def || 'high',
    values: (Array.isArray(levels) && levels.length ? levels : [{ effort: 'low' }, { effort: 'medium' }, { effort: 'high' }, { effort: 'max' }]).map((l) => ({ value: l.effort })),
  });
  const catRaw = dvaTomlScalar(cfg, 'model_catalog_json');
  if (catRaw) {
    const catPath = catRaw.startsWith('~/') ? path.join(os.homedir(), catRaw.slice(2)) : catRaw;
    try {
      const catalog = JSON.parse(fs.readFileSync(catPath, 'utf8')) as { models?: unknown };
      const rawModels = Array.isArray(catalog.models) ? catalog.models : [];
      const list = (rawModels as (CodexCatalogModel | null | undefined)[])
        .filter((m): m is CodexCatalogModel & { slug: string } => Boolean(m && m.slug && m.visibility === 'list' && m.supported_in_api !== false))
        .sort((a, b) => (a.priority ?? 999) - (b.priority ?? 999));
      for (const m of list) {
        if (seen.has(m.slug)) {
          continue;
        }
        seen.add(m.slug);
        const prov = dvaCodexProviderForModel(m.slug);
        options.push({
          value: m.slug,
          label: prov ? m.slug + ' · ' + prov : m.slug,
          description: m.display_name || '',
          effort: effortOf(m.supported_reasoning_levels, m.default_reasoning_level),
        });
      }
    } catch {
      // Catalog unreadable/corrupt → fall through to the top-level model.
    }
  }
  if (topModel && !seen.has(topModel)) {
    const prov = dvaCodexProviderForModel(topModel);
    options.unshift({
      value: topModel,
      label: prov ? topModel + ' · ' + prov : topModel,
      description: 'codex config.toml',
      effort: effortOf(null, null),
    });
  }
  if (!options.length) {
    return null;
  }
  return { OPTIONS: options, DEFAULT: topModel || options[0].value };
}
