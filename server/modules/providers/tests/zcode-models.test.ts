import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { ZcodeProviderModels } from '@/modules/providers/list/zcode/zcode-models.provider.js';
import type { ProviderRuntimeAvailability } from '@/shared/types.js';

/**
 * Bundled-runtime fact the models facet consumes: a bundled executable with an
 * adjacent config directory. The injected `zcodeBuiltinProviderEnv` decides
 * which file (if any) that derivation hands back.
 */
const BUNDLED_EXECUTABLE: ProviderRuntimeAvailability = {
  available: true,
  source: 'bundled',
  executablePath: '/tmp/fake-zcode-bundle/glm/zcode.cjs',
  ignoredConfiguredPath: null,
};

const UNAVAILABLE_EXECUTABLE: ProviderRuntimeAvailability = {
  available: false,
  reason: 'missing-engine',
  platformPackage: null,
  detail: 'ZCode is not installed.',
};

/** Spike-verified personal rules shape (spec 事实 4): v2/provider_config.json. */
const PERSONAL_RULES = {
  schemaVersion: 1,
  config: {
    providerConfigRules: {
      providerRules: [
        {
          providerId: 'custom:my-relay',
          providerName: 'My Relay',
          config: {
            group: 'custom',
            access: { type: 'api-key' },
            api: { type: 'openai-chat-completions', baseUrl: 'https://relay.example/v4' },
            personalModelIds: ['glm-5.3-relay', 'kimi-k2.5'],
          },
        },
        {
          providerId: 'custom:other-relay',
          providerName: 'Other Relay',
          config: { personalModelIds: ['glm-5.3-relay'] },
        },
      ],
    },
    modelConfigRules: {},
    defaultModelSelection: { providerId: 'custom:my-relay', modelId: 'kimi-k2.5' },
  },
};

/** Small builtin fixture mirroring the real zcode-builtin.json providerRules shape. */
const BUILTIN_RULES = {
  schemaVersion: 1,
  config: {
    providerConfigRules: {
      templateRules: [
        {
          templateId: 'zai-api',
          templateNameMap: { 'zh-CN': 'Z.ai Coding Plan', 'en-US': 'Z.ai Coding Plan' },
          config: { builtinModelIds: ['GLM-5.3'] },
        },
      ],
      providerRules: [
        {
          providerId: 'account:zai-individual-coding-plan',
          providerName: 'Z.AI Individual Coding Plan',
          config: { builtinModelIds: ['GLM-5.3', 'GLM-5.3-Flash'] },
        },
        {
          providerId: 'account:bigmodel-individual-coding-plan',
          providerName: 'BigModel Individual Coding Plan',
          config: { builtinModelIds: ['GLM-5.3'] },
        },
      ],
    },
  },
};

type ModelsFixture = {
  models: ZcodeProviderModels;
  cleanup: () => Promise<void>;
};

/**
 * Writes the two rule sources into temp files and injects the Task 1 resolver
 * facts around them, so catalog reads never touch the real ~/.zcode or the
 * real app bundle. `builtin: null` simulates a standalone CLI install whose
 * adjacent config file does not exist (empty builtin env).
 */
const buildModels = async (options: {
  personal?: unknown | null;
  builtin?: unknown | null;
  executable?: ProviderRuntimeAvailability;
}): Promise<ModelsFixture> => {
  const tempHome = await fs.mkdtemp(path.join(os.tmpdir(), 'zcode-models-'));
  process.env.DVA_ZCODE_HOME = tempHome;

  if (options.personal) {
    await fs.mkdir(path.join(tempHome, 'v2'), { recursive: true });
    await fs.writeFile(
      path.join(tempHome, 'v2', 'provider_config.json'),
      JSON.stringify(options.personal, null, 2),
      'utf8',
    );
  }

  let builtinConfigPath: string | null = null;
  if (options.builtin) {
    const builtinFile = path.join(tempHome, 'zcode-builtin.json');
    if (typeof options.builtin === 'string') {
      await fs.writeFile(builtinFile, options.builtin, 'utf8');
    } else {
      await fs.writeFile(builtinFile, JSON.stringify(options.builtin, null, 2), 'utf8');
    }
    builtinConfigPath = builtinFile;
  }

  const executable = options.executable ?? BUNDLED_EXECUTABLE;

  return {
    models: new ZcodeProviderModels({
      resolveZcodeExecutable: () => executable,
      zcodeBuiltinProviderEnv: (): Record<string, string> => (
        builtinConfigPath ? { ZCODE_BUILTIN_PROVIDER_CONFIG_FILE: builtinConfigPath } : {}
      ),
    }),
    cleanup: async () => {
      delete process.env.DVA_ZCODE_HOME;
      await fs.rm(tempHome, { recursive: true, force: true });
    },
  };
};

test('zcode models merges personal rules first, builtin after, with native option values', async () => {
  const fixture = await buildModels({ personal: PERSONAL_RULES, builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();

    const personalIndex = catalog.OPTIONS.findIndex(
      (option) => option.value === 'custom:my-relay/kimi-k2.5',
    );
    const builtinIndex = catalog.OPTIONS.findIndex(
      (option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3',
    );

    assert.ok(personalIndex >= 0, 'personal model missing from OPTIONS');
    assert.ok(builtinIndex > personalIndex, 'builtin options must come after personal options');

    const personalOption = catalog.OPTIONS[personalIndex];
    assert.match(personalOption.label, /My Relay/, 'personal label must carry providerName');
    assert.match(personalOption.label, /kimi-k2\.5/, 'personal label must carry the model id');
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models dedupes by option value with personal priority', async () => {
  const personalWithOverlap = {
    ...PERSONAL_RULES,
    config: {
      ...PERSONAL_RULES.config,
      providerConfigRules: {
        providerRules: [
          {
            providerId: 'account:zai-individual-coding-plan',
            providerName: 'My Personal Z.AI',
            config: { personalModelIds: ['GLM-5.3'] },
          },
        ],
      },
    },
  };
  const fixture = await buildModels({ personal: personalWithOverlap, builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();

    const matches = catalog.OPTIONS.filter(
      (option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3',
    );
    assert.equal(matches.length, 1, 'the same provider/model value must appear once');
    assert.match(matches[0].label, /My Personal Z\.AI/, 'personal entry must win the dedupe');
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models uses the personal defaultModelSelection as DEFAULT', async () => {
  const fixture = await buildModels({ personal: PERSONAL_RULES, builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();
    assert.equal(catalog.DEFAULT, 'custom:my-relay/kimi-k2.5');
    assert.ok(
      catalog.OPTIONS.some((option) => option.value === catalog.DEFAULT),
      'DEFAULT must be one of OPTIONS',
    );
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models falls back to the first builtin option when personal rules carry no default', async () => {
  const personalWithoutDefault = {
    ...PERSONAL_RULES,
    config: {
      ...PERSONAL_RULES.config,
    },
  };
  delete (personalWithoutDefault.config as Record<string, unknown>).defaultModelSelection;

  const fixture = await buildModels({ personal: personalWithoutDefault, builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();
    assert.equal(catalog.DEFAULT, 'account:zai-individual-coding-plan/GLM-5.3');
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models falls back to the hardcoded GLM catalog when the builtin file is absent', async () => {
  const fixture = await buildModels({ personal: null, builtin: null });
  try {
    const catalog = await fixture.models.getSupportedModels();

    assert.ok(catalog.OPTIONS.length > 0, 'fallback catalog must not be empty');
    assert.ok(
      catalog.OPTIONS.some((option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3'),
      'fallback must carry the transcribed GLM model',
    );
    assert.equal(catalog.DEFAULT, 'account:zai-individual-coding-plan/GLM-5.3');
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models falls back to the hardcoded GLM catalog when the builtin file is not valid JSON', async () => {
  const fixture = await buildModels({ personal: null, builtin: '{ not json' });
  try {
    const catalog = await fixture.models.getSupportedModels();
    assert.ok(
      catalog.OPTIONS.some((option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3'),
    );
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models falls back to the hardcoded GLM catalog when the builtin shape is unrecognized', async () => {
  const fixture = await buildModels({ personal: null, builtin: { somethingElse: true } });
  try {
    const catalog = await fixture.models.getSupportedModels();
    assert.ok(
      catalog.OPTIONS.some((option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3'),
    );
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models tolerates an unparsable personal rules file', async () => {
  const fixture = await buildModels({ personal: '{ not json', builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();

    assert.ok(
      catalog.OPTIONS.some(
        (option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3',
      ),
      'builtin options must survive a broken personal file',
    );
    assert.ok(
      !catalog.OPTIONS.some((option) => option.value.startsWith('custom:')),
      'no personal options may leak from an unparsable file',
    );
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models still serves the fallback catalog when no ZCode runtime resolves', async () => {
  const fixture = await buildModels({ personal: null, builtin: null, executable: UNAVAILABLE_EXECUTABLE });
  try {
    const catalog = await fixture.models.getSupportedModels();
    assert.ok(catalog.OPTIONS.length > 0);
    assert.ok(
      catalog.OPTIONS.some((option) => option.value === 'account:zai-individual-coding-plan/GLM-5.3'),
    );
  } finally {
    await fixture.cleanup();
  }
});

test('zcode models getCurrentActiveModel returns the catalog default with no per-session channel', async () => {
  const fixture = await buildModels({ personal: PERSONAL_RULES, builtin: BUILTIN_RULES });
  try {
    const catalog = await fixture.models.getSupportedModels();
    const active = await fixture.models.getCurrentActiveModel('session-123');
    assert.deepEqual(active, { model: catalog.DEFAULT });
  } finally {
    await fixture.cleanup();
  }
});
