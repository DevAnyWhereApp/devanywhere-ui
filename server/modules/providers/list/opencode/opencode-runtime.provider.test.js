import assert from 'node:assert/strict';
import { chmod, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { clearAgentCommandCache } from '@/shared/login-shell-command.js';

import {
  opencodeRuntime,
  resolveOpenCodePermissionOptions,
} from './opencode-runtime.provider.js';
import { OpenCodeSessionsProvider } from './opencode-sessions.provider.js';

const sessionsProvider = new OpenCodeSessionsProvider();
const runtimeContext = {
  resolveProviderSessionId: (sessionId) => sessionId || null,
  resolveResumeModel: async (_sessionId, requestedModel) => requestedModel || undefined,
  getProviderModels: async () => ({ OPTIONS: [], DEFAULT: '' }),
  normalizeMessage: (raw, sessionId) => sessionsProvider.normalizeMessage(raw, sessionId),
  isProviderInstalled: async () => true,
};

const findEnvKey = (name) =>
  Object.keys(process.env).find((key) => key.toLowerCase() === name.toLowerCase()) || name;

async function createFakeOpenCodeExecutable(binDir) {
  const scriptPath = path.join(binDir, 'opencode.js');
  await writeFile(scriptPath, `
const capturePath = process.env.OPENCODE_ARGS_CAPTURE;
if (capturePath) {
  require('node:fs').writeFileSync(capturePath, JSON.stringify({
    args: process.argv.slice(2),
    permissionEnv: process.env.OPENCODE_PERMISSION ?? null,
  }));
}

const events = [
  { type: 'text', sessionID: 'open-live-1', text: 'assistant response' },
  { type: 'step_finish', sessionID: 'open-live-1' },
];

for (const event of events) {
  console.log(JSON.stringify(event));
}
`, 'utf8');

  if (process.platform === 'win32') {
    const commandPath = path.join(binDir, 'opencode.cmd');
    await writeFile(commandPath, '@echo off\r\nnode "%~dp0opencode.js" %*\r\n', 'utf8');
    return;
  }

  const commandPath = path.join(binDir, 'opencode');
  await writeFile(commandPath, '#!/bin/sh\nnode "$(dirname "$0")/opencode.js" "$@"\n', 'utf8');
  await chmod(commandPath, 0o755);
}

test('spawnOpenCode emits session_created before normalized live messages for new sessions', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'opencode-cli-live-'));
  const argsCapturePath = path.join(tempRoot, 'opencode-args.json');
  const pathKey = findEnvKey('PATH');
  const pathExtKey = findEnvKey('PATHEXT');
  const previousPath = process.env[pathKey];
  const previousPathExt = process.env[pathExtKey];
  const previousArgsCapture = process.env.OPENCODE_ARGS_CAPTURE;
  const messages = [];
  const writer = {
    userId: null,
    sessionId: null,
    send(message) {
      messages.push(message);
    },
    setSessionId(sessionId) {
      this.sessionId = sessionId;
    },
  };

  try {
    await createFakeOpenCodeExecutable(tempRoot);
    process.env[pathKey] = `${tempRoot}${path.delimiter}${previousPath || ''}`;
    process.env.OPENCODE_ARGS_CAPTURE = argsCapturePath;
    if (process.platform === 'win32') {
      process.env[pathExtKey] = previousPathExt?.toUpperCase().includes('.CMD')
        ? previousPathExt
        : `.COM;.EXE;.BAT;.CMD${previousPathExt ? `;${previousPathExt}` : ''}`;
    }
    // The agent-command cache is process-lifetime; a test that mutates PATH
    // must drop it or the spawn resolves a previous test's fake binary.
    clearAgentCommandCache();

    await opencodeRuntime.run(
      'Hi',
      { cwd: tempRoot, model: 'github-copilot/gpt-5.6-terra' },
      writer,
      runtimeContext,
    );

    const sessionCreatedIndex = messages.findIndex((message) => message.kind === 'session_created');
    const assistantDeltaIndex = messages.findIndex((message) =>
      message.kind === 'stream_delta' && message.content === 'assistant response',
    );
    const streamEnd = messages.find((message) => message.kind === 'stream_end');
    const complete = messages.find((message) => message.kind === 'complete');

    assert.notEqual(sessionCreatedIndex, -1);
    assert.notEqual(assistantDeltaIndex, -1);
    assert.ok(sessionCreatedIndex < assistantDeltaIndex);
    assert.equal(messages[sessionCreatedIndex].newSessionId, 'open-live-1');
    assert.equal(writer.sessionId, 'open-live-1');
    assert.equal(streamEnd?.sessionId, 'open-live-1');
    assert.equal(complete?.sessionId, 'open-live-1');
    assert.equal(messages.some((message) => message.kind === 'error'), false);

    const capture = JSON.parse(await readFile(argsCapturePath, 'utf8'));
    const launchedArgs = capture.args;
    assert.ok(Array.isArray(launchedArgs));
    assert.deepEqual(launchedArgs.slice(0, 4), ['run', '--format', 'json', '--dir']);
    assert.equal(launchedArgs[4], tempRoot);
    assert.deepEqual(
      launchedArgs.slice(5, 7),
      ['--model', 'github-copilot/gpt-5.6-terra'],
    );
    // No permission mode requested → no permission flags and no env override.
    assert.equal(launchedArgs.includes('--auto'), false);
    assert.equal(launchedArgs.includes('--agent'), false);
    assert.equal(capture.permissionEnv, null);

    const attachmentOnlyCapturePath = path.join(tempRoot, 'opencode-attachment-only.json');
    process.env.OPENCODE_ARGS_CAPTURE = attachmentOnlyCapturePath;
    await opencodeRuntime.run(
      '',
      {
        cwd: tempRoot,
        files: [{
          path: path.join(tempRoot, 'brief.pdf'),
          name: 'brief.pdf',
          mimeType: 'application/pdf',
        }],
      },
      writer,
      runtimeContext,
    );
    const attachmentOnlyCapture = JSON.parse(await readFile(attachmentOnlyCapturePath, 'utf8'));
    const attachmentPrompt = attachmentOnlyCapture.args[attachmentOnlyCapture.args.length - 1];
    assert.match(attachmentPrompt, /<files_input>/);
    assert.match(attachmentPrompt, /brief\.pdf/);
  } finally {
    if (previousPath === undefined) {
      delete process.env[pathKey];
    } else {
      process.env[pathKey] = previousPath;
    }

    if (previousPathExt === undefined) {
      delete process.env[pathExtKey];
    } else {
      process.env[pathExtKey] = previousPathExt;
    }

    if (previousArgsCapture === undefined) {
      delete process.env.OPENCODE_ARGS_CAPTURE;
    } else {
      process.env.OPENCODE_ARGS_CAPTURE = previousArgsCapture;
    }

    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('resolveOpenCodePermissionOptions maps UI permission modes onto OpenCode controls', () => {
  assert.deepEqual(resolveOpenCodePermissionOptions('plan'), {
    args: ['--agent', 'plan'],
    env: {},
  });
  assert.deepEqual(resolveOpenCodePermissionOptions('bypassPermissions'), {
    args: ['--auto'],
    env: {},
  });
  assert.deepEqual(resolveOpenCodePermissionOptions('acceptEdits'), {
    args: [],
    env: { OPENCODE_PERMISSION: '{"edit":"allow"}' },
  });
  // default and anything unknown leave the user's own opencode config in charge.
  assert.deepEqual(resolveOpenCodePermissionOptions('default'), { args: [], env: {} });
  assert.deepEqual(resolveOpenCodePermissionOptions(undefined), { args: [], env: {} });
});

// opencode v2.2.5 rejects `--dir` on `run` with the exact stderr line below
// (measured dry-run, e2e-leg-report §3.3) and exits before any network. The
// runtime keeps `--dir` for Linux workspace ownership but must retry once
// without it when the CLI answers with that signature — cursor-style.
const DIR_FLAG_FAILURE_STDERR = 'ERROR Unrecognized flag: --dir in command opencode run';

async function createFakeOpenCodeExecutableWithScript(binDir, scriptBody) {
  const scriptPath = path.join(binDir, 'opencode.js');
  await writeFile(scriptPath, scriptBody, 'utf8');

  if (process.platform === 'win32') {
    const commandPath = path.join(binDir, 'opencode.cmd');
    await writeFile(commandPath, '@echo off\r\nnode "%~dp0opencode.js" %*\r\n', 'utf8');
    return;
  }

  const commandPath = path.join(binDir, 'opencode');
  await writeFile(commandPath, '#!/bin/sh\nnode "$(dirname "$0")/opencode.js" "$@"\n', 'utf8');
  await chmod(commandPath, 0o755);
}

async function prepareSpawningTest(t, scriptBody) {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'opencode-cli-retry-'));
  t.after(async () => {
    await rm(tempRoot, { recursive: true, force: true });
  });
  const pathKey = findEnvKey('PATH');
  const pathExtKey = findEnvKey('PATHEXT');
  const previousPath = process.env[pathKey];
  const previousPathExt = process.env[pathExtKey];
  const previousArgsCapture = process.env.OPENCODE_ARGS_CAPTURE;
  const previousRunState = process.env.OPENCODE_RUN_STATE;
  const argsCapturePath = path.join(tempRoot, 'opencode-args.jsonl');
  const runStatePath = path.join(tempRoot, 'opencode-run-state.txt');

  await createFakeOpenCodeExecutableWithScript(tempRoot, scriptBody);
  process.env[pathKey] = `${tempRoot}${path.delimiter}${previousPath || ''}`;
  process.env.OPENCODE_ARGS_CAPTURE = argsCapturePath;
  process.env.OPENCODE_RUN_STATE = runStatePath;
  if (process.platform === 'win32') {
    process.env[pathExtKey] = previousPathExt?.toUpperCase().includes('.CMD')
      ? previousPathExt
      : `.COM;.EXE;.BAT;.CMD${previousPathExt ? `;${previousPathExt}` : ''}`;
  }
  // The agent-command cache is process-lifetime; a test that mutates PATH
  // must drop it or the spawn resolves a previous test's fake binary.
  clearAgentCommandCache();

  return {
    tempRoot,
    argsCapturePath,
    cleanup: async () => {
      if (previousPath === undefined) {
        delete process.env[pathKey];
      } else {
        process.env[pathKey] = previousPath;
      }
      if (previousPathExt === undefined) {
        delete process.env[pathExtKey];
      } else {
        process.env[pathExtKey] = previousPathExt;
      }
      if (previousArgsCapture === undefined) {
        delete process.env.OPENCODE_ARGS_CAPTURE;
      } else {
        process.env.OPENCODE_ARGS_CAPTURE = previousArgsCapture;
      }
      if (previousRunState === undefined) {
        delete process.env.OPENCODE_RUN_STATE;
      } else {
        process.env.OPENCODE_RUN_STATE = previousRunState;
      }
      await rm(tempRoot, { recursive: true, force: true });
    },
  };
}

const makeWriter = (messages) => ({
  userId: null,
  sessionId: null,
  send(message) {
    messages.push(message);
  },
  setSessionId(sessionId) {
    this.sessionId = sessionId;
  },
});

test('spawnOpenCode retries once without --dir when the CLI rejects the flag', async (t) => {
  const warnMock = t.mock.method(console, 'warn', () => {});
  const { tempRoot, argsCapturePath, cleanup } = await prepareSpawningTest(t, `
const fs = require('node:fs');
let invocation = 1;
try { invocation = fs.readFileSync(process.env.OPENCODE_RUN_STATE, 'utf8') === '1' ? 2 : 1; } catch {}
fs.writeFileSync(process.env.OPENCODE_RUN_STATE, String(invocation));
if (process.env.OPENCODE_ARGS_CAPTURE) {
  fs.appendFileSync(process.env.OPENCODE_ARGS_CAPTURE, JSON.stringify({
    args: process.argv.slice(2),
    invocation,
  }) + '\\n');
}
if (invocation === 1) {
  console.error(${JSON.stringify(DIR_FLAG_FAILURE_STDERR)});
  process.exit(1);
}
for (const event of [
  { type: 'text', sessionID: 'open-retry-1', text: 'assistant response' },
  { type: 'step_finish', sessionID: 'open-retry-1' },
]) {
  console.log(JSON.stringify(event));
}
`);
  const messages = [];
  const writer = makeWriter(messages);

  try {
    await opencodeRuntime.run('Hi', { cwd: tempRoot }, writer, runtimeContext);

    const invocations = (await readFile(argsCapturePath, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(invocations.length, 2, 'exactly one retry, not a loop');

    const [first, second] = invocations.map((entry) => entry.args);
    assert.deepEqual(first.slice(0, 4), ['run', '--format', 'json', '--dir']);
    assert.equal(first[4], tempRoot);
    assert.ok(!second.includes('--dir'), 'the retry drops --dir');
    assert.deepEqual(second.slice(0, 3), ['run', '--format', 'json']);
    assert.equal(second[second.length - 1], 'Hi', 'the retry keeps the prompt');

    assert.equal(messages.find((message) => message.kind === 'complete')?.sessionId, 'open-retry-1');
    assert.equal(messages.some((message) => message.kind === 'error'), false,
      'the failed first attempt is not surfaced to the user when the retry succeeds');

    assert.equal(warnMock.mock.callCount(), 1, 'the degradation is warned exactly once');
    assert.ok(warnMock.mock.calls[0].arguments.join(' ').includes('--dir'));
  } finally {
    await cleanup();
  }
});

test('spawnOpenCode does not retry when the failure does not match the --dir signature', async (t) => {
  const warnMock = t.mock.method(console, 'warn', () => {});
  const { tempRoot, argsCapturePath, cleanup } = await prepareSpawningTest(t, `
const fs = require('node:fs');
fs.appendFileSync(process.env.OPENCODE_ARGS_CAPTURE, JSON.stringify({
  args: process.argv.slice(2),
}) + '\\n');
console.error('ERROR relay unreachable: connection refused');
process.exit(1);
`);
  const messages = [];
  const writer = makeWriter(messages);

  try {
    await assert.rejects(
      opencodeRuntime.run('Hi', { cwd: tempRoot }, writer, runtimeContext),
      /exited with code 1/,
    );

    const invocations = (await readFile(argsCapturePath, 'utf8'))
      .trim()
      .split('\n')
      .map((line) => JSON.parse(line));
    assert.equal(invocations.length, 1, 'an unrelated failure never spawns a second run');
    assert.equal(warnMock.mock.callCount(), 0, 'no degradation warning without the signature');
  } finally {
    await cleanup();
  }
});

test('spawnOpenCode passes permission mode flags and env to the CLI', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'opencode-cli-perms-'));
  const pathKey = findEnvKey('PATH');
  const pathExtKey = findEnvKey('PATHEXT');
  const previousPath = process.env[pathKey];
  const previousPathExt = process.env[pathExtKey];
  const previousArgsCapture = process.env.OPENCODE_ARGS_CAPTURE;
  const writer = {
    userId: null,
    sessionId: null,
    send() {},
    setSessionId(sessionId) {
      this.sessionId = sessionId;
    },
  };

  try {
    await createFakeOpenCodeExecutable(tempRoot);
    process.env[pathKey] = `${tempRoot}${path.delimiter}${previousPath || ''}`;
    if (process.platform === 'win32') {
      process.env[pathExtKey] = previousPathExt?.toUpperCase().includes('.CMD')
        ? previousPathExt
        : `.COM;.EXE;.BAT;.CMD${previousPathExt ? `;${previousPathExt}` : ''}`;
    }
    // The agent-command cache is process-lifetime; a test that mutates PATH
    // must drop it or the spawn resolves a previous test's fake binary.
    clearAgentCommandCache();

    const scenarios = [
      {
        permissionMode: 'plan',
        expectArgs: ['--agent', 'plan'],
        expectPermissionEnv: null,
      },
      {
        permissionMode: 'bypassPermissions',
        expectArgs: ['--auto'],
        expectPermissionEnv: null,
      },
      {
        permissionMode: 'acceptEdits',
        expectArgs: [],
        expectPermissionEnv: '{"edit":"allow"}',
      },
    ];

    for (const scenario of scenarios) {
      const argsCapturePath = path.join(tempRoot, `opencode-args-${scenario.permissionMode}.json`);
      process.env.OPENCODE_ARGS_CAPTURE = argsCapturePath;

      await opencodeRuntime.run(
        'Hi',
        { cwd: tempRoot, permissionMode: scenario.permissionMode },
        writer,
        runtimeContext,
      );

      const capture = JSON.parse(await readFile(argsCapturePath, 'utf8'));
      for (const expectedArg of scenario.expectArgs) {
        assert.ok(
          capture.args.includes(expectedArg),
          `${scenario.permissionMode}: expected "${expectedArg}" in ${JSON.stringify(capture.args)}`,
        );
      }
      // The prompt stays the last positional argument, after any permission flags.
      assert.equal(capture.args[capture.args.length - 1], 'Hi');
      assert.equal(capture.permissionEnv, scenario.expectPermissionEnv);
    }
  } finally {
    if (previousPath === undefined) {
      delete process.env[pathKey];
    } else {
      process.env[pathKey] = previousPath;
    }

    if (previousPathExt === undefined) {
      delete process.env[pathExtKey];
    } else {
      process.env[pathExtKey] = previousPathExt;
    }

    if (previousArgsCapture === undefined) {
      delete process.env.OPENCODE_ARGS_CAPTURE;
    } else {
      process.env.OPENCODE_ARGS_CAPTURE = previousArgsCapture;
    }

    await rm(tempRoot, { recursive: true, force: true });
  }
});
