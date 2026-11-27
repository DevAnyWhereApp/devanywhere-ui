// STATE_SCHEMA_VERSION / ensureStateRoot / readStateSchemaVersion: used by the server bootstrap
// to stamp and enforce the state root's schema version (docs/version-lifecycle.md).
export { STATE_SCHEMA_VERSION, ensureStateRoot, readStateSchemaVersion } from './state.service.js';
export type { StateRootDecision } from './state.service.js';
