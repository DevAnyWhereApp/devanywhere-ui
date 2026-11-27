import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { WebSocket } from 'ws';

import { listDiscoveredShells } from '@/modules/websocket/services/shell-discovery.service.js';
import { handleShellConnection } from '@/modules/websocket/services/shell-websocket.service.js';

// Terminal v2 multi-tab: an `interactiveTag` on the interactive plain init
// namespaces the `plain_` session key per TAB, so two tabs on the same project
// + shell are two independent PTYs, and a `close` message terminates a tab's
// PTY right away instead of idling out the 30-minute reap window.

// The PTY session map is module-global and persists for 30 minutes, so every
// test spawns inside its own temp project directory — otherwise a later test
// would reattach to an earlier test's plain session instead of spawning a
// fresh PTY.
function createTempProjectDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'terminal-v2-'));
}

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
    cols: 80,
    rows: 24,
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

type SpawnCall = {
  shell: string;
  args: string | string[];
  pty: ReturnType<typeof createFakePty>;
};

function createSpawnRecorder(): {
  calls: SpawnCall[];
  dependencies: {
    resolveProviderSessionId: () => null;
    spawnPty: (shell: string, args: string | string[], options: { env?: NodeJS.ProcessEnv }) => never;
  };
} {
  const calls: SpawnCall[] = [];
  const dependencies = {
    resolveProviderSessionId: () => null,
    spawnPty: (shell: string, args: string | string[], options: { env?: NodeJS.ProcessEnv }) => {
      const pty = createFakePty();
      calls.push({ shell, args, pty });
      return pty as never;
    },
  };
  return { calls, dependencies };
}

function initInteractivePlain(
  socket: EventEmitter,
  projectPath: string,
  shellId: string,
  interactiveTag?: string,
): void {
  socket.emit(
    'message',
    JSON.stringify({
      type: 'init',
      projectPath,
      provider: 'plain-shell',
      isPlainShell: true,
      mode: 'interactive',
      shellId,
      ...(interactiveTag === undefined ? {} : { interactiveTag }),
    }),
  );
}

function sendClose(socket: EventEmitter): void {
  socket.emit('message', JSON.stringify({ type: 'close' }));
}

function framesOf(socket: { frames: string[] }): Array<Record<string, unknown>> {
  return socket.frames.map((frame) => JSON.parse(frame) as Record<string, unknown>);
}

function hasReconnectBanner(socket: { frames: string[] }): boolean {
  return framesOf(socket).some(
    (frame) => frame.type === 'output' && String(frame.data).includes('[Reconnected to existing session]'),
  );
}

test('two tabs on the same shell are two independent PTYs; each tag reattaches to its own', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    const tab1 = createFakeSocket();
    handleShellConnection(tab1 as never, dependencies);
    initInteractivePlain(tab1, projectPath, shell.path, 't1');
    assert.equal(calls.length, 1, 'tab t1 spawns its own pty');

    // Same project, same shell, second tab: without the tag this would
    // reattach to tab 1's PTY instead of spawning a second one.
    const tab2 = createFakeSocket();
    handleShellConnection(tab2 as never, dependencies);
    initInteractivePlain(tab2, projectPath, shell.path, 't2');
    assert.equal(calls.length, 2, 'tab t2 must spawn its own pty, not reuse tab t1');

    // Undo-close reattach: a fresh socket with tab 1's tag lands back on ITS
    // PTY (no third spawn) and gets the reconnect banner.
    const tab1Reattached = createFakeSocket();
    handleShellConnection(tab1Reattached as never, dependencies);
    initInteractivePlain(tab1Reattached, projectPath, shell.path, 't1');
    assert.equal(calls.length, 2, 'the t1 reattach must reuse its own pty');
    assert.ok(hasReconnectBanner(tab1Reattached), 'the t1 reattach must announce the reattach');

    const tab2Reattached = createFakeSocket();
    handleShellConnection(tab2Reattached as never, dependencies);
    initInteractivePlain(tab2Reattached, projectPath, shell.path, 't2');
    assert.equal(calls.length, 2, 'the t2 reattach must reuse its own pty');
    assert.ok(hasReconnectBanner(tab2Reattached), 'the t2 reattach must announce the reattach');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('a close message terminates the PTY immediately; the tag can then start fresh', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    const owner = createFakeSocket();
    handleShellConnection(owner as never, dependencies);
    initInteractivePlain(owner, projectPath, shell.path, 't3');
    assert.equal(calls.length, 1);

    // A socket close only detaches (30-minute reap); the close message is the
    // client saying the reopen window expired — kill now.
    sendClose(owner);
    assert.equal(calls[0].pty.killed, true, 'the close message must kill the owned pty');

    // The session is gone from the map: a new tab with the same tag spawns a
    // fresh PTY instead of reattaching to the killed one.
    const fresh = createFakeSocket();
    handleShellConnection(fresh as never, dependencies);
    initInteractivePlain(fresh, projectPath, shell.path, 't3');
    assert.equal(calls.length, 2, 'a fresh tab after close must spawn a new pty');
    assert.equal(hasReconnectBanner(fresh), false, 'a fresh spawn must not look like a reattach');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('a stale socket cannot close-kill a PTY another socket reattached to', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    const stale = createFakeSocket();
    handleShellConnection(stale as never, dependencies);
    initInteractivePlain(stale, projectPath, shell.path, 't4');
    assert.equal(calls.length, 1);

    const reattached = createFakeSocket();
    handleShellConnection(reattached as never, dependencies);
    initInteractivePlain(reattached, projectPath, shell.path, 't4');
    assert.equal(calls.length, 1, 'the reattach reuses the pty');

    // The stale socket is no longer the session's owner: its close must be a
    // no-op for the PTY, which now belongs to the reattached socket.
    sendClose(stale);
    assert.equal(calls[0].pty.killed, false, 'a stale socket must not kill the reattached pty');

    // And a close from the CURRENT owner still works after the stale attempt.
    sendClose(reattached);
    assert.equal(calls[0].pty.killed, true, 'the current owner must still be able to close it');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('an unsafe tag is ignored and falls back to the v1 untagged key', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    // A crafted tag must not be able to rewrite the session key's structure.
    const crafted = createFakeSocket();
    handleShellConnection(crafted as never, dependencies);
    initInteractivePlain(crafted, projectPath, shell.path, '../../evil');
    assert.equal(calls.length, 1);

    // The unsafe tag fell back to the untagged key, so a plain v1 client
    // reconnecting to the same project + shell lands on the same session.
    const v1Client = createFakeSocket();
    handleShellConnection(v1Client as never, dependencies);
    initInteractivePlain(v1Client, projectPath, shell.path);
    assert.equal(calls.length, 1, 'the unsafe tag must not have created a separate key');
    assert.ok(hasReconnectBanner(v1Client), 'the v1 client must reattach to the untagged session');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('untagged v1 clients keep the exact v1 session behaviour', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    const first = createFakeSocket();
    handleShellConnection(first as never, dependencies);
    initInteractivePlain(first, projectPath, shell.path);
    assert.equal(calls.length, 1);

    const reattached = createFakeSocket();
    handleShellConnection(reattached as never, dependencies);
    initInteractivePlain(reattached, projectPath, shell.path);
    assert.equal(calls.length, 1, 'the untagged reattach reuses the v1 key');
    assert.ok(hasReconnectBanner(reattached));

    // Socket close still only detaches; nothing is killed before the timeout.
    reattached.emit('close');
    assert.equal(calls[0].pty.killed, false, 'a plain socket close must not kill anything');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});
