import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import type { ModelSourceRow } from '@/modules/database/index.js';
import {
  createDvaSourceRegistryService,
  dvaEnvForModel,
  dvaEnvForSession,
  dvaModelsDefinition,
  dvaOpenCodeModelsDefinition,
  setDvaSourceRegistryForTests,
} from '@/modules/dva/index.js';

// The resolver reads file paths from these env overrides (its runtime contract with the
// desktop manager and tests). Every test pins them to a fresh temp dir and restores them.
// codex 族（DVA_CODEX_HOME 侧）的测试在同目录 codex-config.test.ts，本文件只覆盖 claude 族。
const ENV_KEYS = ['DVA_PROVIDERS_JSON', 'DVA_CLAUDE_PROJECTS_DIR'] as const;

type EnvKey = (typeof ENV_KEYS)[number];

const withEnv = (overrides: Partial<Record<EnvKey, string>>, fn: () => void) => {
  const original: Partial<Record<EnvKey, string | undefined>> = {};
  for (const key of ENV_KEYS) {
    original[key] = process.env[key];
  }
  for (const key of ENV_KEYS) {
    const value = overrides[key];
    if (value === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = value;
    }
  }
  try {
    fn();
  } finally {
    for (const key of ENV_KEYS) {
      if (original[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = original[key];
      }
    }
  }
};

const makeTmpDir = (): string => fs.mkdtempSync(path.join(os.tmpdir(), 'dva-resolver-'));

const writeProvidersJson = (dir: string, content: object): string => {
  const file = path.join(dir, 'providers.json');
  fs.writeFileSync(file, JSON.stringify(content), { mode: 0o600 });
  return file;
};

const TRIPLE = {
  label: '我的中转',
  baseUrl: 'https://relay.example.com/v1',
  token: 'tok-secret',
  model: 'mimo-v2.5',
};

// Task 4 把来源登记簿接进了 dvaEnvForModel / dvaModelsDefinition（登记簿优先、三元组回落）。
// 经 setDvaSourceRegistryForTests 注入真实服务 over 桩 db，这些测试永不触碰真实
// model_sources 表；文件级安装的空登记簿 = "无登记命中"路径，既有三元组测试在其下
// 逐条对拍 main 行为（决策 6：已配置机器零动作）。
const REGISTRY_ROW: ModelSourceRow = {
  id: 7,
  label: '登记来源',
  anthropic_base_url: 'https://registry.example.com',
  openai_base_url: null,
  anthropic_models: JSON.stringify(['mimo-v2.5', 'MiniMax-M3']),
  openai_models: '[]',
  api_key: 'reg-secret',
  token_key: 'ANTHROPIC_API_KEY',
  openai_wire_api: 'chat',
  is_default_anthropic: 1,
  is_default_openai: 0,
  created_at: '2026-11-05 00:00:00',
  updated_at: '2026-11-05 00:00:00',
};

const stubRegistryDb = (rows: ModelSourceRow[]) => ({
  findSourceForModel: (family: 'anthropic' | 'openai', model: string) =>
    rows.find((row) => {
      const column = family === 'anthropic' ? row.anthropic_models : row.openai_models;
      return (JSON.parse(column) as string[]).includes(model);
    }) ?? null,
  listModelSources: () => rows,
});

const emptyRegistry = createDvaSourceRegistryService({
  findSourceForModel: () => null,
  listModelSources: () => [],
});

/** 安装给定登记行，返回恢复函数（恢复为空登记簿）。 */
const installRegistry = (rows: ModelSourceRow[]): (() => void) => {
  setDvaSourceRegistryForTests(createDvaSourceRegistryService(stubRegistryDb(rows)));
  return () => setDvaSourceRegistryForTests(emptyRegistry);
};

setDvaSourceRegistryForTests(emptyRegistry);

test('dvaEnvForModel returns {} when providers.json is missing', () => {
  const dir = makeTmpDir();
  withEnv({ DVA_PROVIDERS_JSON: path.join(dir, 'nonexistent.json') }, () => {
    assert.deepEqual(dvaEnvForModel('mimo-v2.5'), {});
  });
});

test('dvaEnvForModel returns {} for default and empty model', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, { triples: [TRIPLE] });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    assert.deepEqual(dvaEnvForModel('default'), {});
    assert.deepEqual(dvaEnvForModel(''), {});
    assert.deepEqual(dvaEnvForModel(null), {});
    assert.deepEqual(dvaEnvForModel(undefined), {});
  });
});

test('dvaEnvForModel injects the full triple env with default tokenKey and model fan-out', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, { triples: [TRIPLE] });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    assert.deepEqual(dvaEnvForModel('mimo-v2.5'), {
      ANTHROPIC_BASE_URL: 'https://relay.example.com/v1',
      ANTHROPIC_AUTH_TOKEN: 'tok-secret',
      ANTHROPIC_MODEL: 'mimo-v2.5',
      ANTHROPIC_SMALL_FAST_MODEL: 'mimo-v2.5',
      ANTHROPIC_DEFAULT_SONNET_MODEL: 'mimo-v2.5',
      ANTHROPIC_DEFAULT_OPUS_MODEL: 'mimo-v2.5',
      ANTHROPIC_DEFAULT_HAIKU_MODEL: 'mimo-v2.5',
      CLAUDE_CODE_SUBAGENT_MODEL: 'mimo-v2.5',
    });
  });
});

test('dvaEnvForModel honors tokenKey=ANTHROPIC_API_KEY', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, {
    triples: [{ ...TRIPLE, tokenKey: 'ANTHROPIC_API_KEY' }],
  });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    const env = dvaEnvForModel('mimo-v2.5');
    assert.equal(env.ANTHROPIC_API_KEY, 'tok-secret');
    assert.equal(env.ANTHROPIC_AUTH_TOKEN, undefined);
  });
});

test('dvaEnvForModel strips context-window hint suffixes on both sides when matching', () => {
  const dir = makeTmpDir();
  // Catalog values may carry a hint suffix (MiniMax-M3[1m]) while session records store the
  // bare API name; matching strips both sides but injection keeps the catalog's full name.
  const file = writeProvidersJson(dir, {
    triples: [{ ...TRIPLE, model: 'MiniMax-M3[1m]' }],
  });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    assert.equal(dvaEnvForModel('MiniMax-M3').ANTHROPIC_MODEL, 'MiniMax-M3[1m]');
    assert.equal(dvaEnvForModel('MiniMax-M3[1m]').ANTHROPIC_MODEL, 'MiniMax-M3[1m]');
    assert.deepEqual(dvaEnvForModel('other-model'), {});
  });
});

test('dvaEnvForSession returns {} and never touches ~/.claude when protectedAccess is not true', () => {
  const dir = makeTmpDir();
  const projectsDir = path.join(dir, 'projects');
  fs.mkdirSync(path.join(projectsDir, 'proj'), { recursive: true });
  fs.writeFileSync(
    path.join(projectsDir, 'proj', 'sess-1.jsonl'),
    '{"model":"mimo-v2.5"}\n',
  );
  for (const protectedAccess of [undefined, false]) {
    const file = writeProvidersJson(dir, { triples: [TRIPLE], protectedAccess });
    withEnv({ DVA_PROVIDERS_JSON: file, DVA_CLAUDE_PROJECTS_DIR: projectsDir }, () => {
      assert.deepEqual(dvaEnvForSession('sess-1'), {});
    });
  }
});

test('dvaEnvForSession resolves the session model from jsonl and ignores <synthetic> entries', () => {
  const dir = makeTmpDir();
  const projectsDir = path.join(dir, 'projects');
  fs.mkdirSync(path.join(projectsDir, 'proj'), { recursive: true });
  fs.writeFileSync(
    path.join(projectsDir, 'proj', 'sess-2.jsonl'),
    '{"model":"mimo-v2.5"}\n{"model":"<synthetic>"}\n',
  );
  const file = writeProvidersJson(dir, { triples: [TRIPLE], protectedAccess: true });
  withEnv({ DVA_PROVIDERS_JSON: file, DVA_CLAUDE_PROJECTS_DIR: projectsDir }, () => {
    const env = dvaEnvForSession('sess-2');
    assert.equal(env.ANTHROPIC_BASE_URL, TRIPLE.baseUrl);
    assert.equal(env.ANTHROPIC_MODEL, 'mimo-v2.5');
    assert.deepEqual(dvaEnvForSession('no-such-session'), {});
  });
});

test('dvaEnvForSession reads only the last 64KB of the session jsonl', () => {
  const dir = makeTmpDir();
  const projectsDir = path.join(dir, 'projects');
  fs.mkdirSync(path.join(projectsDir, 'proj'), { recursive: true });
  // An early model record falls outside the 64KB tail window once padding pushes it away;
  // the resolver must resolve the most recent real model instead.
  const padding = `{"text":"${'a'.repeat(70 * 1024)}"}\n`;
  fs.writeFileSync(
    path.join(projectsDir, 'proj', 'sess-3.jsonl'),
    `{"model":"old-model"}\n${padding}{"model":"new-model"}\n`,
  );
  const file = writeProvidersJson(dir, {
    triples: [
      { ...TRIPLE, model: 'old-model', baseUrl: 'https://old.example.com' },
      { ...TRIPLE, model: 'new-model', baseUrl: 'https://new.example.com' },
    ],
    protectedAccess: true,
  });
  withEnv({ DVA_PROVIDERS_JSON: file, DVA_CLAUDE_PROJECTS_DIR: projectsDir }, () => {
    assert.equal(dvaEnvForSession('sess-3').ANTHROPIC_BASE_URL, 'https://new.example.com');
  });
});

test('dvaModelsDefinition returns null without a providers file or modelled triples', () => {
  const dir = makeTmpDir();
  withEnv({ DVA_PROVIDERS_JSON: path.join(dir, 'nonexistent.json') }, () => {
    assert.equal(dvaModelsDefinition(), null);
  });
  const file = writeProvidersJson(dir, { triples: [{ label: 'x', baseUrl: 'https://a.b', token: 't' }] });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    assert.equal(dvaModelsDefinition(), null);
  });
});

test('dvaModelsDefinition maps triples with host suffix and effort, defaulting to the first', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, {
    triples: [
      TRIPLE,
      { label: '第二组', baseUrl: 'https://second.example.com', token: 'tok2', model: 'MiniMax-M3[1m]' },
    ],
  });
  withEnv({ DVA_PROVIDERS_JSON: file }, () => {
    const def = dvaModelsDefinition();
    assert.ok(def);
    assert.equal(def.DEFAULT, 'mimo-v2.5');
    assert.deepEqual(
      def.OPTIONS.map((o) => [o.value, o.label, o.description]),
      [
        ['mimo-v2.5', 'mimo-v2.5 · relay.example.com', '接入发现 · 我的中转'],
        ['MiniMax-M3[1m]', 'MiniMax-M3[1m] · second.example.com', '接入发现 · 第二组'],
      ],
    );
    assert.deepEqual(def.OPTIONS[0].effort, {
      default: 'high',
      values: [{ value: 'low' }, { value: 'medium' }, { value: 'high' }, { value: 'max' }],
    });
  });
});

test('dvaEnvForModel returns the registered source env and never falls back to a same-named triple', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, {
    triples: [{ label: '扫描三元组', baseUrl: 'https://triple.example.com', token: 'triple-secret', model: 'mimo-v2.5' }],
  });
  const restore = installRegistry([REGISTRY_ROW]);
  try {
    withEnv({ DVA_PROVIDERS_JSON: file }, () => {
      // 端到端优先级钉法：deepEqual 全键——既没落回三元组的 baseUrl/token，
      // 也没混入三元组的全模型映射 fan-out（登记 env 只有两键）。
      assert.deepEqual(dvaEnvForModel('mimo-v2.5'), {
        ANTHROPIC_BASE_URL: 'https://registry.example.com',
        ANTHROPIC_API_KEY: 'reg-secret',
      });
    });
  } finally {
    restore();
  }
});

test('dvaEnvForModel falls back to the exact triple env when the registry misses', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, { triples: [TRIPLE] });
  const restore = installRegistry([]);
  try {
    withEnv({ DVA_PROVIDERS_JSON: file }, () => {
      assert.deepEqual(dvaEnvForModel('mimo-v2.5'), {
        ANTHROPIC_BASE_URL: 'https://relay.example.com/v1',
        ANTHROPIC_AUTH_TOKEN: 'tok-secret',
        ANTHROPIC_MODEL: 'mimo-v2.5',
        ANTHROPIC_SMALL_FAST_MODEL: 'mimo-v2.5',
        ANTHROPIC_DEFAULT_SONNET_MODEL: 'mimo-v2.5',
        ANTHROPIC_DEFAULT_OPUS_MODEL: 'mimo-v2.5',
        ANTHROPIC_DEFAULT_HAIKU_MODEL: 'mimo-v2.5',
        CLAUDE_CODE_SUBAGENT_MODEL: 'mimo-v2.5',
      });
    });
  } finally {
    restore();
  }
});

test('dvaEnvForModel falls back to triples when the registry lookup itself throws', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, { triples: [TRIPLE] });
  setDvaSourceRegistryForTests({
    findSourceForModel() {
      throw new Error('db gone');
    },
    envForModel() {
      throw new Error('db gone');
    },
    envKeyForSource() {
      throw new Error('db gone');
    },
    defaultEnvForFamily() {
      throw new Error('db gone');
    },
    modelsForProvider() {
      throw new Error('db gone');
    },
  });
  try {
    withEnv({ DVA_PROVIDERS_JSON: file }, () => {
      assert.equal(dvaEnvForModel('mimo-v2.5').ANTHROPIC_BASE_URL, TRIPLE.baseUrl);
      assert.equal(dvaEnvForModel('mimo-v2.5').ANTHROPIC_AUTH_TOKEN, TRIPLE.token);
    });
  } finally {
    setDvaSourceRegistryForTests(emptyRegistry);
  }
});

test('dvaEnvForModel matches registered models on full and bare names (context-window suffix parity)', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, { triples: [TRIPLE] });
  const row: ModelSourceRow = {
    ...REGISTRY_ROW,
    anthropic_models: JSON.stringify(['MiniMax-M3[1m]']),
  };
  const restore = installRegistry([row]);
  const registryEnv = {
    ANTHROPIC_BASE_URL: 'https://registry.example.com',
    ANTHROPIC_API_KEY: 'reg-secret',
  };
  try {
    withEnv({ DVA_PROVIDERS_JSON: file }, () => {
      assert.deepEqual(dvaEnvForModel('MiniMax-M3[1m]'), registryEnv);
      assert.deepEqual(dvaEnvForModel('MiniMax-M3'), registryEnv);
    });
  } finally {
    restore();
  }
});

test('dvaEnvForSession resolves through the registry first as well (shell resume path)', () => {
  const dir = makeTmpDir();
  const projectsDir = path.join(dir, 'projects');
  fs.mkdirSync(path.join(projectsDir, 'proj'), { recursive: true });
  fs.writeFileSync(path.join(projectsDir, 'proj', 'sess-reg.jsonl'), '{"model":"mimo-v2.5"}\n');
  const file = writeProvidersJson(dir, {
    triples: [{ label: '扫描三元组', baseUrl: 'https://triple.example.com', token: 'triple-secret', model: 'mimo-v2.5' }],
    protectedAccess: true,
  });
  const restore = installRegistry([REGISTRY_ROW]);
  try {
    withEnv({ DVA_PROVIDERS_JSON: file, DVA_CLAUDE_PROJECTS_DIR: projectsDir }, () => {
      assert.deepEqual(dvaEnvForSession('sess-reg'), {
        ANTHROPIC_BASE_URL: 'https://registry.example.com',
        ANTHROPIC_API_KEY: 'reg-secret',
      });
    });
  } finally {
    restore();
  }
});

test('dvaModelsDefinition merges registry models ahead of triples; same-name registry wins (Ruling)', () => {
  const dir = makeTmpDir();
  const file = writeProvidersJson(dir, {
    triples: [
      TRIPLE,
      { label: '第二组', baseUrl: 'https://second.example.com', token: 'tok2', model: 'MiniMax-M3[1m]' },
    ],
  });
  const restore = installRegistry([REGISTRY_ROW]);
  try {
    withEnv({ DVA_PROVIDERS_JSON: file }, () => {
      const def = dvaModelsDefinition();
      assert.ok(def);
      // 同名 mimo-v2.5 只出现一次且为登记项（登记覆盖三元组同名项）；不同名并集。
      assert.deepEqual(
        def.OPTIONS.map((o) => [o.value, o.label, o.description]),
        [
          ['mimo-v2.5', 'mimo-v2.5 · 登记来源', '来源注入'],
          ['MiniMax-M3', 'MiniMax-M3 · 登记来源', '来源注入'],
          ['MiniMax-M3[1m]', 'MiniMax-M3[1m] · second.example.com', '接入发现 · 第二组'],
        ],
      );
      assert.equal(def.OPTIONS.length, 3);
      assert.equal(def.DEFAULT, 'mimo-v2.5');
    });
  } finally {
    restore();
  }
});

test('dvaModelsDefinition lists registry-only models when providers.json has no modelled triples', () => {
  const dir = makeTmpDir();
  const restore = installRegistry([REGISTRY_ROW]);
  try {
    withEnv({ DVA_PROVIDERS_JSON: path.join(dir, 'nonexistent.json') }, () => {
      const def = dvaModelsDefinition();
      assert.ok(def);
      assert.deepEqual(
        def.OPTIONS.map((o) => [o.value, o.label, o.description]),
        [
          ['mimo-v2.5', 'mimo-v2.5 · 登记来源', '来源注入'],
          ['MiniMax-M3', 'MiniMax-M3 · 登记来源', '来源注入'],
        ],
      );
      assert.equal(def.DEFAULT, 'mimo-v2.5');
    });
  } finally {
    restore();
  }
});

test('dvaOpenCodeModelsDefinition lists a registry model exactly once even when two sources register the same name (Ruling)', () => {
  const firstRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    openai_models: JSON.stringify(['mimo-v2.5']),
  };
  const secondRow: ModelSourceRow = {
    ...REGISTRY_ROW,
    id: 9,
    label: '第二来源',
    anthropic_models: '[]',
    openai_models: JSON.stringify(['mimo-v2.5', 'kimi-k3']),
  };
  const restore = installRegistry([firstRow, secondRow]);
  try {
    const base = {
      OPTIONS: [{ value: 'opencode/gpt-5', label: 'GPT 5', description: 'OpenCode Zen' }],
      DEFAULT: 'opencode/gpt-5',
    };
    const def = dvaOpenCodeModelsDefinition(base);
    const mimoEntries = def.OPTIONS.filter((o) => o.value === 'mimo-v2.5');
    // 同名去重、登记优先：mimo-v2.5 两个来源都登记了，目录只出一条且归第一来源。
    assert.equal(mimoEntries.length, 1);
    assert.equal(mimoEntries[0]?.label, 'mimo-v2.5 · 登记来源');
    assert.deepEqual(
      def.OPTIONS.map((o) => o.value),
      ['mimo-v2.5', 'kimi-k3', 'opencode/gpt-5'],
    );
    assert.equal(def.DEFAULT, 'mimo-v2.5');
  } finally {
    restore();
  }
});
