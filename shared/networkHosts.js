/**
 * Host names play two different roles in this stack, and the two are not
 * interchangeable.
 *
 * A *bind* host says where a listener attaches. It is passed through verbatim,
 * because binding a name is not binding an address: the OS resolves a name to a
 * single family (`localhost` is IPv6-only on macOS), while `127.0.0.1` says
 * exactly one thing.
 *
 * A *connectable* host is the one that goes into browser-facing URLs and proxy
 * targets. There a name beats an address, because a client that resolves it can
 * try every family it is handed back.
 *
 * Conflating the two is how `HOST=127.0.0.1 npm run dev` came to listen on IPv6
 * only while `npm run desktop:dev` dialled IPv4 — `electron/devServerBinding.test.js`
 * is the assertion that keeps them apart.
 */
export function isWildcardHost(host) {
  return host === '0.0.0.0' || host === '::';
}

export function isLoopbackHost(host) {
  return host === 'localhost' || host === '127.0.0.1' || host === '::1' || host === '[::1]';
}

// Use localhost for connectable loopback and wildcard addresses in browser-facing URLs.
export function getConnectableHost(host) {
  if (!host) {
    return 'localhost';
  }
  return isWildcardHost(host) || isLoopbackHost(host) ? 'localhost' : host;
}
