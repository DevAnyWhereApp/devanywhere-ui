import type { WebSocket } from 'ws';

//----------------- DESKTOP NOTIFICATION CLIENT REGISTRY ------------

/**
 * Connected desktop clients, keyed by the user they authenticated as and then
 * by the device id they registered with.
 *
 * A client is a renderer inside the desktop shell: it opens
 * `/desktop-notifications` with the same JWT the rest of the UI uses, registers
 * itself, and forwards whatever arrives to the main process over the shell's
 * preload bridge, which is what actually shows a native notification. The
 * registry therefore holds sockets, not delivery state — the "is this channel
 * on?" answer stays where every other channel keeps it, in the user's
 * notification preferences.
 */
const clientsByUserId = new Map<number, Map<string, WebSocket>>();

/** Reverse index so a socket that closes can find its own registration. */
const clientBySocket = new WeakMap<WebSocket, { userId: number; deviceId: string }>();

function normalizeUserId(userId: unknown): number | null {
  const numericUserId = Number(userId);
  return Number.isInteger(numericUserId) && numericUserId > 0 ? numericUserId : null;
}

function normalizeDeviceId(deviceId: unknown): string {
  return typeof deviceId === 'string' ? deviceId.trim() : '';
}

function getUserClients(userId: unknown, create = false): Map<string, WebSocket> | null {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return null;
  }

  let clients = clientsByUserId.get(normalizedUserId);
  if (!clients && create) {
    clients = new Map();
    clientsByUserId.set(normalizedUserId, clients);
  }
  return clients ?? null;
}

/**
 * Records one desktop client as reachable. Returns false when the user or the
 * device id is unusable, so the caller can close the socket instead of leaving
 * it open but unreachable.
 *
 * A device that reconnects replaces its previous socket: the shell reloads
 * renderers, and the older socket is usually a half-dead one that would
 * otherwise keep receiving notifications nobody shows.
 */
export function registerDesktopNotificationClient({
  userId,
  deviceId,
  ws,
}: {
  userId: number;
  deviceId: string;
  ws: WebSocket;
}): boolean {
  const normalizedUserId = normalizeUserId(userId);
  const normalizedDeviceId = normalizeDeviceId(deviceId);
  if (!normalizedUserId || !normalizedDeviceId) {
    return false;
  }

  const clients = getUserClients(normalizedUserId, true)!;
  const previous = clients.get(normalizedDeviceId);
  if (previous && previous !== ws && previous.readyState === previous.OPEN) {
    previous.close(4000, 'Device reconnected');
  }

  clients.set(normalizedDeviceId, ws);
  clientBySocket.set(ws, { userId: normalizedUserId, deviceId: normalizedDeviceId });
  return true;
}

/** Forgets the client behind a socket that closed or errored. */
export function unregisterDesktopNotificationClient(ws: WebSocket): void {
  const registration = clientBySocket.get(ws);
  if (!registration) {
    return;
  }

  const clients = getUserClients(registration.userId);
  if (clients?.get(registration.deviceId) === ws) {
    clients.delete(registration.deviceId);
    if (clients.size === 0) {
      clientsByUserId.delete(registration.userId);
    }
  }
  clientBySocket.delete(ws);
}

/**
 * Delivers one notification payload to every desktop client of a user.
 *
 * Sockets that turn out to be closed are dropped rather than retried: a desktop
 * client that is gone has no queue to catch up from, and the events this
 * carries are "something just finished", not a durable log.
 */
export function sendDesktopNotification(
  userId: unknown,
  payload: unknown
): { attempted: number; sent: number } {
  const normalizedUserId = normalizeUserId(userId);
  if (!normalizedUserId) {
    return { attempted: 0, sent: 0 };
  }

  const clients = getUserClients(normalizedUserId);
  if (!clients?.size) {
    return { attempted: 0, sent: 0 };
  }

  const message = JSON.stringify({ type: 'notification', payload });
  let attempted = 0;
  let sent = 0;

  for (const ws of [...clients.values()]) {
    attempted += 1;
    if (ws.readyState !== ws.OPEN) {
      unregisterDesktopNotificationClient(ws);
      continue;
    }
    try {
      ws.send(message);
      sent += 1;
    } catch {
      unregisterDesktopNotificationClient(ws);
    }
  }

  return { attempted, sent };
}
