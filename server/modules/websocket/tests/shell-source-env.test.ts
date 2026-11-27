import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import type { TestContext } from 'node:test';

import { WebSocket } from 'ws';

import { closeConnection, initializeDatabase, modelSourcesDb } from '@/modules/database/index.js';
import { handleShellConnection } from '@/modules/websocket/services/shell-websocket.service.js';

/**
 * Shell PTY env assembly for per-family default model sources (Task 7).
 *
 * Three scenarios, verbatim from the task-7 brief:
 *  1. New shell (no resumeSessionId): both families' default-source env is
 *     injected, the openai family carrying OPENCODE_CONFIG alongside the
 *     per-source key env.
 *  2. Resume: the existing dvaEnvForSession triple env keeps precedence —
 *     defaults spread first, later wins.
 *  3. No sources registered at all: the pty env is byte-identical to current
 *     main behavior (decision 6 zero-action — the exact current key set is
 *     pinned below).
 *
 * Isolation follows the Task 6 repository-integration pattern: a tmp sqlite
 * via DATABASE_PATH (the real dvaSourceRegistryService singleton, zero new
 * test seams) and a tmp DEVANYWHERE_HOME so the generated opencode configs
 * land in a scratch config dir. The resume scenario additionally points
 * DVA_PROVIDERS_JSON / DVA_CLAUDE_PROJECTS_DIR at tmp fixtures. api_key 三不:
 * the generated config file is asserted to carry only the `{env:...}`
 * reference, never the key.
 */

function createFakeSocket() {
  const socket = new EventEmitter() as EventEmitter & {
    readyState: number;
    frames: string[];
    send: (data: string) => void;
  };
  socket.readyState = WebSocket.OPEN;
  socket.frames = [];
  socket.send = (data: string) => socket.frames.push(data);
  return socket;
}

function createFakePty() {
  let dataListener: ((data: string) => void) | null = null;
  let exitListener: ((event: { exitCode: number; signal?: number }) => void) | null = null;

  return {
    killed: false,
    onData(listener: (data: string) => void) {
      dataListener = listener;
      return { dispose: () => undefined };
    },
    onExit(listener: (event: { exitCode: number; signal?: number }) => void) {
      exitListener = listener;
      return { dispose: () => undefined };
    },
    emitData(data: string) {
      dataListener?.(data);
    },
    emitExit() {
      exitListener?.({ exitCode: 0 });
    },
    write() {},
    resize() {},
    kill() {
      this.killed = true;
    },
  };
}

type SpawnCapture = {
  env: Record<string, string | undefined>;
  /** process.env snapshot taken at spawn time, for extra-key assertions. */
  parentEnv: Record<string, string | undefined>;
};

function spawnRecorder(resumeSessionId: string | null = null) {
  const calls: SpawnCapture[] = [];
  const ptys: Array<ReturnType<typeof createFakePty>> = [];
  const dependencies = {
    resolveProviderSessionId: () => resumeSessionId,
    spawnPty: (_shell: string, _args: string | string[], options?: { env?: Record<string, string | undefined> }) => {
      calls.push({ env: options?.env ?? {}, parentEnv: { ...process.env } });
      const pty = createFakePty();
      ptys.push(pty);
      return pty as never;
    },
  };
  const cleanup = () => ptys.forEach((pty) => pty.emitExit());
  return { calls, dependencies, cleanup };
}

let launchCount = 0;

function launch(
  dependencies: ReturnType<typeof spawnRecorder>['dependencies'],
  init: Record<string, unknown>,
  projectPath: string
) {
  const socket = createFakeSocket();
  handleShellConnection(socket as never, dependencies);
  launchCount += 1;
  socket.emit(
    'message',
    JSON.stringify({
      type: 'init',
      projectPath,
      sessionId: `src-env-${launchCount}-${Date.now()}`,
      hasSession: false,
      ...init,
    })
  );
  return socket;
}

/** Keys the spawn env adds on top of process.env — the injection lens. */
function extraKeys(call: SpawnCapture): string[] {
  return Object.keys(call.env).filter((key) => !(key in call.parentEnv));
}

async function isolateRegistries(t: TestContext): Promise<{ home: string; projectPath: string }> {
  const previousDatabasePath = process.env.DATABASE_PATH;
  const previousHome = process.env.DEVANYWHERE_HOME;
  const dbDir = await mkdtemp(path.join(os.tmpdir(), 'shell-src-env-db-'));
  const home = await mkdtemp(path.join(os.tmpdir(), 'shell-src-env-home-'));
  const projectPath = await mkdtemp(path.join(os.tmpdir(), 'shell-src-env-proj-'));

  closeConnection();
  process.env.DATABASE_PATH = path.join(dbDir, 'auth.db');
  await writeFile(process.env.DATABASE_PATH, '');
  await initializeDatabase();
  process.env.DEVANYWHERE_HOME = home;

  t.after(async () => {
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    if (previousHome === undefined) {
      delete process.env.DEVANYWHERE_HOME;
    } else {
      process.env.DEVANYWHERE_HOME = previousHome;
    }
    await rm(dbDir, { recursive: true, force: true });
    await rm(home, { recursive: true, force: true });
    await rm(projectPath, { recursive: true, force: true });
  });

  return { home, projectPath };
}

async function seedDefaultSources(): Promise<{ anthropicId: number; openaiId: number }> {
  const anthropic = modelSourcesDb.createModelSource({
    label: 'Default Anthropic',
    anthropicBaseUrl: 'https://default-anthropic.example.com',
    openaiBaseUrl: null,
    anthropicModels: ['def-claude-model'],
    openaiModels: [],
    apiKey: 'def-anthropic-key',
    tokenKey: 'ANTHROPIC_AUTH_TOKEN',
  });
  modelSourcesDb.setDefaultModelSource(anthropic.id, 'anthropic');
  const openai = modelSourcesDb.createModelSource({
    label: 'Default OpenAI',
    anthropicBaseUrl: null,
    openaiBaseUrl: 'https://default-openai.example.com/v1',
    anthropicModels: [],
    openaiModels: ['def-openai-model'],
    apiKey: 'def-openai-key',
  });
  modelSourcesDb.setDefaultModelSource(openai.id, 'openai');
  return { anthropicId: anthropic.id, openaiId: openai.id };
}

test('a new shell injects both families default-source env plus OPENCODE_CONFIG', async (t) => {
  const { home, projectPath } = await isolateRegistries(t);
  const { openaiId } = await seedDefaultSources();
  const { calls, dependencies, cleanup } = spawnRecorder();
  t.after(cleanup);

  // Injection is provider-agnostic: the pty env must serve any CLI the user
  // launches from the Shell tab, so both a claude launch and a plain shell get it.
  launch(dependencies, { provider: 'claude' }, projectPath);
  launch(dependencies, { provider: 'plain-shell', isPlainShell: true, initialCommand: 'true' }, projectPath);

  assert.equal(calls.length, 2);
  const openaiEnvKey = `DVA_SRC_${openaiId}_KEY`;
  const configPath = path.join(home, 'opencode-sources', `src-${openaiId}.json`);
  for (const call of calls) {
    assert.equal(call.env.ANTHROPIC_BASE_URL, 'https://default-anthropic.example.com');
    assert.equal(call.env.ANTHROPIC_AUTH_TOKEN, 'def-anthropic-key');
    assert.equal(call.env[openaiEnvKey], 'def-openai-key');
    assert.equal(call.env.OPENCODE_CONFIG, configPath);
    // Default-source injection sets endpoints and keys only — never model mappings.
    const added = extraKeys(call);
    assert.ok(!added.some((key) => key.startsWith('ANTHROPIC_') && key !== 'ANTHROPIC_BASE_URL' && key !== 'ANTHROPIC_AUTH_TOKEN'),
      `no model-mapping env injected: ${added.join(', ')}`);
  }

  // The generated opencode config is the Task 6 shape with the {env:...} reference only.
  const written = await readFile(configPath, 'utf8');
  assert.ok(!written.includes('def-openai-key'), 'api key never lands in the config file');
  assert.deepEqual(JSON.parse(written), {
    provider: {
      [`dva_src_${openaiId}`]: {
        npm: '@ai-sdk/openai-compatible',
        name: 'Default OpenAI',
        options: {
          baseURL: 'https://default-openai.example.com/v1',
          apiKey: `{env:${openaiEnvKey}}`,
        },
        models: { 'def-openai-model': { name: 'def-openai-model' } },
      },
    },
  });
  // The anthropic default must not trigger any opencode config generation.
  assert.deepEqual(await readdir(path.join(home, 'opencode-sources')), [`src-${openaiId}.json`]);
});

test('a resumed session keeps the dvaEnvForSession triple env precedence over default sources', async (t) => {
  const { home, projectPath } = await isolateRegistries(t);
  const { openaiId } = await seedDefaultSources();

  const previousProviders = process.env.DVA_PROVIDERS_JSON;
  const previousProjects = process.env.DVA_CLAUDE_PROJECTS_DIR;
  const providersPath = path.join(home, 'providers.json');
  const projectsDir = path.join(home, 'claude-projects');
  const resumeId = `triple-resume-${Date.now()}`;
  await writeFile(
    providersPath,
    JSON.stringify({
      triples: [
        { label: 'Triple', baseUrl: 'https://triple.example.com', token: 'tok-1', model: 'triple-model' },
      ],
      protectedAccess: true,
    })
  );
  await mkdir(path.join(projectsDir, 'proj-a'), { recursive: true });
  await writeFile(
    path.join(projectsDir, 'proj-a', `${resumeId}.jsonl`),
    `${JSON.stringify({ type: 'assistant', model: 'triple-model' })}\n`
  );
  process.env.DVA_PROVIDERS_JSON = providersPath;
  process.env.DVA_CLAUDE_PROJECTS_DIR = projectsDir;
  t.after(() => {
    if (previousProviders === undefined) {
      delete process.env.DVA_PROVIDERS_JSON;
    } else {
      process.env.DVA_PROVIDERS_JSON = previousProviders;
    }
    if (previousProjects === undefined) {
      delete process.env.DVA_CLAUDE_PROJECTS_DIR;
    } else {
      process.env.DVA_CLAUDE_PROJECTS_DIR = previousProjects;
    }
  });

  const { calls, dependencies, cleanup } = spawnRecorder(resumeId);
  t.after(cleanup);

  launch(dependencies, { provider: 'claude', hasSession: true }, projectPath);

  assert.equal(calls.length, 1);
  const env = calls[0].env;
  // Defaults spread first, dvaEnvForSession after: the original session's
  // triple wins on the shared keys…
  assert.equal(env.ANTHROPIC_BASE_URL, 'https://triple.example.com');
  assert.equal(env.ANTHROPIC_AUTH_TOKEN, 'tok-1');
  assert.equal(env.ANTHROPIC_MODEL, 'triple-model');
  // …while the openai-family default env (including OPENCODE_CONFIG) is still injected.
  const openaiEnvKey = `DVA_SRC_${openaiId}_KEY`;
  assert.equal(env[openaiEnvKey], 'def-openai-key');
  assert.equal(env.OPENCODE_CONFIG, path.join(home, 'opencode-sources', `src-${openaiId}.json`));
});

test('with no registered sources the pty env is byte-identical to current behavior', async (t) => {
  const { projectPath } = await isolateRegistries(t);
  const { calls, dependencies, cleanup } = spawnRecorder();
  t.after(cleanup);

  // Remove the vars the launch itself sets, so the added-key set is deterministic.
  const saved = {
    TERM: process.env.TERM,
    COLORTERM: process.env.COLORTERM,
    FORCE_COLOR: process.env.FORCE_COLOR,
    CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN: process.env.CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN,
  };
  for (const key of Object.keys(saved)) {
    delete process.env[key];
  }
  t.after(() => {
    for (const [key, value] of Object.entries(saved)) {
      if (value === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = value;
      }
    }
  });

  launch(dependencies, { provider: 'claude' }, projectPath);

  assert.equal(calls.length, 1);
  const { env } = calls[0];
  // The exact current key set (decision 6 zero-action): nothing may leak from
  // the default-source lookup. The agent-PATH merge rewrites an existing key,
  // so it adds none; the renderer guard adds the first entry below.
  assert.deepEqual(extraKeys(calls[0]).sort(), [
    'CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN',
    'COLORTERM',
    'FORCE_COLOR',
    'TERM',
  ]);
  assert.equal(env.TERM, 'xterm-256color');
  assert.equal(env.COLORTERM, 'truecolor');
  assert.equal(env.FORCE_COLOR, '3');
  assert.equal(env.CLAUDE_CODE_DISABLE_ALTERNATE_SCREEN, '1');
});
