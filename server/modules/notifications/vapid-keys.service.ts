// @ts-nocheck -- web-push does not provide declarations in this project.
import webPush from 'web-push';

import brand from '../../../shared/brand.js';

import { getConnection } from '../database/index.js';

// An invalid VAPID_SUBJECT is echoed in the startup warning only up to this many chars.
const MAX_LOGGED_SUBJECT_LENGTH = 200;

let cachedKeys = null;

function ensureVapidKeys() {
  if (cachedKeys) return cachedKeys;

  // Resolved per call, never at import time: opening the database while modules
  // load would create `auth.db` before the state-root check has run, which both
  // defeats that check and turns a legacy root into an import-time crash.
  const db = getConnection();
  const row = db.prepare('SELECT public_key, private_key FROM vapid_keys ORDER BY id DESC LIMIT 1').get();
  if (row) {
    cachedKeys = { publicKey: row.public_key, privateKey: row.private_key };
    return cachedKeys;
  }

  const keys = webPush.generateVAPIDKeys();
  db.prepare('INSERT INTO vapid_keys (public_key, private_key) VALUES (?, ?)').run(keys.publicKey, keys.privateKey);
  cachedKeys = keys;
  return cachedKeys;
}

function getPublicKey() {
  return ensureVapidKeys().publicKey;
}

// Same rule web-push's setVapidDetails() enforces (it throws otherwise).
function isValidVapidSubject(subject) {
  try {
    const { protocol } = new URL(subject);
    return protocol === 'https:' || protocol === 'mailto:';
  } catch {
    return false;
  }
}

/**
 * Uses VAPID_SUBJECT when it is set and valid; otherwise the brand's contact.
 * Push services read the VAPID `sub` claim as the sender's contact — Apple's
 * service (iPhone/iPad Home Screen apps) answers 403 BadJwtToken when it names
 * a local-only domain such as `.local`, `.lan` or localhost. The brand default
 * is a mailto: on the product's registered domain, which Apple accepts.
 */
function resolveVapidSubject() {
  const configuredSubject = process.env.VAPID_SUBJECT?.trim();
  if (!configuredSubject) return brand.vapidSubject;
  if (isValidVapidSubject(configuredSubject)) return configuredSubject;

  // Only the start of the value is echoed: enough to spot the mistake, without
  // letting a huge or garbage value flood the log.
  const loggedSubject = JSON.stringify(configuredSubject.slice(0, MAX_LOGGED_SUBJECT_LENGTH));
  const cutNote =
    configuredSubject.length > MAX_LOGGED_SUBJECT_LENGTH
      ? ` (first ${MAX_LOGGED_SUBJECT_LENGTH} of ${configuredSubject.length} chars)`
      : '';
  console.warn(
    `[WebPush] Ignoring VAPID_SUBJECT ${loggedSubject}${cutNote}: it must be an https: URL or a mailto: address. Using ${brand.vapidSubject} instead.`
  );
  return brand.vapidSubject;
}

function configureWebPush() {
  const keys = ensureVapidKeys();
  const subject = resolveVapidSubject();
  webPush.setVapidDetails(subject, keys.publicKey, keys.privateKey);
  console.log(`Web Push notifications configured (VAPID subject: ${subject})`);
}

export { ensureVapidKeys, getPublicKey, configureWebPush };
