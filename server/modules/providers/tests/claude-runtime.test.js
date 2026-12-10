import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import {
  claudeRuntime,
  isClaudeSDKSessionActive,
  mapCliOptionsToSDK,
} from '../list/claude/claude-runtime.provider.js';

// P-1「权限模式生效」的服务端测试（简报 2026-12-10-p1-perm-brief.md 裁定 (b)(c)(d)）。
// 目标：应用内为会话选定的权限模式，必须就是 SDK/CLI 实际执行的模式——不被宿主
// ~/.claude/settings.json 的 permissions.defaultMode 悄悄顶掉（本机宿主配了 bypassPermissions）。
// 两层证据：
//   ① mapCliOptionsToSDK 纯函数契约——四态（default/acceptEdits/plan/bypassPermissions）与
//      skipPermissions 覆盖，全部显式落到 sdkOptions.permissionMode + sdkOptions.settings
//      （--settings 旗标设置层，SDK 文档：用户可控设置里优先级最高）；
//   ② 假 CLI 集成——真实 SDK 拉起假 claude 可执行文件（zcode-runtime.test.js select-model
//      先例的假 CLI 手法），记录 spawn argv，断言 --permission-mode 与 --settings 旗标真的
//      被下发，且旗标文件内容就是会话模式。
// 边界断言（裁定 b）：settingSources 保留 'user'（hooks 与 allow 清单不丢）；
// env 保留 HOME、不注入 CLAUDE_CONFIG_DIR（认证链不断，12-06 裁定）。

const runtimeContext = {
  resolveProviderSessionId: (sessionId) => sessionId || null,
  resolveResumeModel: async (_sessionId, requestedModel) => requestedModel || undefined,
  getProviderModels: async () => ({ OPTIONS: [], DEFAULT: '' }),
  normalizeMessage: () => [],
  isProviderInstalled: async () => true,
};

function createRecordingContext(captured) {
  return {
    ...runtimeContext,
    // The runtime's documented test seam (claude-runtime.provider.js「Tests inject a fake
    // SDK stream here instead of stubbing the module」). Records the exact options the
    // runtime hands the SDK, then yields a minimal init + result stream so the run ends.
    createQuery: (queryOptions) => {
      captured.push(queryOptions);
      return (async function* fakeStream() {
        yield {
          type: 'system',
          subtype: 'init',
          session_id: 'sess-fake-p1',
          model: 'fake-model',
          cwd: process.cwd(),
          tools: [],
          mcp_servers: [],
        };
        yield {
          type: 'result',
          subtype: 'success',
          is_error: false,
          duration_ms: 1,
          duration_api_ms: 1,
          num_turns: 1,
          result: 'ok',
          session_id: 'sess-fake-p1',
          total_cost_usd: 0,
          usage: { input_tokens: 1, output_tokens: 1 },
        };
      })();
    },
  };
}

function createWriter() {
  const messages = [];
  return {
    messages,
    userId: null,
    sessionId: null,
    send(message) {
      messages.push(message);
    },
    setSessionId(sessionId) {
      this.sessionId = sessionId;
    },
  };
}

/** 走一整条 runtime 链（options → mapCliOptionsToSDK → SDK query 入口），捕获交给 SDK 的选项。 */
async function runTurn(options) {
  const captured = [];
  const ws = createWriter();
  await claudeRuntime.run('P-1 权限模式探针', options, ws, createRecordingContext(captured));
  assert.equal(captured.length, 1, 'runtime should start exactly one SDK query');
  const completes = ws.messages.filter((m) => m.kind === 'complete' || m.type === 'complete');
  assert.ok(completes.length >= 1, 'run should end with a terminal complete message');
  return captured[0].options;
}

const NO_SKIP = { allowedTools: [], disallowedTools: [], skipPermissions: false };

// ---------------------------------------------------------------------------
// ① mapCliOptionsToSDK 纯函数契约
// ---------------------------------------------------------------------------

test('mapCliOptionsToSDK: in-app default mode is forwarded explicitly (previously omitted)', () => {
  const sdkOptions = mapCliOptionsToSDK({ permissionMode: 'default', toolsSettings: NO_SKIP });
  assert.equal(sdkOptions.permissionMode, 'default');
  assert.equal(sdkOptions.settings.permissions.defaultMode, 'default');
});

test('mapCliOptionsToSDK: absent mode behaves as default (not host-settings inheritance)', () => {
  const sdkOptions = mapCliOptionsToSDK({ toolsSettings: NO_SKIP });
  assert.equal(sdkOptions.permissionMode, 'default');
  assert.equal(sdkOptions.settings.permissions.defaultMode, 'default');
});

test('mapCliOptionsToSDK: acceptEdits lands on both permissionMode and the flag settings layer', () => {
  const sdkOptions = mapCliOptionsToSDK({ permissionMode: 'acceptEdits', toolsSettings: NO_SKIP });
  assert.equal(sdkOptions.permissionMode, 'acceptEdits');
  assert.equal(sdkOptions.settings.permissions.defaultMode, 'acceptEdits');
});

test('mapCliOptionsToSDK: plan keeps plan tools and is double-anchored', () => {
  const sdkOptions = mapCliOptionsToSDK({ permissionMode: 'plan', toolsSettings: NO_SKIP });
  assert.equal(sdkOptions.permissionMode, 'plan');
  assert.equal(sdkOptions.settings.permissions.defaultMode, 'plan');
  for (const tool of ['Read', 'Task', 'exit_plan_mode', 'TodoRead', 'TodoWrite', 'WebFetch', 'WebSearch']) {
    assert.ok(sdkOptions.allowedTools.includes(tool), `plan mode should keep ${tool} allowed`);
  }
});

test('mapCliOptionsToSDK: in-app bypassPermissions is unchanged (ruling (c))', () => {
  const sdkOptions = mapCliOptionsToSDK({ permissionMode: 'bypassPermissions', toolsSettings: NO_SKIP });
  assert.equal(sdkOptions.permissionMode, 'bypassPermissions');
  assert.equal(sdkOptions.settings.permissions.defaultMode, 'bypassPermissions');
});

test('mapCliOptionsToSDK: skipPermissions still overrides to bypass, except plan', () => {
  const skip = { allowedTools: [], disallowedTools: [], skipPermissions: true };
  const bypassed = mapCliOptionsToSDK({ permissionMode: 'acceptEdits', toolsSettings: skip });
  assert.equal(bypassed.permissionMode, 'bypassPermissions');
  assert.equal(bypassed.settings.permissions.defaultMode, 'bypassPermissions');

  const plan = mapCliOptionsToSDK({ permissionMode: 'plan', toolsSettings: skip });
  assert.equal(plan.permissionMode, 'plan');
  assert.equal(plan.settings.permissions.defaultMode, 'plan');
});

test('mapCliOptionsToSDK: boundaries — user settings source kept, auth chain untouched', () => {
  const sdkOptions = mapCliOptionsToSDK({ permissionMode: 'acceptEdits', toolsSettings: NO_SKIP });
  // 'user' 保留：宿主的 hooks 与 permissions.allow 清单仍被加载。
  assert.deepEqual(sdkOptions.settingSources, ['project', 'user', 'local']);
  // 认证链不动：HOME 原样透传，CLAUDE_CONFIG_DIR 不被圈进隔离目录。
  assert.ok(sdkOptions.env.HOME, 'env must keep HOME');
  assert.equal(sdkOptions.env.HOME, process.env.HOME);
  assert.equal('CLAUDE_CONFIG_DIR' in sdkOptions.env, false);
});

// ---------------------------------------------------------------------------
// ② runtime → SDK 边界（createQuery 测试缝，claude-runtime.provider.js 官方测试注入口）
// ---------------------------------------------------------------------------

test('runtime forwards the in-app mode to the SDK for every state (createQuery seam)', async () => {
  const cases = [
    [{ permissionMode: 'default', toolsSettings: NO_SKIP }, 'default'],
    [{ permissionMode: undefined, toolsSettings: NO_SKIP }, 'default'],
    [{ permissionMode: 'acceptEdits', toolsSettings: NO_SKIP }, 'acceptEdits'],
    [{ permissionMode: 'plan', toolsSettings: NO_SKIP }, 'plan'],
    [{ permissionMode: 'bypassPermissions', toolsSettings: NO_SKIP }, 'bypassPermissions'],
    [
      { permissionMode: 'acceptEdits', toolsSettings: { allowedTools: [], disallowedTools: [], skipPermissions: true } },
      'bypassPermissions',
    ],
  ];
  for (const [options, expectedMode] of cases) {
    const sdkOptions = await runTurn({ ...options, cwd: os.tmpdir() });
    assert.equal(sdkOptions.permissionMode, expectedMode, `permissionMode for ${options.permissionMode}`);
    assert.equal(
      sdkOptions.settings.permissions.defaultMode,
      expectedMode,
      `flag settings defaultMode for ${options.permissionMode}`,
    );
    assert.deepEqual(sdkOptions.settingSources, ['project', 'user', 'local']);
  }
});

// ---------------------------------------------------------------------------
// ③ 假 CLI 集成：真实 SDK 拉起假 claude，记录 spawn argv（zcode-runtime.test.js 先例手法）
// ---------------------------------------------------------------------------

async function createFakeClaudeExecutable(binDir) {
  const scriptPath = path.join(binDir, 'claude.js');
  await writeFile(scriptPath, `
const fs = require('node:fs');
const capturePath = process.env.P1_FAKE_CAPTURE;
if (capturePath) {
  fs.writeFileSync(capturePath, JSON.stringify({ argv: process.argv.slice(2) }));
}
process.stdout.write(JSON.stringify({
  type: 'system', subtype: 'init', session_id: 'sess-fake-p1', model: 'fake-model',
  permissionMode: 'fake-echo', cwd: process.cwd(), tools: [], mcp_servers: [],
  slash_commands: [], agents: [], skills: [], plugins: [], apiKeySource: 'none',
}) + '\\n');
process.stdout.write(JSON.stringify({
  type: 'result', subtype: 'success', is_error: false, duration_ms: 1, duration_api_ms: 1,
  num_turns: 1, result: 'ok', session_id: 'sess-fake-p1', total_cost_usd: 0,
  usage: { input_tokens: 1, output_tokens: 1 },
}) + '\\n');
process.exit(0);
`, 'utf8');

  if (process.platform === 'win32') {
    const commandPath = path.join(binDir, 'claude.cmd');
    await writeFile(commandPath, '@echo off\r\nnode "%~dp0claude.js" %*\r\n', 'utf8');
    return commandPath;
  }

  const commandPath = path.join(binDir, 'claude');
  // A /bin/sh launcher runs the recording logic through node, so spawn never
  // depends on how the SDK resolves interpreters.
  await writeFile(commandPath, `#!/bin/sh\nnode "$(dirname "$0")/claude.js" "$@"\n`, 'utf8');
  await chmod(commandPath, 0o755);
  return commandPath;
}

const readArgvFlag = (argv, flag) => {
  const joined = argv.find((entry) => entry.startsWith(`${flag}=`));
  if (joined !== undefined) {
    return joined.slice(flag.length + 1);
  }
  const index = argv.indexOf(flag);
  return index >= 0 && index + 1 < argv.length ? argv[index + 1] : undefined;
};

test('fake CLI integration: the SDK spawns with --permission-mode and a --settings file carrying the session mode', async () => {
  const binDir = await mkdtemp(path.join(os.tmpdir(), 'p1-perm-fake-cli-'));
  const cwd = await mkdtemp(path.join(os.tmpdir(), 'p1-perm-fake-cwd-'));
  const capturePath = path.join(binDir, 'captured-argv.json');
  const fakePath = await createFakeClaudeExecutable(binDir);

  const previousCliPath = process.env.CLAUDE_CLI_PATH;
  process.env.CLAUDE_CLI_PATH = fakePath;
  process.env.P1_FAKE_CAPTURE = capturePath;
  try {
    await claudeRuntime.run('P-1 假 CLI argv 探针', { cwd, permissionMode: 'acceptEdits', toolsSettings: NO_SKIP }, createWriter(), runtimeContext);

    const { argv } = JSON.parse(await readFile(capturePath, 'utf8'));
    assert.equal(readArgvFlag(argv, '--permission-mode'), 'acceptEdits', 'CLI arg must carry the in-app mode');

    const settingsFlag = readArgvFlag(argv, '--settings');
    assert.ok(settingsFlag, 'the --settings flag layer must be forwarded to the CLI');
    // 0.3.165 passes inline settings JSON as the flag value; a settings file
    // path is equally valid per the SDK contract, so accept both shapes.
    let settingsJson;
    try {
      settingsJson = JSON.parse(await readFile(settingsFlag, 'utf8'));
    } catch {
      settingsJson = JSON.parse(settingsFlag);
    }
    assert.equal(settingsJson.permissions.defaultMode, 'acceptEdits', 'flag settings must carry the session mode');

    assert.equal(readArgvFlag(argv, '--setting-sources'), 'project,user,local', 'user settings source stays loaded');
  } finally {
    if (previousCliPath === undefined) {
      delete process.env.CLAUDE_CLI_PATH;
    } else {
      process.env.CLAUDE_CLI_PATH = previousCliPath;
    }
    delete process.env.P1_FAKE_CAPTURE;
    await rm(binDir, { recursive: true, force: true });
    await rm(cwd, { recursive: true, force: true });
  }
});

// ---------------------------------------------------------------------------
// ④ P-2 用量真值：预算全零的 assistant 帧不得顶掉 result 的真实账单（C12）
//    （createQuery 测试缝注入整条帧序列——runTurn 之上多一步 ws 帧检视）
// ---------------------------------------------------------------------------

const INIT_MESSAGE = {
  type: 'system',
  subtype: 'init',
  session_id: 'sess-budget',
  model: 'fake-model',
  cwd: process.cwd(),
  tools: [],
  mcp_servers: [],
};

function createSequenceContext(captured, streamMessages) {
  return {
    ...runtimeContext,
    createQuery: (queryOptions) => {
      captured.push(queryOptions);
      return (async function* fakeStream() {
        for (const message of streamMessages) {
          yield message;
        }
      })();
    },
  };
}

const sentBudgets = (ws) => ws.messages
  .filter((m) => m.kind === 'status' && m.text === 'token_budget')
  .map((m) => m.tokenBudget);

test('C12 时序：assistant 帧用量全零后，result 的真实账单必须发出', async () => {
  const captured = [];
  const ws = createWriter();
  const context = createSequenceContext(captured, [
    INIT_MESSAGE,
    // 供应商网关这一路的实时 assistant 帧用量为 0（2026-12-10 隔离实验 11/11，
    // 落盘转录与 result 里是真值）。修复前：全零帧也置 assistantBudgetSent，
    // result 的真值不再下发——胶囊停在「—」直到下次加载会话。
    { type: 'assistant', message: { model: 'fake-model', usage: { input_tokens: 0, output_tokens: 0 } } },
    {
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 1,
      duration_api_ms: 1,
      num_turns: 1,
      result: 'ok',
      session_id: 'sess-budget',
      total_cost_usd: 0,
      usage: { input_tokens: 42_000, cache_read_input_tokens: 500, output_tokens: 640 },
    },
  ]);

  await claudeRuntime.run('C12 探针', { sessionId: 'app-budget-zero', cwd: os.tmpdir() }, ws, context);

  const budgets = sentBudgets(ws);
  assert.equal(budgets.length, 1, 'exactly one budget frame: the real bill from the result');
  assert.equal(budgets[0].inputTokens, 42_500, 'input = direct + cache');
  assert.equal(budgets[0].outputTokens, 640);
  assert.equal(budgets[0].used, 43_140);
});

test('真实 assistant 预算仍压制 result 回落（既有行为不变）', async () => {
  const captured = [];
  const ws = createWriter();
  const context = createSequenceContext(captured, [
    INIT_MESSAGE,
    { type: 'assistant', message: { model: 'fake-model', usage: { input_tokens: 100, output_tokens: 5 } } },
    {
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 1,
      duration_api_ms: 1,
      num_turns: 1,
      result: 'ok',
      session_id: 'sess-budget',
      total_cost_usd: 0,
      usage: { input_tokens: 42_000, output_tokens: 640 },
    },
  ]);

  await claudeRuntime.run('预算回落探针', { sessionId: 'app-budget-real', cwd: os.tmpdir() }, ws, context);

  const budgets = sentBudgets(ws);
  assert.equal(budgets.length, 1, 'the assistant reading stands; the result fallback stays suppressed');
  assert.equal(budgets[0].used, 105);
});

test('全零帧被跳过不发；同回合稍后的真实帧照常发布', async () => {
  const captured = [];
  const ws = createWriter();
  const context = createSequenceContext(captured, [
    INIT_MESSAGE,
    { type: 'assistant', message: { model: 'fake-model', usage: { input_tokens: 0, output_tokens: 0 } } },
    { type: 'assistant', message: { model: 'fake-model', usage: { input_tokens: 200, output_tokens: 10 } } },
    {
      type: 'result',
      subtype: 'success',
      is_error: false,
      duration_ms: 1,
      duration_api_ms: 1,
      num_turns: 1,
      result: 'ok',
      session_id: 'sess-budget',
      total_cost_usd: 0,
      usage: { input_tokens: 999_999, output_tokens: 1 },
    },
  ]);

  await claudeRuntime.run('全零跳过探针', { sessionId: 'app-budget-mixed', cwd: os.tmpdir() }, ws, context);

  const budgets = sentBudgets(ws);
  assert.equal(budgets.length, 1, 'only the real assistant frame publishes');
  assert.equal(budgets[0].used, 210);
});

// ---------------------------------------------------------------------------
// ⑤ P-2 disposeSession：删除会话时停掉在飞 CLI 进程（kimi 先例的合同）
// ---------------------------------------------------------------------------

test('claude runtime implements the disposeSession contract', () => {
  assert.equal(typeof claudeRuntime.disposeSession, 'function');
});

test('disposeSession is a no-op for a session with no live run', () => {
  assert.doesNotThrow(() => claudeRuntime.disposeSession('no-such-session'));
});

test('disposeSession stops an in-flight run: interrupt, stdin release, silent wind-down', async () => {
  const SESSION = 'app-session-dispose-1';
  const sleep = (ms) => new Promise((resolve) => { setTimeout(resolve, ms); });
  const waitFor = async (condition, label, timeoutMs = 5000) => {
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      if (condition()) {
        return;
      }
      await sleep(25);
    }
    throw new Error(`Timed out waiting for ${label}`);
  };

  // A query instance whose "turn" stays in flight until interrupt() fires —
  // the process-map entry is the only handle, exactly like the real SDK's.
  let interruptCalls = 0;
  let releaseTurn;
  const turnGate = new Promise((resolve) => { releaseTurn = resolve; });
  const fakeInstance = {
    interrupt: async () => {
      interruptCalls += 1;
      releaseTurn();
    },
  };
  fakeInstance[Symbol.asyncIterator] = () => (async function* inFlightTurn() {
    yield { ...INIT_MESSAGE, session_id: 'sess-dispose-native' };
    await turnGate;
  })();
  const context = {
    ...runtimeContext,
    resolveProviderSessionId: (sessionId) => sessionId || null,
    createQuery: () => fakeInstance,
  };

  const ws = createWriter();
  const runPromise = claudeRuntime.run(
    'dispose 探针',
    { sessionId: SESSION, cwd: os.tmpdir() },
    ws,
    context,
  );
  await waitFor(() => isClaudeSDKSessionActive(SESSION), 'session registration');

  claudeRuntime.disposeSession(SESSION);
  // The interrupt fires on the next tick (the disposal contract is
  // synchronous; the interrupt is fire-and-forget inside it).
  await waitFor(() => interruptCalls === 1, 'dispose interrupting the in-flight turn');
  assert.ok(
    !isClaudeSDKSessionActive(SESSION),
    'dispose must drop the live-session entry',
  );

  await Promise.race([
    runPromise,
    sleep(5000).then(() => { throw new Error('run did not settle after dispose'); }),
  ]);

  const clientFacing = ws.messages.filter(
    (m) => m.kind === 'complete' || m.type === 'complete' || m.kind === 'error',
  );
  assert.deepEqual(
    clientFacing,
    [],
    'a disposed run must wind down silently: the session is deleted, nobody is listening',
  );
});
