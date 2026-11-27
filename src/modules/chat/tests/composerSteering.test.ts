import assert from 'node:assert/strict';

import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, test, vi } from 'vitest';

import { i18n } from '@/modules/i18n';
import { useChatComposerState } from '@/modules/chat/hooks/useChatComposerState';
import { resetChatDrafts } from '@/shared/chatDrafts';
import type { ChatMessage, PermissionMode, Project, ProjectSession } from '@/shared/types';

/**
 * Steering: while a turn runs, the queued card's steer action sends the
 * message into that turn (`chat.steer`) instead of waiting for the turn to
 * end. The composer sends it, shows it as a card until the agent reads it,
 * and handles the two ways it can fail to land: the turn had already ended
 * (refused → back into the queue) and the run stopped before the agent read
 * it (→ back into the composer).
 */

type StoredQueued = { content: string; options?: Record<string, unknown>; attachments: unknown[] };
type StoredDraft = { text: string; queuedMessage: StoredQueued | null };

const PROJECT: Project = { projectId: 'project-1', displayName: 'Project One', fullPath: '/tmp/project-one' };
const SESSION_1: ProjectSession = { id: 'session-1' };
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

let server: Map<string, StoredDraft>;

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status,
  headers: { 'Content-Type': 'application/json' },
});

const dropIfEmpty = (scope: string) => {
  const draft = server.get(scope);
  if (draft && !draft.text && !draft.queuedMessage) {
    server.delete(scope);
  }
};

// The drafts and upload endpoints, as the server implements them.
const fakeServer = async (url: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const path = String(url);
  const method = init?.method ?? 'GET';
  const body = init?.body && typeof init.body === 'string' ? JSON.parse(init.body) as Record<string, unknown> : {};
  const scope = String(body.scope ?? '');

  if (path.includes('/api/assets/files')) {
    const form = init?.body instanceof FormData ? init.body : new FormData();
    const files = form.getAll('files') as File[];
    return json({ attachments: files.map((file) => ({ name: file.name, path: `/uploads/${file.name}` })) });
  }

  if (path.endsWith('/api/user/drafts/queued-message')) {
    if (method === 'POST') {
      const message = body.queuedMessage as StoredQueued;
      const current = server.get(scope) ?? { text: '', queuedMessage: null };
      const waiting = current.queuedMessage;
      const queuedMessage: StoredQueued = waiting
        ? {
            content: [waiting.content, message.content].filter((part) => part.trim()).join('\n\n'),
            options: message.options ?? waiting.options,
            attachments: [...waiting.attachments, ...(message.attachments ?? [])],
          }
        : { content: message.content, options: message.options, attachments: message.attachments ?? [] };
      server.set(scope, { ...current, queuedMessage });
      return json({ success: true, queuedMessage, appended: Boolean(waiting) });
    }
    if (method === 'DELETE') {
      const current = server.get(scope);
      if (current) {
        server.set(scope, { ...current, queuedMessage: null });
        dropIfEmpty(scope);
      }
      return json({ success: true });
    }
  }

  if (path.endsWith('/api/user/drafts')) {
    if (method === 'GET') {
      return json({ success: true, drafts: [...server].map(([draftScope, draft]) => ({ scope: draftScope, ...draft })) });
    }
    if (method === 'PUT') {
      const text = typeof body.text === 'string' ? body.text : '';
      const current = server.get(scope) ?? { text: '', queuedMessage: null };
      server.set(scope, body.queuedMessage === undefined
        ? { ...current, text }
        : { text, queuedMessage: (body.queuedMessage as StoredQueued | null) ?? null });
      dropIfEmpty(scope);
      return json({ success: true });
    }
    if (method === 'DELETE') {
      server.delete(scope);
      return json({ success: true });
    }
  }

  return json([]);
};

type Props = { isLoading: boolean; supportsSteering: boolean };

const render = (initialProps: Partial<Props> = {}) => {
  const sent: Array<Record<string, unknown>> = [];
  const view = renderHook(
    ({ isLoading, supportsSteering }: Props) => useChatComposerState({
      selectedProject: PROJECT,
      selectedSession: SESSION_1,
      currentSessionId: SESSION_1.id ?? null,
      provider: 'claude',
      permissionMode: 'default',
      cyclePermissionMode: () => undefined,
      resolvePermissionModeForProvider: () => 'default' as PermissionMode,
      currentProviderModel: 'model-1',
      currentProviderEffort: 'medium',
      isLoading,
      canAbortSession: false,
      tokenBudget: null,
      sendMessage: (message) => { sent.push(message as Record<string, unknown>); },
      supportsSteering,
      scrollToBottom: () => undefined,
      addMessage: (_message: ChatMessage) => undefined,
      setIsUserScrolledUp: () => undefined,
      setPendingPermissionRequests: () => undefined,
    }),
    { initialProps: { isLoading: true, supportsSteering: true, ...initialProps } },
  );
  return { view, sent };
};

type View = ReturnType<typeof render>['view'];

/** Types the message, queues it the ordinary way, then steers it. */
const queueThenSteer = async (view: View, text: string, files: File[] = []) => {
  await act(async () => {
    view.result.current.setInput(text);
    view.result.current.setAttachedFiles(files);
  });
  await act(async () => {
    await view.result.current.handleSubmit({ preventDefault: () => undefined } as never);
  });
  await act(async () => {
    view.result.current.steerQueuedDraft();
  });
};

const steerFrames = (sent: Array<Record<string, unknown>>) => sent.filter((frame) => frame.type === 'chat.steer');
const queuedOnServer = (scope = 'session-1') => server.get(scope)?.queuedMessage ?? null;

beforeEach(() => {
  server = new Map();
  resetChatDrafts();
  vi.stubGlobal('fetch', vi.fn(fakeServer));
  return i18n.changeLanguage('en');
});

afterEach(() => {
  vi.unstubAllGlobals();
  resetChatDrafts();
});

test('steering the queued message sends it into the running turn and empties the queue', async () => {
  const { view, sent } = render();

  await queueThenSteer(view, 'use the other file', [new File(['x'], 'notes.txt', { type: 'text/plain' })]);

  const frames = steerFrames(sent);
  assert.equal(frames.length, 1);
  assert.equal(frames[0].sessionId, 'session-1');
  assert.equal(frames[0].content, 'use the other file');
  assert.match(String(frames[0].messageId), UUID_PATTERN, 'the id becomes its transcript uuid');
  assert.deepEqual((frames[0].options as Record<string, unknown>).attachments, [{ name: 'notes.txt', path: '/uploads/notes.txt' }]);

  assert.equal(queuedOnServer(), null, 'the dispatcher must not send what the agent is about to be handed');
  assert.equal(view.result.current.queuedDraft, null);
  assert.deepEqual(
    view.result.current.pendingSteers.map((steer) => [steer.content, steer.status]),
    [['use the other file', 'sending']],
  );
});

test('the card follows the message: accepted, then gone once the agent reads it', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'change course');
  const messageId = String(steerFrames(sent)[0].messageId);

  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'accepted'));
  assert.equal(view.result.current.pendingSteers[0]?.status, 'accepted');

  // Another user message (some other id) is not this one.
  act(() => view.result.current.handleSteerOutcome('session-1', 'some-other-id', 'delivered'));
  assert.equal(view.result.current.pendingSteers.length, 1);

  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'delivered'));
  assert.deepEqual(view.result.current.pendingSteers, []);
});

test('a message with images is recognised by the parts its echo is split into', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'look at this');
  const messageId = String(steerFrames(sent)[0].messageId);

  act(() => view.result.current.handleSteerOutcome('session-1', `${messageId}_text_0`, 'delivered'));
  assert.deepEqual(view.result.current.pendingSteers, []);
});

test('a steer refused because the turn had ended goes back into the queue, leaving what was typed since', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'one more thing');
  const messageId = String(steerFrames(sent)[0].messageId);
  await act(async () => { view.result.current.setInput('half-typed'); });

  await act(async () => {
    view.result.current.handleSteerOutcome('session-1', messageId, 'refused');
  });
  await waitFor(() => assert.equal(queuedOnServer()?.content, 'one more thing'));

  assert.deepEqual(view.result.current.pendingSteers, []);
  assert.equal(view.result.current.queuedDraft?.content, 'one more thing', 'the card is back');
  assert.equal(view.result.current.input, 'half-typed', 'the composer is not touched');
});

test('a run that ends with an accepted message unread puts it back in the composer', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'stop after this file');
  const messageId = String(steerFrames(sent)[0].messageId);
  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'accepted'));
  await act(async () => { view.result.current.setInput('typed since'); });

  // The user pressed stop before the agent reached a tool call.
  view.rerender({ isLoading: false, supportsSteering: true });

  assert.deepEqual(view.result.current.pendingSteers, []);
  assert.equal(view.result.current.input, 'stop after this file\n\ntyped since');
  assert.equal(queuedOnServer(), null, 'not sent behind the user\'s back after a stop');
});

test('a message the agent read before the run ended is not restored', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'noted');
  const messageId = String(steerFrames(sent)[0].messageId);
  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'accepted'));
  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'delivered'));

  view.rerender({ isLoading: false, supportsSteering: true });

  assert.equal(view.result.current.input, '');
});

test('a provider that cannot steer leaves the queued message alone', async () => {
  const { view, sent } = render({ supportsSteering: false });
  await act(async () => {
    view.result.current.setInput('after this');
  });
  await act(async () => {
    await view.result.current.handleSubmit({ preventDefault: () => undefined } as never);
  });

  await act(async () => {
    view.result.current.steerQueuedDraft();
  });

  assert.equal(steerFrames(sent).length, 0);
  assert.equal(queuedOnServer()?.content, 'after this', 'the queue is untouched');
  assert.deepEqual(view.result.current.pendingSteers, []);
});

test('a queued message sent by the steer keeps its browser files for editing if the run ends with it unread', async () => {
  const { view, sent } = render();
  await queueThenSteer(view, 'edit me later', [new File(['x'], 'notes.txt', { type: 'text/plain' })]);
  const messageId = String(steerFrames(sent)[0].messageId);
  act(() => view.result.current.handleSteerOutcome('session-1', messageId, 'accepted'));

  view.rerender({ isLoading: false, supportsSteering: true });

  assert.equal(view.result.current.input, 'edit me later');
  assert.equal(view.result.current.attachedFiles.length, 1, 'the attachment comes back with the text');
});
