import assert from 'node:assert/strict';
import { chmod, mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { clearAgentCommandCache } from '@/shared/login-shell-command.js';

import {
  buildZcodeSpawnPlan,
  getZcodeRuntimeDebugCounters,
  resolveZcodePermissionMode,
  zcodeRuntime,
} from '../list/zcode/zcode-runtime.provider.js';

const runtimeContext = {
  resolveProviderSessionId: (sessionId) => sessionId || null,
  resolveResumeModel: async (_sessionId, requestedModel) => requestedModel || undefined,
  getProviderModels: async () => ({ OPTIONS: [], DEFAULT: '' }),
  normalizeMessage: () => [],
  isProviderInstalled: async () => true,
};

const findEnvKey = (name) =>
  Object.keys(process.env).find((key) => key.toLowerCase() === name.toLowerCase()) || name;

/**
 * Fake zcode executable, harness shape shared with the opencode runtime test.
 * The node script records the spawn argv and the builtin-config env so tests
 * can assert the exact CLI contract, and plays one of three scenarios:
 * - default:          a fixed stream-json NDJSON sample (session.updated,
 *                     turn.started, an unknown future event type, then a result
 *                     line carrying the assistant response and usage), exit 0.
 * - select-model:     writes the measured headless failure to stderr and exits 1.
 * - result-then-fail: the default stream (result line included) followed by a
 *                     stderr line and a non-zero exit — the review finding's
 *                     exact shape: result first, failure only at close.
 */
async function createFakeZcodeExecutable(binDir) {
  const scriptPath = path.join(binDir, 'zcode.js');
  await writeFile(scriptPath, `
const fs = require('node:fs');
const capturePath = process.env.ZCODE_ARGS_CAPTURE;
if (capturePath) {
  fs.writeFileSync(capturePath, JSON.stringify({
    args: process.argv.slice(2),
    builtinConfigEnv: process.env.ZCODE_BUILTIN_PROVIDER_CONFIG_FILE ?? null,
  }));
}

if (process.env.ZCODE_FAKE_SCENARIO === 'select-model') {
  process.stderr.write((process.env.ZCODE_FAKE_MODEL_HINT || 'Select a model before sending a message') + '\\n');
  // The raw stack below is meant to be a LATE chunk — the test pins that chunks arriving after the
  // select-model detection are suppressed. Two back-to-back writes can coalesce into a single pipe
  // read on a slow runner (CI 2026-12-10: suppressedStderrChunks stayed 0), leaving nothing later to
  // suppress. Give the parent time to read the first write on its own before writing the rest.
  setTimeout(() => {
    process.stderr.write('APICallError [AI_APICallError]: turn failed\\n    at zcode.cjs:2092:23387\\n');
    process.exit(1);
  }, 200);
}

function printDefaultStream() {
  const sessionId = 'sess_live_1';
  const envelope = (type, payload, seq) => ({
    eventId: 'ev-' + seq,
    payload,
    seq,
    sessionId,
    timestamp: 1793903459829,
    traceId: 'trace_1',
    turnId: 'turn_1',
    type,
  });

  const events = [
    envelope('session.updated', { hookEventName: 'SessionStart', hookIndex: 0 }, 1),
    envelope('turn.started', { turnNumber: 0, input: 'Hi' }, 2),
    envelope('some.future.event', { brandNew: true }, 3),
  ];
  for (const event of events) {
    console.log(JSON.stringify(event));
  }
  console.log(JSON.stringify({
    ...envelope('result', {}, 4),
    response: { content: [{ type: 'text', text: 'assistant response text' }] },
    usage: { inputTokens: 12, outputTokens: 34 },
  }));
}

printDefaultStream();

if (process.env.ZCODE_FAKE_SCENARIO === 'result-then-fail') {
  // The result line already went out; the process still fails afterwards.
  process.stderr.write('simulated late failure: engine stopped after result\\n');
  process.exit(1);
}
`, 'utf8');

  if (process.platform === 'win32') {
    const commandPath = path.join(binDir, 'zcode.cmd');
    await writeFile(commandPath, '@echo off\r\nnode "%~dp0zcode.js" %*\r\n', 'utf8');
    return;
  }

  const commandPath = path.join(binDir, 'zcode');
  await writeFile(commandPath, '#!/bin/sh\nnode "$(dirname "$0")/zcode.js" "$@"\n', 'utf8');
  await chmod(commandPath, 0o755);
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

/** Restores the mutated env keys no matter how a test ends. */
function createEnvGuard() {
  const pathKey = findEnvKey('PATH');
  const pathExtKey = findEnvKey('PATHEXT');
  const saved = {
    path: process.env[pathKey],
    pathExt: process.env[pathExtKey],
    capture: process.env.ZCODE_ARGS_CAPTURE,
    scenario: process.env.ZCODE_FAKE_SCENARIO,
    modelHint: process.env.ZCODE_FAKE_MODEL_HINT,
  };
  return {
    prependPath(binDir) {
      process.env[pathKey] = `${binDir}${path.delimiter}${saved.path || ''}`;
      if (process.platform === 'win32') {
        process.env[pathExtKey] = saved.pathExt?.toUpperCase().includes('.CMD')
          ? saved.pathExt
          : `.COM;.EXE;.BAT;.CMD${saved.pathExt ? `;${saved.pathExt}` : ''}`;
      }
      // The agent-command cache is process-lifetime; a test that mutates PATH
      // must drop it or the spawn resolves a previous binary.
      clearAgentCommandCache();
    },
    async restore() {
      if (saved.path === undefined) {
        delete process.env[pathKey];
      } else {
        process.env[pathKey] = saved.path;
      }
      if (saved.pathExt === undefined) {
        delete process.env[pathExtKey];
      } else {
        process.env[pathExtKey] = saved.pathExt;
      }
      if (saved.capture === undefined) {
        delete process.env.ZCODE_ARGS_CAPTURE;
      } else {
        process.env.ZCODE_ARGS_CAPTURE = saved.capture;
      }
      if (saved.scenario === undefined) {
        delete process.env.ZCODE_FAKE_SCENARIO;
      } else {
        process.env.ZCODE_FAKE_SCENARIO = saved.scenario;
      }
      if (saved.modelHint === undefined) {
        delete process.env.ZCODE_FAKE_MODEL_HINT;
      } else {
        process.env.ZCODE_FAKE_MODEL_HINT = saved.modelHint;
      }
      clearAgentCommandCache();
    },
  };
}

test('zcode runtime spawns the stream-json argv contract, backfills the session id, and completes exactly once', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-cli-live-'));
  const envGuard = createEnvGuard();
  const writer = createWriter();

  try {
    await createFakeZcodeExecutable(tempRoot);
    envGuard.prependPath(tempRoot);

    const argsCapturePath = path.join(tempRoot, 'zcode-args-new.json');
    process.env.ZCODE_ARGS_CAPTURE = argsCapturePath;
    await zcodeRuntime.run('Hi', { cwd: tempRoot }, writer, runtimeContext);

    // Spawn contract: exact argv, nothing injected for the standalone CLI.
    const capture = JSON.parse(await readFile(argsCapturePath, 'utf8'));
    assert.deepEqual(capture.args, [
      '--prompt', 'Hi',
      '--cwd', tempRoot,
      '--mode', 'build',
      '--output-format', 'stream-json',
      '--no-color',
    ]);
    assert.equal(capture.builtinConfigEnv, null);

    // Session backfill: first event's sessionId reaches the writer and the
    // session-created nav event precedes everything else the client needs.
    const sessionCreatedIndex = writer.messages.findIndex((message) => message.kind === 'session_created');
    assert.notEqual(sessionCreatedIndex, -1);
    const completeIndex = writer.messages.findIndex((message) => message.kind === 'complete');
    assert.ok(sessionCreatedIndex < completeIndex);
    assert.equal(writer.messages[sessionCreatedIndex].newSessionId, 'sess_live_1');
    assert.equal(writer.messages[sessionCreatedIndex].provider, 'zcode');
    assert.equal(writer.sessionId, 'sess_live_1');

    // The result line's response field becomes exactly one assistant text row.
    const textRows = writer.messages.filter((message) => message.kind === 'text');
    assert.equal(textRows.length, 1);
    assert.equal(textRows[0].content, 'assistant response text');
    assert.equal(textRows[0].sessionId, 'sess_live_1');

    // Usage rides along as the status event the composer counter already renders.
    const tokenBudget = writer.messages.find((message) => message.kind === 'status' && message.text === 'token_budget');
    assert.ok(tokenBudget);
    assert.equal(tokenBudget.tokenBudget.used, 46);
    assert.equal(tokenBudget.sessionId, 'sess_live_1');

    // Unknown event types must not crash or fabricate UI rows.
    assert.equal(writer.messages.some((message) => message.kind === 'error'), false);
    assert.ok(getZcodeRuntimeDebugCounters().skippedEventTypes['some.future.event'] >= 1);

    // Exactly one terminal complete for the run.
    const completions = writer.messages.filter((message) => message.kind === 'complete');
    assert.equal(completions.length, 1);
    assert.equal(completions[0].exitCode, 0);
    assert.equal(completions[0].sessionId, 'sess_live_1');
    assert.equal(completions[0].provider, 'zcode');

    // Resume: a known provider-native session id rides as --resume and the
    // session-created nav event is suppressed (nothing new was created).
    const resumeWriter = createWriter();
    const resumeCapturePath = path.join(tempRoot, 'zcode-args-resume.json');
    process.env.ZCODE_ARGS_CAPTURE = resumeCapturePath;
    await zcodeRuntime.run(
      'Follow up',
      { cwd: tempRoot, sessionId: 'sess_resume_9' },
      resumeWriter,
      runtimeContext,
    );

    const resumeCapture = JSON.parse(await readFile(resumeCapturePath, 'utf8'));
    assert.deepEqual(resumeCapture.args, [
      '--resume', 'sess_resume_9',
      '--prompt', 'Follow up',
      '--cwd', tempRoot,
      '--mode', 'build',
      '--output-format', 'stream-json',
      '--no-color',
    ]);
    assert.equal(resumeWriter.messages.some((message) => message.kind === 'session_created'), false);
    assert.equal(resumeWriter.messages.filter((message) => message.kind === 'complete').length, 1);
  } finally {
    await envGuard.restore();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('resolveZcodePermissionMode maps the UI permission modes onto ZCode modes', () => {
  assert.equal(resolveZcodePermissionMode('plan'), 'plan');
  assert.equal(resolveZcodePermissionMode('bypassPermissions'), 'yolo');
  assert.equal(resolveZcodePermissionMode('default'), 'build');
  assert.equal(resolveZcodePermissionMode('acceptEdits'), 'edit');
  // Unknown names fall back to build, like the documented mapping table.
  assert.equal(resolveZcodePermissionMode('guarded'), 'build');
  assert.equal(resolveZcodePermissionMode(undefined), 'build');
});

test('buildZcodeSpawnPlan runs the bundled runtime through node with the builtin-provider config env merged', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-bundle-plan-'));
  try {
    const runtimePath = path.join(tempRoot, 'glm', 'zcode.cjs');
    const configPath = path.join(tempRoot, 'config', 'provider', 'zcode-builtin.json');
    await mkdir(path.dirname(runtimePath), { recursive: true });
    await mkdir(path.dirname(configPath), { recursive: true });
    await writeFile(runtimePath, 'module.exports = {};\n', 'utf8');
    await writeFile(configPath, '{}\n', 'utf8');

    const plan = buildZcodeSpawnPlan(
      { available: true, source: 'bundled', executablePath: runtimePath },
      { INHERITED: 'yes' },
    );

    assert.equal(plan.file, process.execPath);
    assert.deepEqual(plan.argsPrefix, [runtimePath]);
    assert.equal(plan.env.INHERITED, 'yes');
    assert.equal(plan.env.ZCODE_BUILTIN_PROVIDER_CONFIG_FILE, configPath);
    assert.equal(plan.found, true);
  } finally {
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('buildZcodeSpawnPlan delegates the standalone CLI resolution to the shared agent spawn planner', () => {
  const plan = buildZcodeSpawnPlan(
    { available: true, source: 'login-shell', executablePath: '/opt/zcode/bin/zcode' },
    { INHERITED: 'yes' },
  );

  assert.equal(typeof plan.file, 'string');
  assert.ok(Array.isArray(plan.argsPrefix));
  assert.equal(plan.env.INHERITED, 'yes');
});

test('a stderr "Select a model" failure surfaces as a readable message plus one failure complete', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-cli-model-'));
  const envGuard = createEnvGuard();

  try {
    await createFakeZcodeExecutable(tempRoot);
    envGuard.prependPath(tempRoot);
    process.env.ZCODE_FAKE_SCENARIO = 'select-model';

    // Both measured CLI wordings must reach the readable-failure path:
    // the spike build (fact 6, 2026-11-06) and the dev-win real-machine
    // build (2026-11-07) differ in how the sentence ends.
    for (const modelHint of [
      'Select a model before sending a message',
      'Select a model before continuing',
    ]) {
      const writer = createWriter();
      process.env.ZCODE_FAKE_MODEL_HINT = modelHint;

      await assert.rejects(
        zcodeRuntime.run('Hi', { cwd: tempRoot }, writer, runtimeContext),
        /ZCode CLI exited with code 1/,
      );

      // The user gets guidance instead of the raw stack, and the raw stack is
      // suppressed after the special case fires.
      const errors = writer.messages.filter((message) => message.kind === 'error');
      assert.equal(errors.length, 1, `expected exactly one error for "${modelHint}"`);
      assert.match(errors[0].content, /ZCode/);
      assert.match(errors[0].content, /model/i);
      assert.doesNotMatch(errors[0].content, /APICallError/);
      assert.ok(getZcodeRuntimeDebugCounters().suppressedStderrChunks >= 1);

      // Exactly one failure complete, even though the process also exits non-zero.
      const completions = writer.messages.filter((message) => message.kind === 'complete');
      assert.equal(completions.length, 1);
      assert.equal(completions[0].exitCode, 1);
      assert.equal(completions[0].success, false);
    }
  } finally {
    await envGuard.restore();
    await rm(tempRoot, { recursive: true, force: true });
  }
});

test('a result line followed by a non-zero exit ends as one failure complete, not a premature success', async () => {
  const tempRoot = await mkdtemp(path.join(os.tmpdir(), 'zcode-cli-late-fail-'));
  const envGuard = createEnvGuard();
  const writer = createWriter();

  try {
    await createFakeZcodeExecutable(tempRoot);
    envGuard.prependPath(tempRoot);
    process.env.ZCODE_FAKE_SCENARIO = 'result-then-fail';

    await assert.rejects(
      zcodeRuntime.run('Hi', { cwd: tempRoot }, writer, runtimeContext),
      /ZCode CLI exited with code 1/,
    );

    // The result line alone must not end the run as a success: the assistant
    // text and usage only surface when close knows the process succeeded.
    assert.equal(writer.messages.some((message) => message.kind === 'text'), false);
    assert.equal(writer.messages.some((message) => message.kind === 'status'), false);

    // The stderr chunk still surfaces live as the raw error row (existing
    // stderr behavior, no select-model special case here).
    const errors = writer.messages.filter((message) => message.kind === 'error');
    assert.equal(errors.length, 1);
    assert.match(errors[0].content, /simulated late failure/);

    // Exactly one terminal complete, and it is the failure one — carrying the
    // cached result response and a stderr summary instead of success: true.
    const completions = writer.messages.filter((message) => message.kind === 'complete');
    assert.equal(completions.length, 1);
    assert.equal(completions[0].exitCode, 1);
    assert.equal(completions[0].success, false);
    assert.equal(completions[0].aborted, false);
    assert.equal(completions[0].responseText, 'assistant response text');
    assert.match(completions[0].stderrSummary, /simulated late failure/);
  } finally {
    await envGuard.restore();
    await rm(tempRoot, { recursive: true, force: true });
  }
});
