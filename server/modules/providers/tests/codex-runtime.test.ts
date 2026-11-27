import assert from 'node:assert/strict';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { Codex } from '@openai/codex-sdk';
import type { Thread, ThreadOptions } from '@openai/codex-sdk';

import { codexRuntime, queryCodex } from '@/modules/providers/list/codex/codex-runtime.provider.js';

/**
 * The cwd guard must reject a deleted/moved project directory before the Codex
 * CLI is launched: otherwise posix_spawn fails with ENOENT and the SDK reports
 * a misleading "native binary failed to launch" error.
 */
test('queryCodex reports a missing working directory instead of spawning codex', async () => {
  const sent: unknown[] = [];
  const writer = {
    isWebSocketWriter: true,
    send: (data: unknown) => {
      sent.push(data);
    },
  };
  const context = {
    resolveProviderSessionId: () => undefined,
    resolveResumeModel: async (_sessionId: unknown, model: unknown) => model,
    getProviderModels: async () => ({ OPTIONS: [], DEFAULT: 'gpt-5.6-sol' }),
    normalizeMessage: (raw: unknown) => [raw],
    isProviderInstalled: async () => true,
  };

  const missingDirectory = path.join(os.tmpdir(), 'dva-codex-cwd-guard-nonexistent');
  await queryCodex('hello', { cwd: missingDirectory }, writer, context);

  const payload = JSON.stringify(sent);
  assert.match(payload, new RegExp(`Project directory does not exist: ${missingDirectory.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  assert.match(payload, /Remove and re-add the project, or restore the directory/);
});

/**
 * The permission-mode matrix pins the thread-options contract: every supported
 * (and unknown/omitted) mode must map to a launchable approval policy. The
 * retired `untrusted` policy must never be sent — current Codex CLI versions
 * reject it at startup — so the `default` fallback maps to `on-request` while
 * keeping the workspace sandbox.
 */
for (const resumed of [false, true]) {
  for (const permissionMode of [undefined, 'default', 'unknown', 'acceptEdits', 'bypassPermissions']) {
    test(`Codex ${resumed ? 'resumes' : 'starts'} with supported permissions (${permissionMode ?? 'omitted'})`, async (t) => {
      let capturedOptions: ThreadOptions | undefined;
      let capturedPrompt: unknown;
      const messages: unknown[] = [];
      const thread = {
        id: 'native-thread',
        async runStreamed(prompt: unknown) {
          capturedPrompt = prompt;
          return {
            events: (async function* () {
              yield { type: 'thread.started', thread_id: 'native-thread' };
            })(),
          };
        },
      } as unknown as Thread;

      const start = t.mock.method(Codex.prototype, 'startThread', (options?: ThreadOptions) => {
        capturedOptions = options;
        return thread;
      });
      const resume = t.mock.method(Codex.prototype, 'resumeThread', (id: string, options?: ThreadOptions) => {
        assert.equal(id, 'native-thread');
        capturedOptions = options;
        return thread;
      });
      const context = {
        resolveProviderSessionId: () => (resumed ? 'native-thread' : null),
        resolveResumeModel: async () => 'test-model',
        getProviderModels: async () => ({ OPTIONS: [], DEFAULT: 'test-model' }),
        normalizeMessage: () => [],
        isProviderInstalled: async () => true,
      };

      await codexRuntime.run('hey there', {
        sessionId: resumed ? 'app-session' : undefined,
        permissionMode,
        cwd: process.cwd(),
      }, { isWebSocketWriter: true, send: (message: unknown) => { messages.push(message); } }, context);

      assert.equal(start.mock.callCount(), resumed ? 0 : 1);
      assert.equal(resume.mock.callCount(), resumed ? 1 : 0);
      assert.equal(capturedPrompt, 'hey there');
      assert.equal(capturedOptions?.sandboxMode, permissionMode === 'bypassPermissions' ? 'danger-full-access' : 'workspace-write');
      assert.equal(capturedOptions?.approvalPolicy, permissionMode === 'acceptEdits' || permissionMode === 'bypassPermissions' ? 'never' : 'on-request');
      assert.ok(messages.some((message: any) => message.kind === 'complete' && message.exitCode === 0));
      assert.ok(!messages.some((message: any) => message.kind === 'error'));
    });
  }
}

for (const command of ['', '  \n\t']) {
  test(`Codex supplies a prompt for an image-only turn (${JSON.stringify(command)})`, async (t) => {
    let capturedPrompt: unknown;
    const imagePath = path.join(process.cwd(), 'public', 'favicon.png');
    const thread = {
      id: 'native-thread',
      async runStreamed(prompt: unknown) {
        capturedPrompt = prompt;
        return { events: (async function* () {
          yield { type: 'thread.started', thread_id: 'native-thread' };
        })() };
      },
    } as unknown as Thread;

    t.mock.method(Codex.prototype, 'startThread', () => thread);
    const context = {
      resolveProviderSessionId: () => null,
      resolveResumeModel: async () => 'test-model',
      getProviderModels: async () => ({ OPTIONS: [], DEFAULT: 'test-model' }),
      normalizeMessage: () => [],
      isProviderInstalled: async () => true,
    };

    await codexRuntime.run(command, {
      cwd: process.cwd(),
      images: [{ path: imagePath, mimeType: 'image/png' }],
    }, { isWebSocketWriter: true, send: () => {} }, context);

    assert.deepEqual(capturedPrompt, [
      { type: 'text', text: 'Please analyze the attached image(s).' },
      { type: 'local_image', path: imagePath },
    ]);
  });
}
