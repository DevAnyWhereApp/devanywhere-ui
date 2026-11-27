import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { closeConnection, initializeDatabase, sessionsDb } from '@/modules/database/index.js';
import { handleChatConnection } from '@/modules/websocket/services/chat-websocket.service.js';
import { chatRunRegistry } from '@/modules/websocket/services/chat-run-registry.service.js';
import { handleShellConnection } from '@/modules/websocket/services/shell-websocket.service.js';
import { connectedClients } from '@/modules/websocket/services/websocket-state.service.js';

const PROVIDER_THREAD_ID = 'codex-thread-takeover';

function createFakeSocket() {
  const socket = new EventEmitter() as EventEmitter & {
    readyState: number;
    frames: string[];
    send: (data: string) => void;
  };
  socket.readyState = 1;
  socket.frames = [];
  socket.send = (data: string) => socket.frames.push(data);
  return socket;
}

function createFakePty() {
  return {
    killed: false,
    onData() {
      return { dispose: () => undefined };
    },
    onExit() {
      return { dispose: () => undefined };
    },
    write() {},
    resize() {},
    kill() {
      this.killed = true;
    },
  };
}

type RunCall = { provider: string; command: string; options: Record<string, unknown> };

/**
 * 一个持有 codex 线程的 Shell PTY + 一条 chat 会话，复刻 2026-08-14 demo 实锤场景：
 * Shell tab 的 codex resume TUI 常驻 PTY 持锁，chat 的 thread/resume 被 -32600 拒绝。
 * `assignProviderSessionId: false` 造出 provider_session_id 为 NULL 的全新会话（无锁可持）。
 */
async function withShellHoldingThread(
  options: { provider?: string; assignProviderSessionId?: boolean } = {},
  runTest: (context: {
    chatSocket: ReturnType<typeof createFakeSocket>;
    shellSocket: ReturnType<typeof createFakeSocket>;
    shellPty: ReturnType<typeof createFakePty>;
    runs: RunCall[];
  }) => Promise<void>,
): Promise<void> {
  const provider = options.provider ?? 'codex';
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'chat-codex-takeover-'));

  closeConnection();
  process.env.DATABASE_PATH = path.join(tempDirectory, 'auth.db');
  await initializeDatabase();

  const chatSocket = createFakeSocket();
  const shellSocket = createFakeSocket();
  const shellPty = createFakePty();
  const runs: RunCall[] = [];
  const sessionId = `takeover-${Date.now()}`;

  try {
    sessionsDb.createSession(sessionId, provider, tempDirectory, 'Takeover session');
    if (options.assignProviderSessionId !== false) {
      sessionsDb.assignProviderSessionId(sessionId, PROVIDER_THREAD_ID);
    }

    handleChatConnection(
      chatSocket as never,
      { user: { id: 1 } } as never,
      {
        runtime: {
          hasRuntime: () => true,
          run: async (runProvider: string, command: string, runOptions: Record<string, unknown>) => {
            runs.push({ provider: runProvider, command, options: runOptions });
          },
        } as never,
      },
    );

    // Shell tab 打开同一会话的 codex resume TUI，常驻 PTY 持有 thread-writer 锁。
    // 此时 ptySessionsMap 为空，spawn 前反向接管无目标、不等待。
    handleShellConnection(shellSocket as never, {
      resolveProviderSessionId: () => PROVIDER_THREAD_ID,
      spawnPty: () => shellPty as never,
    });
    shellSocket.emit(
      'message',
      JSON.stringify({
        type: 'init',
        projectPath: tempDirectory,
        sessionId,
        hasSession: true,
        provider: 'codex',
      }),
    );
    assert.equal(shellPty.killed, false);

    chatSocket.emit(
      'message',
      JSON.stringify({ type: 'chat.send', sessionId, content: 'hello from chat' }),
    );
    // The handler is async and the socket listener does not await it.
    await new Promise((resolve) => { setTimeout(resolve, 30); });

    await runTest({ chatSocket, shellSocket, shellPty, runs });
  } finally {
    connectedClients.clear();
    chatRunRegistry.clearAll();
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
}

test('chat.send on a codex session takes over the shell pty holding the same thread before the run', async () => {
  await withShellHoldingThread({}, async ({ shellSocket, shellPty, runs }) => {
    assert.equal(shellPty.killed, true);
    const noticeFrame = shellSocket.frames
      .map((frame) => JSON.parse(frame) as Record<string, unknown>)
      .find((frame) => typeof frame.data === 'string' && frame.data.includes('[DevAnyWhere]'));
    assert.ok(noticeFrame, 'the shell terminal is told why it was closed');
    assert.ok(
      (noticeFrame.data as string).includes(
        'This conversation was taken over by another DevAnyWhere client; this terminal has been closed (history preserved). Reopen Shell to reconnect.',
      ),
    );
    assert.equal(runs.length, 1);
    assert.equal(runs[0].provider, 'codex');
    assert.equal(runs[0].command, 'hello from chat');
  });
});

test('chat.send from another provider never touches a codex shell holding a thread', async () => {
  // 即使 provider_session_id 与项目路径都和持锁 PTY 相同，非 codex 会话也不得触发接管。
  await withShellHoldingThread({ provider: 'claude' }, async ({ shellPty, runs }) => {
    assert.equal(shellPty.killed, false);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].provider, 'claude');
  });
});

test('chat.send on a fresh codex session (no provider id yet) takes over nothing', async () => {
  // 新会话没有 provider 线程 id，chat 侧不接管——它的首轮由 runtime 全新开启。
  // 注意 createSession 会把 session_id 同时写进 provider_session_id，所以这里用
  // provider_session_id 恒 NULL 的 createAppSession 造「首轮未跑过」的行。
  const previousDatabasePath = process.env.DATABASE_PATH;
  const tempDirectory = await mkdtemp(path.join(os.tmpdir(), 'chat-codex-fresh-'));

  closeConnection();
  process.env.DATABASE_PATH = path.join(tempDirectory, 'auth.db');
  await initializeDatabase();

  const chatSocket = createFakeSocket();
  const shellSocket = createFakeSocket();
  const shellPty = createFakePty();
  const runs: RunCall[] = [];
  const sessionId = `takeover-fresh-${Date.now()}`;

  try {
    sessionsDb.createAppSession(sessionId, 'codex', tempDirectory);

    handleChatConnection(
      chatSocket as never,
      { user: { id: 1 } } as never,
      {
        runtime: {
          hasRuntime: () => true,
          run: async (runProvider: string, command: string, runOptions: Record<string, unknown>) => {
            runs.push({ provider: runProvider, command, options: runOptions });
          },
        } as never,
      },
    );

    // 同项目目录里恰好有一个别的 codex 会话的 PTY 持锁：路径同、线程 id 不同，绝不能被误杀。
    handleShellConnection(shellSocket as never, {
      resolveProviderSessionId: () => PROVIDER_THREAD_ID,
      spawnPty: () => shellPty as never,
    });
    shellSocket.emit(
      'message',
      JSON.stringify({
        type: 'init',
        projectPath: tempDirectory,
        sessionId: `${sessionId}-other`,
        hasSession: true,
        provider: 'codex',
      }),
    );

    chatSocket.emit(
      'message',
      JSON.stringify({ type: 'chat.send', sessionId, content: 'first turn' }),
    );
    await new Promise((resolve) => { setTimeout(resolve, 30); });

    assert.equal(shellPty.killed, false);
    assert.equal(runs.length, 1);
    assert.equal(runs[0].command, 'first turn');
  } finally {
    connectedClients.clear();
    chatRunRegistry.clearAll();
    closeConnection();
    if (previousDatabasePath === undefined) {
      delete process.env.DATABASE_PATH;
    } else {
      process.env.DATABASE_PATH = previousDatabasePath;
    }
    await rm(tempDirectory, { recursive: true, force: true });
  }
});
