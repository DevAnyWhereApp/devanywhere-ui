import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection, initializeDatabase, modelSourcesDb } from '@/modules/database/index.js';
import {
  buildAgentCliPathEnv,
  handleShellConnection,
} from '@/modules/websocket/services/shell-websocket.service.js';

// ---------------------------------------------------------------------------
// buildAgentCliPathEnv — 跨平台 agent CLI 的 PATH 增强
// ---------------------------------------------------------------------------

/** 在假 HOME 下造一个"存在的目录"并可放一个假可执行文件。 */
async function makeDir(home: string, relative: string): Promise<string> {
  const dir = path.join(home, relative);
  await mkdir(dir, { recursive: true });
  return dir;
}

test('appends existing version-manager bin dirs to PATH', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'agent-path-'));
  try {
    const nvmBin = await makeDir(home, '.nvm/versions/node/v24.14.0/bin');
    await makeDir(home, '.nvm/versions/node/v20.0.0/bin');
    const localBin = await makeDir(home, '.local/bin');
    const opencodeBin = await makeDir(home, '.opencode/bin');
    const optBin = await makeDir(home, 'opt/node-v22.0.0-darwin-x64/bin');

    const result = buildAgentCliPathEnv({ PATH: '/usr/bin' }, home);

    assert.equal(result.key, 'PATH');
    for (const dir of [nvmBin, localBin, opencodeBin, optBin]) {
      assert.ok(result.value?.includes(dir), `should append ${dir}`);
    }
    // 用户既有 PATH 保留在最前（增强只追加，不重排用户优先级）
    assert.ok(result.value?.startsWith('/usr/bin'));
    // 同代 nvm 只取一个（最新），不把所有版本都堆进去
    assert.equal(result.value?.includes('v20.0.0'), false);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('appends nothing home-derived when the candidate dirs do not exist', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'agent-path-empty-'));
  try {
    const result = buildAgentCliPathEnv({ PATH: '/usr/bin' }, home);
    // 判定面是"家目录候选一个不追加"；/opt/homebrew 与 linuxbrew 是机器级候选，
    // 在装有它们的主机（如 CI ubuntu 镜像自带 linuxbrew）上合法出现，不属于本用例判定范围
    const appended = (result.value ?? '').split(path.delimiter).filter((entry) => entry !== '/usr/bin');
    assert.deepEqual(appended.filter((entry) => entry.startsWith(home)), []);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('does not duplicate entries already present in PATH', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'agent-path-dup-'));
  try {
    const localBin = await makeDir(home, '.local/bin');
    const result = buildAgentCliPathEnv({ PATH: `/usr/bin${path.delimiter}${localBin}` }, home);
    assert.equal(result.value?.split(path.delimiter).filter((d) => d === localBin).length, 1);
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('still prioritizes the npm global bin dir (existing win behavior)', async () => {
  const fakeAppData = path.join(tmpdir(), 'agent-path-win');
  await mkdir(path.join(fakeAppData, 'npm'), { recursive: true });
  try {
    // 既有语义是"重排已在 PATH 里的 npm 全局条目到最前"（不是凭空添加）
    const npmBin = path.join(fakeAppData, 'npm');
    const result = buildAgentCliPathEnv(
      { PATH: `C:\\Windows${path.delimiter}${npmBin}`, APPDATA: fakeAppData } as NodeJS.ProcessEnv,
      path.join(tmpdir(), 'agent-path-win-home')
    );
    assert.ok(result.value?.startsWith(npmBin));
  } finally {
    await rm(fakeAppData, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// 127 友好提示 — provider 命令没找到时给可行动的引导
// ---------------------------------------------------------------------------

type StubWs = {
  sent: Array<Record<string, unknown>>;
  readyState: number;
  on(event: string, cb: (arg?: unknown) => void): void;
  send(data: string): void;
};

function makeStubWs(): StubWs & { __message: (raw: string) => void } {
  const sent: Array<Record<string, unknown>> = [];
  const stub = {
    sent,
    readyState: 1, // WebSocket.OPEN
    on(event: string, cb: (arg?: unknown) => void) {
      if (event === 'message') {
        (stub as { __message: (raw: string) => void }).__message = cb as (raw: string) => void;
      }
    },
    send(data: string) {
      sent.push(JSON.parse(data));
    },
    __message: (raw: string) => undefined,
  };
  return stub;
}

test('a provider command exiting with 127 gets an actionable hint', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'agent-path-127-'));
  const projectPath = await makeDir(home, 'project');
  try {
    let onDataCb: ((chunk: string) => void) | undefined;
    let onExitCb: ((exit: { exitCode: number; signal: number | null }) => void) | undefined;
    const fakePty = {
      write: () => undefined,
      kill: () => undefined,
      resize: () => undefined,
      onData: (cb: (chunk: string) => void) => { onDataCb = cb; },
      onExit: (cb: (exit: { exitCode: number; signal: number | null }) => void) => { onExitCb = cb; },
    };
    const stubWs = makeStubWs();
    handleShellConnection(stubWs as never, {
      resolveProviderSessionId: () => null,
      spawnPty: (() => fakePty) as never,
    });

    // 触发 init（provider backed，非 plain shell）
    const messageHandler = stubWs.__message;
    messageHandler(JSON.stringify({
      type: 'init',
      projectPath,
      provider: 'opencode',
      isPlainShell: false,
      cols: 80,
      rows: 24,
    }));
    assert.ok(onDataCb && onExitCb, 'pty should be spawned');

    onDataCb('starting...\r\n');
    onExitCb({ exitCode: 127, signal: null });

    const texts = stubWs.sent
      .filter((m) => m.type === 'output')
      .map((m) => String(m.data))
      .join('');
    assert.ok(texts.includes('Process exited with code 127'), 'original exit line preserved');
    assert.ok(/not found on the server/i.test(texts), 'actionable hint appended');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

test('a plain shell exiting with 127 stays as-is (user typo, no hint)', async () => {
  const home = await mkdtemp(path.join(tmpdir(), 'agent-path-plain-'));
  const projectPath = await makeDir(home, 'project');
  try {
    let onExitCb: ((exit: { exitCode: number; signal: number | null }) => void) | undefined;
    const fakePty = {
      write: () => undefined,
      kill: () => undefined,
      resize: () => undefined,
      onData: () => undefined,
      onExit: (cb: (exit: { exitCode: number; signal: number | null }) => void) => { onExitCb = cb; },
    };
    const stubWs = makeStubWs();
    handleShellConnection(stubWs as never, {
      resolveProviderSessionId: () => null,
      spawnPty: (() => fakePty) as never,
    });
    const messageHandler = stubWs.__message;
    messageHandler(JSON.stringify({
      type: 'init',
      projectPath,
      isPlainShell: true,
      initialCommand: 'nonexistent-cmd-xyz',
      cols: 80,
      rows: 24,
    }));
    assert.ok(onExitCb);
    onExitCb({ exitCode: 127, signal: null });

    const texts = stubWs.sent
      .filter((m) => m.type === 'output')
      .map((m) => String(m.data))
      .join('');
    assert.ok(texts.includes('Process exited with code 127'));
    assert.equal(/not found on the server/i.test(texts), false, 'no hint for user-typed commands');
  } finally {
    await rm(home, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// codex shim PATH 前置（终审 Fix）—— shimDir 前置必须作用在 buildAgentCliPathEnv
// 的组装结果上（npm 全局/nvm/本地 bin 等追加条目全保留），不得从 process.env.PATH
// 重拼；且必须沿用组装结果键名（Windows 上是 'Path'，硬编码 'PATH' 会造重复键）。
// 走真实链路：临时 DATABASE_PATH/DEVANYWHERE_HOME + 真实 registry + 真实
// dvaEnsureCodexShim（DVA_CODEX_PATH 指一个真实文件充当 codex 真身）。
// ---------------------------------------------------------------------------

async function withDefaultOpenaiSource(
  run: (context: { projectPath: string; shimDir: string }) => Promise<void>,
): Promise<void> {
  const home = await mkdtemp(path.join(tmpdir(), 'codex-shim-path-'));
  const previousDatabasePath = process.env.DATABASE_PATH;
  const previousDevanywhereHome = process.env.DEVANYWHERE_HOME;
  const previousCodexPath = process.env.DVA_CODEX_PATH;
  const databasePath = path.join(home, 'auth.db');
  // resolveCodexExecutable 的 DVA_CODEX_PATH 分支只要求命名一个存在的文件。
  const fakeCodex = path.join(home, 'real-codex');
  await writeFile(fakeCodex, '#!/bin/sh\nexit 0\n');
  closeConnection();
  process.env.DATABASE_PATH = databasePath;
  process.env.DEVANYWHERE_HOME = home;
  process.env.DVA_CODEX_PATH = fakeCodex;
  await writeFile(databasePath, '');
  await initializeDatabase();
  try {
    const row = modelSourcesDb.createModelSource({
      label: 'Relay',
      anthropicBaseUrl: null,
      openaiBaseUrl: 'https://relay.example.com/v1',
      anthropicModels: [],
      openaiModels: ['kimi-k3'],
      apiKey: 'sk-test-12345678',
    });
    modelSourcesDb.setDefaultModelSource(row.id, 'openai');
    await run({ projectPath: await makeDir(home, 'project'), shimDir: path.join(home, 'bin') });
  } finally {
    if (previousDatabasePath === undefined) delete process.env.DATABASE_PATH;
    else process.env.DATABASE_PATH = previousDatabasePath;
    if (previousDevanywhereHome === undefined) delete process.env.DEVANYWHERE_HOME;
    else process.env.DEVANYWHERE_HOME = previousDevanywhereHome;
    if (previousCodexPath === undefined) delete process.env.DVA_CODEX_PATH;
    else process.env.DVA_CODEX_PATH = previousCodexPath;
    closeConnection();
    await rm(home, { recursive: true, force: true });
  }
}

/** 触发一次 plain-shell init 并捕获 spawnPty 第三参（含 env）。 */
function capturePtyEnv(projectPath: string): { env: NodeJS.ProcessEnv } {
  let captured: NodeJS.ProcessEnv | undefined;
  const fakePty = {
    write: () => undefined,
    kill: () => undefined,
    resize: () => undefined,
    onData: () => undefined,
    onExit: () => undefined,
  };
  const stubWs = makeStubWs();
  handleShellConnection(stubWs as never, {
    resolveProviderSessionId: () => null,
    spawnPty: ((_shell: string, _args: string[], options: { env: NodeJS.ProcessEnv }) => {
      captured = options.env;
      return fakePty;
    }) as never,
  });
  stubWs.__message(JSON.stringify({
    type: 'init',
    projectPath,
    isPlainShell: true,
    initialCommand: 'echo hi',
    cols: 80,
    rows: 24,
  }));
  assert.ok(captured, 'pty should be spawned and its env captured');
  return { env: captured };
}

test('codex shim dir prepends to the assembled agent PATH (never rebuilds from process.env.PATH)', async () => {
  await withDefaultOpenaiSource(async ({ projectPath, shimDir }) => {
    const { env } = capturePtyEnv(projectPath);
    const assembled = buildAgentCliPathEnv(process.env).value ?? '';
    assert.equal(
      env.PATH,
      `${shimDir}${path.delimiter}${assembled}`,
      'shim dir must prepend the buildAgentCliPathEnv-assembled PATH, not process.env.PATH',
    );
    assert.ok(env.PATH.startsWith(`${shimDir}${path.delimiter}`));
  });
});

test('shim PATH prepend reuses the existing PATH env key casing (Windows Path scenario)', async () => {
  await withDefaultOpenaiSource(async ({ projectPath, shimDir }) => {
    const originalPath = process.env.PATH;
    assert.ok(originalPath, 'test needs a PATH to swap');
    delete process.env.PATH;
    process.env.Path = originalPath;
    try {
      const { env } = capturePtyEnv(projectPath);
      const pathKeys = Object.keys(env).filter((key) => key.toLowerCase() === 'path');
      assert.deepEqual(pathKeys, ['Path'], 'exactly one PATH-ish key, keeping the process casing');
      const assembled = buildAgentCliPathEnv(process.env).value ?? '';
      assert.equal(env.Path, `${shimDir}${path.delimiter}${assembled}`);
    } finally {
      delete process.env.Path;
      process.env.PATH = originalPath;
    }
  });
});
