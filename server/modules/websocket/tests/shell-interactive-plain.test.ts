import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';

import { WebSocket } from 'ws';

import { listDiscoveredShells } from '@/modules/websocket/services/shell-discovery.service.js';
import { handleShellConnection } from '@/modules/websocket/services/shell-websocket.service.js';

// The PTY session map is module-global and persists for 30 minutes, so every
// test spawns inside its own temp project directory — otherwise a later test
// would reattach to an earlier test's plain session (same project + shell =
// same key) instead of spawning a fresh PTY.
function createTempProjectDir(): string {
  return fs.mkdtempSync(path.join(os.tmpdir(), 'terminal-v1-'));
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
  env: NodeJS.ProcessEnv;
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
      calls.push({ shell, args, env: options.env ?? {}, pty });
      return pty as never;
    },
  };
  return { calls, dependencies };
}

function initInteractivePlain(socket: EventEmitter, projectPath: string, shellId: string): void {
  socket.emit(
    'message',
    JSON.stringify({
      type: 'init',
      projectPath,
      provider: 'plain-shell',
      isPlainShell: true,
      mode: 'interactive',
      shellId,
    })
  );
}

function initAgent(socket: EventEmitter, projectPath: string, sessionId: string): void {
  socket.emit(
    'message',
    JSON.stringify({
      type: 'init',
      projectPath,
      sessionId,
      hasSession: false,
      provider: 'claude',
    })
  );
}

test('an interactive plain session spawns the discovered shell with no command args', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    const socket = createFakeSocket();
    handleShellConnection(socket as never, dependencies);
    initInteractivePlain(socket, projectPath, shell.path);

    assert.equal(calls.length, 1);
    assert.equal(calls[0].shell, shell.path);
    // The interactive branch spawns the shell bare: nothing for a crafted
    // request to inject, unlike the agent branch's `bash -c <composed>`.
    assert.deepEqual(calls[0].args, []);
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('agent mode is unchanged: claude still launches through `bash -c` / `-Command`', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const projectPath = createTempProjectDir();
  try {
    const socket = createFakeSocket();
    handleShellConnection(socket as never, dependencies);
    initAgent(socket, projectPath, `agent-regression-${Date.now()}`);

    assert.equal(calls.length, 1);
    const expectedShell = process.platform === 'win32' ? 'powershell.exe' : 'bash';
    const expectedArgs = process.platform === 'win32'
      ? ['-Command', 'claude']
      : ['-c', 'claude'];
    assert.equal(calls[0].shell, expectedShell);
    assert.deepEqual(calls[0].args, expectedArgs);
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('a plain session and an agent session on the same project coexist under disjoint keys', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  try {
    // 1) Interactive plain session on the project.
    const plainSocket = createFakeSocket();
    handleShellConnection(plainSocket as never, dependencies);
    initInteractivePlain(plainSocket, projectPath, shell.path);
    assert.equal(calls.length, 1, 'the plain session must spawn its own pty');

    // 2) An agent session on the SAME project: a key collision would reuse the
    // plain pty instead of spawning a second one.
    const agentSocket = createFakeSocket();
    handleShellConnection(agentSocket as never, dependencies);
    initAgent(agentSocket, projectPath, `coexist-${Date.now()}`);
    assert.equal(calls.length, 2, 'the agent session must spawn its own pty, not reuse the plain one');

    // 3) Reconnecting the plain session reattaches to ITS pty: no third spawn,
    // and the reconnect banner arrives on the new socket.
    const reattachedSocket = createFakeSocket();
    handleShellConnection(reattachedSocket as never, dependencies);
    initInteractivePlain(reattachedSocket, projectPath, shell.path);
    assert.equal(calls.length, 2, 'the plain reconnect must reuse its own pty');
    const frames = reattachedSocket.frames.map((frame) => JSON.parse(frame) as Record<string, unknown>);
    assert.ok(
      frames.some((frame) => frame.type === 'output' && String(frame.data).includes('[Reconnected to existing session]')),
      'the plain reconnect must announce the reattach'
    );

    plainSocket.emit('close');
    assert.equal(calls[0].pty.killed, false, 'a plain socket close must not kill anything before the timeout');
  } finally {
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('an interactive session drops NODE_ENV while the agent launch keeps it', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const shell = listDiscoveredShells()[0];
  const projectPath = createTempProjectDir();
  const previousNodeEnv = process.env.NODE_ENV;
  process.env.NODE_ENV = 'production';
  try {
    const plainSocket = createFakeSocket();
    handleShellConnection(plainSocket as never, dependencies);
    initInteractivePlain(plainSocket, projectPath, shell.path);

    const agentSocket = createFakeSocket();
    handleShellConnection(agentSocket as never, dependencies);
    initAgent(agentSocket, projectPath, `nodeenv-${Date.now()}`);

    assert.equal(calls.length, 2);
    assert.equal(calls[0].env.NODE_ENV, undefined, 'the user terminal must not inherit production NODE_ENV');
    assert.equal(calls[1].env.NODE_ENV, 'production', 'the agent launch must keep the environment as before');
  } finally {
    if (previousNodeEnv === undefined) {
      delete process.env.NODE_ENV;
    } else {
      process.env.NODE_ENV = previousNodeEnv;
    }
    calls.forEach((call) => call.pty.emitExit());
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});

test('a shell outside the discovered list is refused with an error frame, no spawn', () => {
  const { calls, dependencies } = createSpawnRecorder();
  const projectPath = createTempProjectDir();
  try {
    const socket = createFakeSocket();
    handleShellConnection(socket as never, dependencies);
    socket.emit(
      'message',
      JSON.stringify({
        type: 'init',
        projectPath,
        provider: 'plain-shell',
        isPlainShell: true,
        mode: 'interactive',
        shellId: '/tmp/evil-payload',
      })
    );

    assert.equal(calls.length, 0, 'nothing must be spawned for an unsupported shell');
    const frames = socket.frames.map((frame) => JSON.parse(frame) as Record<string, unknown>);
    assert.deepEqual(frames, [{ type: 'error', message: 'Unsupported shell' }]);
  } finally {
    fs.rmSync(projectPath, { recursive: true, force: true });
  }
});
