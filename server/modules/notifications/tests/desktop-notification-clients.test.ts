import assert from 'node:assert/strict';
import test from 'node:test';
import { EventEmitter } from 'node:events';

import type { WebSocket } from 'ws';

import {
  registerDesktopNotificationClient,
  sendDesktopNotification,
  unregisterDesktopNotificationClient,
} from '../services/desktop-notification-clients.service.js';
import { handleDesktopNotificationsConnection } from '../websocket/desktop-notifications-websocket.service.js';

type FakeSocket = EventEmitter & {
  readyState: number;
  OPEN: number;
  sent: string[];
  closedWith: Array<{ code?: number; reason?: string }>;
  send: (frame: string) => void;
  close: (code?: number, reason?: string) => void;
};

/** Minimal stand-in for a `ws` socket: records sends and closes, and can be driven from a test. */
function createFakeSocket(): FakeSocket {
  const socket = new EventEmitter() as FakeSocket;
  socket.OPEN = 1;
  socket.readyState = 1;
  socket.sent = [];
  socket.closedWith = [];
  socket.send = (frame: string) => socket.sent.push(frame);
  socket.close = (code?: number, reason?: string) => {
    socket.closedWith.push({ code, reason });
    socket.readyState = 3;
  };
  return socket;
}

function asWebSocket(socket: FakeSocket): WebSocket {
  return socket as unknown as WebSocket;
}

test('a registered desktop client receives the notification payload', () => {
  const socket = createFakeSocket();
  assert.equal(
    registerDesktopNotificationClient({ userId: 7, deviceId: 'desktop-a', ws: asWebSocket(socket) }),
    true,
  );

  const result = sendDesktopNotification(7, { title: 'Run finished', data: { sessionId: 'app-1' } });

  assert.deepEqual(result, { attempted: 1, sent: 1 });
  assert.equal(socket.sent.length, 1);
  assert.deepEqual(JSON.parse(socket.sent[0]), {
    type: 'notification',
    payload: { title: 'Run finished', data: { sessionId: 'app-1' } },
  });
});

test('a device that reconnects replaces its previous socket', () => {
  const first = createFakeSocket();
  const second = createFakeSocket();
  registerDesktopNotificationClient({ userId: 8, deviceId: 'desktop-b', ws: asWebSocket(first) });
  registerDesktopNotificationClient({ userId: 8, deviceId: 'desktop-b', ws: asWebSocket(second) });

  assert.equal(first.closedWith.length, 1, 'the stale socket is closed');
  assert.deepEqual(sendDesktopNotification(8, { title: 'x' }), { attempted: 1, sent: 1 });
  assert.equal(first.sent.length, 0);
  assert.equal(second.sent.length, 1);
});

test('an unregistered socket is left alone, and a closed one is dropped', () => {
  const socket = createFakeSocket();
  registerDesktopNotificationClient({ userId: 9, deviceId: 'desktop-c', ws: asWebSocket(socket) });
  unregisterDesktopNotificationClient(asWebSocket(socket));

  assert.deepEqual(sendDesktopNotification(9, { title: 'x' }), { attempted: 0, sent: 0 });

  const stale = createFakeSocket();
  registerDesktopNotificationClient({ userId: 9, deviceId: 'desktop-d', ws: asWebSocket(stale) });
  stale.readyState = 3;

  assert.deepEqual(sendDesktopNotification(9, { title: 'x' }), { attempted: 1, sent: 0 });
  // The dead socket is forgotten, so the next send has nothing left to try.
  assert.deepEqual(sendDesktopNotification(9, { title: 'x' }), { attempted: 0, sent: 0 });
});

test('a user with no desktop client reports nothing attempted', () => {
  assert.deepEqual(sendDesktopNotification(4242, { title: 'x' }), { attempted: 0, sent: 0 });
  assert.deepEqual(sendDesktopNotification(null, { title: 'x' }), { attempted: 0, sent: 0 });
});

test('the websocket handler registers a device and acknowledges it', () => {
  const socket = createFakeSocket();
  handleDesktopNotificationsConnection(
    asWebSocket(socket),
    { user: { id: 11 } } as never,
  );

  socket.emit('message', Buffer.from(JSON.stringify({ type: 'register', deviceId: 'desktop-e' })));

  assert.deepEqual(JSON.parse(socket.sent[0]), { type: 'registered', deviceId: 'desktop-e' });
  assert.deepEqual(sendDesktopNotification(11, { title: 'hello' }), { attempted: 1, sent: 1 });
});

test('the websocket handler refuses a registration without a device id', () => {
  const socket = createFakeSocket();
  handleDesktopNotificationsConnection(
    asWebSocket(socket),
    { user: { id: 12 } } as never,
  );

  socket.emit('message', Buffer.from(JSON.stringify({ type: 'register' })));

  assert.equal(JSON.parse(socket.sent[0]).code, 'DEVICE_ID_REQUIRED');
  assert.deepEqual(socket.closedWith[0], { code: 1008, reason: 'Missing deviceId' });
});

test('the websocket handler closes a connection with no authenticated user', () => {
  const socket = createFakeSocket();
  handleDesktopNotificationsConnection(asWebSocket(socket), {} as never);

  assert.deepEqual(socket.closedWith[0], { code: 1008, reason: 'Missing authenticated user' });
});
