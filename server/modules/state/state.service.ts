/**
 * Owns the state root's version badge — the single fact that turns "an upgrade is
 * irreversible" from a promise into a property of the data.
 *
 * Contract: `docs/version-lifecycle.md`. A state root carries
 * `<root>/version.json` = `{ schemaVersion, writtenBy }`, and startup follows
 * three rules with no migration step in between:
 *
 *   1. the badge matches   -> run;
 *   2. there is no badge   -> initialise (empty root, or a fresh installer's
 *      root carrying only the CLI's own asset directories) or reset (an older
 *      generation's root, i.e. anything written before v3.37.3, or a badge that
 *      cannot be read);
 *   3. the badge is newer  -> refuse. An older binary must never touch state a
 *      newer one wrote; that is what makes the upgrade one-way.
 *
 * A reset is a wipe, not a translation, so it is guarded twice: a directory
 * carrying none of the known DevAnyWhere markers is refused instead of deleted
 * (a mistyped `DEVANYWHERE_HOME` must not be able to erase an unrelated
 * directory), and the wipe itself skips the installer's assets — bin/, logs/
 * and runtime/ are how the CLI launches and logs this component, not state it
 * owns.
 */
import fs from 'node:fs';
import path from 'node:path';

/** The state layout this build writes and accepts. Bump it only with the doc. */
export const STATE_SCHEMA_VERSION = 1;

/** File name of the badge, inside the state root. */
const STATE_VERSION_FILE = 'version.json';

/**
 * Names that prove a directory is (or was) a DevAnyWhere state root. Deliberately
 * narrow: every entry here is something this product creates and nothing else
 * does. A root that has none of them and is not empty is refused, never wiped.
 */
const STATE_ROOT_MARKERS = ['auth.db', 'local-server.json', 'plugins.json', 'v2'] as const;

/**
 * Machine-level coordination files (docs/instance-registry.md). They are NOT
 * state and NOT proof of state ownership: the instance claim runs before this
 * guard, and on the default standalone layout they land inside this very
 * directory. Filtering them out of every entry-based decision keeps a
 * stranger directory a stranger (the guard must never wipe someone's files
 * just because our boot dropped a coordination file into it) and a fresh
 * root effectively empty.
 */
const COORDINATION_ENTRIES = ['instance-registry.json', 'instance-registry.lock'] as const;

function isCoordinationEntry(entry: string): boolean {
  return (COORDINATION_ENTRIES as readonly string[]).includes(entry);
}

/**
 * Directories the `devanywhere` CLI install creates inside the state root for
 * its own assets, before this component ever boots: `bin` (the launcher shim),
 * `logs` (service logs) and `runtime` (the Node runtime the component runs on).
 * They are installer property, not component state, so:
 *
 *   - a root holding only these entries is a fresh install — initialise it the
 *     same way an empty root is initialised, instead of refusing it (the
 *     clean-machine first boot otherwise dies with `refused-unknown`);
 *   - a reset leaves them in place — wiping them would delete the launcher and
 *     runtime out from under the install performing the reset.
 *
 * The allowance is a subset rule, not a marker: one entry outside this list and
 * the directory is a stranger again.
 */
const INSTALLER_OWNED_ENTRIES = ['bin', 'logs', 'runtime'] as const;

function isInstallerOwned(entry: string): boolean {
  return (INSTALLER_OWNED_ENTRIES as readonly string[]).includes(entry);
}

/**
 * What the bootstrap decided about the state root. A discriminated union rather
 * than exceptions, because "reset an old root" and "refuse a newer one" are
 * ordinary startup outcomes that the caller has to report differently.
 *
 * Consumers: the server bootstrap (`server/index.ts`), and — through this module's
 * barrel — the CLI update path, which reports the same fact to the user.
 */
export type StateRootDecision =
  | { status: 'ok'; schemaVersion: number }
  | { status: 'initialised'; schemaVersion: number }
  | { status: 'reset'; schemaVersion: number; previousSchemaVersion: number | null }
  | { status: 'refused-newer'; schemaVersion: number; supportedSchemaVersion: number; root: string }
  | { status: 'refused-unknown'; root: string; entries: string[] };

/**
 * Reads the schema version stamped on a state root.
 *
 * Returns `null` when the badge is missing, unreadable, not an object, or not a
 * positive integer — every one of those means "this root was not written by a
 * build that knows about schema versions", which is exactly what the caller needs
 * to distinguish from a matching version.
 *
 * Consumers: `ensureStateRoot()` below; the CLI's update report after this release.
 */
export function readStateSchemaVersion(root: string): number | null {
  try {
    const parsed: unknown = JSON.parse(fs.readFileSync(path.join(root, STATE_VERSION_FILE), 'utf8'));
    if (typeof parsed !== 'object' || parsed === null) return null;
    const value = (parsed as { schemaVersion?: unknown }).schemaVersion;
    if (typeof value !== 'number' || !Number.isInteger(value) || value < 1) return null;
    return value;
  } catch {
    return null;
  }
}

function directoryEntries(root: string): string[] {
  try {
    return fs.readdirSync(root);
  } catch {
    return [];
  }
}

function writeStateVersion(root: string, writtenBy: string): void {
  fs.mkdirSync(root, { recursive: true });
  const badge = { schemaVersion: STATE_SCHEMA_VERSION, writtenBy };
  fs.writeFileSync(
    path.join(root, STATE_VERSION_FILE),
    `${JSON.stringify(badge, null, 2)}\n`,
    'utf8',
  );
}

function clearStateRoot(root: string): void {
  for (const entry of directoryEntries(root)) {
    if (isInstallerOwned(entry)) continue;
    // Machine-level coordination files are not state: a reset must not drop
    // another live instance's claim.
    if (isCoordinationEntry(entry)) continue;
    fs.rmSync(path.join(root, entry), { recursive: true, force: true });
  }
}

/**
 * Applies the three startup rules to a state root and returns what it did.
 *
 * `writtenBy` is the running component version; it is recorded only for
 * diagnosis — nothing in the decision path reads it back, so a root written by an
 * unknown-but-compatible version still runs.
 *
 * Consumers: the server bootstrap, once per process, before the database opens.
 */
export function ensureStateRoot({
  root,
  writtenBy,
}: {
  root: string;
  writtenBy: string;
}): StateRootDecision {
  const exists = fs.existsSync(root);
  const rawEntries = exists ? directoryEntries(root) : [];
  const entries = rawEntries.filter((entry) => !isCoordinationEntry(entry));
  const stamped = exists ? readStateSchemaVersion(root) : null;

  if (stamped === STATE_SCHEMA_VERSION) {
    return { status: 'ok', schemaVersion: stamped };
  }

  if (stamped !== null && stamped > STATE_SCHEMA_VERSION) {
    return {
      status: 'refused-newer',
      schemaVersion: stamped,
      supportedSchemaVersion: STATE_SCHEMA_VERSION,
      root,
    };
  }

  // No badge: either a brand-new root, or one written before schema versions
  // existed. Both are "not this generation's state"; only the second needs the
  // marker guard, because wiping an empty directory is harmless.
  if (entries.length > 0) {
    const looksOwned = STATE_ROOT_MARKERS.some((marker) => entries.includes(marker));
    if (!looksOwned) {
      // A root the CLI installer prepared (bin/logs/runtime and nothing else)
      // is a fresh install, not a stranger: initialise it in place. Anything
      // beyond those entries refuses as before.
      if (!entries.every(isInstallerOwned)) {
        return { status: 'refused-unknown', root, entries };
      }
      writeStateVersion(root, writtenBy);
      return { status: 'initialised', schemaVersion: STATE_SCHEMA_VERSION };
    }
    clearStateRoot(root);
    writeStateVersion(root, writtenBy);
    return { status: 'reset', schemaVersion: STATE_SCHEMA_VERSION, previousSchemaVersion: stamped };
  }

  writeStateVersion(root, writtenBy);
  return { status: 'initialised', schemaVersion: STATE_SCHEMA_VERSION };
}
