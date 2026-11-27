import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  KimiProviderModels,
  parseKimiNativeCatalog,
} from '@/modules/providers/list/kimi/kimi-models.provider.js';
import type { ProviderModelOption } from '@/shared/types.js';

/**
 * Real-world shape of `$KIMI_CODE_HOME/config.toml` (【实测】 the developer
 * machine's file, secrets stripped): top-level `default_model`, `[providers.*]`
 * tables with quoted keys for dotted names, nested sub-tables such as
 * `[providers."x".oauth]`, and `[models."<provider>/<model>"]` alias tables.
 */
const KIMI_CONFIG_TOML = `
default_permission_mode = "auto"
default_model = "zcode-start-plan/GLM-5.3-Flash"

[thinking]
enabled = true

[providers.codex-deepseek]
type = "openai_responses"
base_url = "https://api.deepseek.com"
api_key = "sk-redacted"

[providers."managed:kimi-code"]
base_url = "https://api.kimi.com/coding/v1"
type = "kimi"

[providers."managed:kimi-code".oauth]
storage = "file"
key = "oauth/kimi-code"

[providers.zcode-start-plan]
type = "anthropic"
base_url = "http://127.0.0.1:7799/start-plan"

[models."codex-deepseek/deepseek-flash"]
provider = "codex-deepseek"
model = "deepseek-flash"
display_name = "DeepSeek-Flash (Codex Responses)"
capabilities = [ "thinking", "tool_use" ]

[models."zcode-start-plan/GLM-5.3-Flash"]
provider = "zcode-start-plan"
model = "GLM-5.3-Flash"
display_name = "GLM-5.3-Flash · BigModel Personal"

[models."gpt-4.1"]
provider = "zcode-start-plan"
model = "gpt-4.1"
`;

const registryOption = (value: string, sourceLabel: string): ProviderModelOption => ({
  // Mirrors the real modelsForProvider output shape: `${model} · ${record.label}`.
  value,
  label: `${value} · ${sourceLabel}`,
  description: '来源注入',
});

type RegistryStub = {
  modelsForProvider(provider: 'claude' | 'codex' | 'opencode'): ProviderModelOption[];
};

const registryStub = (claude: ProviderModelOption[] = [], codex: ProviderModelOption[] = []): RegistryStub => ({
  modelsForProvider: (provider) => (provider === 'claude' ? claude : provider === 'codex' ? codex : []),
});

// --------------------------- parseKimiNativeCatalog ---------------------------

test('parseKimiNativeCatalog lists native models with kimi display names and the provider endpoint host', () => {
  const options = parseKimiNativeCatalog(KIMI_CONFIG_TOML);
  assert.deepEqual(options, [
    {
      value: 'codex-deepseek/deepseek-flash',
      label: 'DeepSeek-Flash (Codex Responses)',
      description: 'api.deepseek.com',
    },
    {
      value: 'zcode-start-plan/GLM-5.3-Flash',
      label: 'GLM-5.3-Flash · BigModel Personal',
      description: '127.0.0.1:7799',
    },
    {
      value: 'gpt-4.1',
      label: 'gpt-4.1',
      description: '127.0.0.1:7799',
    },
  ] satisfies ProviderModelOption[]);
});

test('parseKimiNativeCatalog keeps the alias as the value even when it carries dots inside quotes', () => {
  const options = parseKimiNativeCatalog(`
[providers.deep]
base_url = "https://api.example.com"

[models."gpt-4.1"]
provider = "deep"
`);
  assert.equal(options.length, 1);
  assert.equal(options[0]?.value, 'gpt-4.1');
});

test('parseKimiNativeCatalog never throws and yields nothing on dirty input', () => {
  assert.deepEqual(parseKimiNativeCatalog(''), []);
  assert.deepEqual(parseKimiNativeCatalog('not toml {{{ [broken'), []);
  assert.deepEqual(parseKimiNativeCatalog('[models."orphan"\nprovider = "ghost"'), []);
});

test('parseKimiNativeCatalog skips a model whose referenced provider is missing entirely from the file', () => {
  const options = parseKimiNativeCatalog(`
[models."ghost/model"]
provider = "ghost"
display_name = "Ghost"
`);
  // An alias with no resolvable provider cannot be validated; v1 drops it
  // rather than showing a model kimi may not be able to route.
  assert.deepEqual(options, []);
});

test('parseKimiNativeCatalog dedupes repeated aliases keeping the first entry', () => {
  const options = parseKimiNativeCatalog(`
[providers.deep]
base_url = "https://first.example.com"

[models."deep/model"]
provider = "deep"
display_name = "First"

[models."deep/model"]
provider = "deep"
display_name = "Second"
`);
  assert.equal(options.length, 1);
  assert.equal(options[0]?.label, 'First');
});

// --------------------------- getSupportedModels composition ---------------------------

test('registry source options lead the catalog ahead of the native entries, deduped in favor of the registry', async () => {
  const models = new KimiProviderModels({
    env: {},
    homedir: () => '/nonexistent-kimi-home',
    registry: registryStub(
      [registryOption('GLM-5', '我的中转')],
      [registryOption('deepseek-v4', 'DeepSeek 中转')],
    ),
  });

  const definition = await models.getSupportedModels();
  assert.deepEqual(definition.OPTIONS, [
    { value: 'GLM-5', label: 'GLM-5 · 我的中转', description: '来源注入' },
    { value: 'deepseek-v4', label: 'deepseek-v4 · DeepSeek 中转', description: '来源注入' },
  ]);
  // No kimi config on disk and no default_model: the first (registry) option stands in.
  assert.equal(definition.DEFAULT, 'GLM-5');
});

test('the native catalog joins after the registry options and kimi default_model wins as DEFAULT', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-models-test-'));
  try {
    await mkdir(kimiHome, { recursive: true });
    await writeFile(path.join(kimiHome, 'config.toml'), KIMI_CONFIG_TOML, 'utf8');

    const models = new KimiProviderModels({
      env: { KIMI_CODE_HOME: kimiHome },
      registry: registryStub([registryOption('GLM-5', '我的中转')]),
    });

    const definition = await models.getSupportedModels();
    assert.deepEqual(
      definition.OPTIONS.map((option) => option.value),
      [
        'GLM-5',
        'codex-deepseek/deepseek-flash',
        'zcode-start-plan/GLM-5.3-Flash',
        'gpt-4.1',
      ],
    );
    assert.equal(definition.DEFAULT, 'zcode-start-plan/GLM-5.3-Flash');
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('a registry model with the same value as a native alias keeps the registry entry only', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-models-test-'));
  try {
    await writeFile(path.join(kimiHome, 'config.toml'), `
[providers.deep]
base_url = "https://api.example.com"

[models."shared-model"]
provider = "deep"
display_name = "Native Shared"
`, 'utf8');

    const models = new KimiProviderModels({
      env: { KIMI_CODE_HOME: kimiHome },
      registry: registryStub([registryOption('shared-model', '我的中转')]),
    });

    const definition = await models.getSupportedModels();
    assert.deepEqual(definition.OPTIONS, [
      { value: 'shared-model', label: 'shared-model · 我的中转', description: '来源注入' },
    ]);
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('with neither a registry source nor a native catalog the catalog is empty', async () => {
  const models = new KimiProviderModels({
    env: {},
    homedir: () => '/nonexistent-kimi-home',
    registry: registryStub(),
  });

  assert.deepEqual(await models.getSupportedModels(), { OPTIONS: [], DEFAULT: '' });
});

test('a throwing registry degrades to the native catalog alone', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-models-test-'));
  try {
    await writeFile(path.join(kimiHome, 'config.toml'), KIMI_CONFIG_TOML, 'utf8');
    const models = new KimiProviderModels({
      env: { KIMI_CODE_HOME: kimiHome },
      registry: {
        modelsForProvider: () => {
          throw new Error('db gone');
        },
      },
    });

    const definition = await models.getSupportedModels();
    assert.ok(definition.OPTIONS.length === 3, 'the three native models survive the registry failure');
    assert.equal(definition.DEFAULT, 'zcode-start-plan/GLM-5.3-Flash');
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

// --------------------------- getCurrentActiveModel ---------------------------

test('getCurrentActiveModel reads the kimi default_model from config.toml', async () => {
  const kimiHome = await mkdtemp(path.join(os.tmpdir(), 'kimi-models-test-'));
  try {
    await writeFile(path.join(kimiHome, 'config.toml'), KIMI_CONFIG_TOML, 'utf8');
    const models = new KimiProviderModels({ env: { KIMI_CODE_HOME: kimiHome }, registry: registryStub() });

    assert.deepEqual(await models.getCurrentActiveModel(), { model: 'zcode-start-plan/GLM-5.3-Flash' });
  } finally {
    await rm(kimiHome, { recursive: true, force: true });
  }
});

test('getCurrentActiveModel falls back to the catalog default when no kimi config exists', async () => {
  const models = new KimiProviderModels({
    env: {},
    homedir: () => '/nonexistent-kimi-home',
    registry: registryStub([registryOption('GLM-5', '我的中转')]),
  });

  assert.deepEqual(await models.getCurrentActiveModel(), { model: 'GLM-5' });
});
