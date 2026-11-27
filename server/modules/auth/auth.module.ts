import { createRequire } from 'node:module';

import { appConfigDb, getConnection, userDb } from '@/modules/database/index.js';

import { authenticateToken, generateToken } from './auth.middleware.js';
import { createAuthRouter } from './auth.routes.js';
import { createAuthService } from './auth.service.js';

type BcryptAdapter = {
  hash(password: string, saltRounds: number): Promise<string>;
  compare(password: string, passwordHash: string): Promise<boolean>;
};

// bcrypt does not ship TypeScript declarations in this project, so the
// composition root narrows its CommonJS runtime surface before injecting it.
const require = createRequire(import.meta.url);
const bcrypt = require('bcrypt') as BcryptAdapter;

const authService = createAuthService({
  users: {
    hasUsers: () => userDb.hasUsers(),
    createUser: (username, passwordHash) => userDb.createUser(username, passwordHash),
    getUserByUsername: (username) => userDb.getUserByUsername(username),
    getFirstUser: () => userDb.getFirstUser(),
    updateLastLogin: (userId) => userDb.updateLastLogin(userId),
    getSystemUser: () => userDb.getSystemUser(),
    hasRealUsers: () => userDb.hasRealUsers(),
    claimSystemUser: (userId, username, passwordHash) =>
      userDb.claimSystemUser(userId, username, passwordHash),
    getOrCreateLocalUser: () => userDb.getOrCreateLocalUser(),
  },
  transaction: {
    // Lazy on purpose: a connection taken at import time would create `auth.db`
    // before the state-root check runs (docs/version-lifecycle.md), so the check
    // could never see a fresh root, and a legacy root would kill the process
    // during import instead of being reset.
    begin: () => getConnection().prepare('BEGIN').run(),
    commit: () => getConnection().prepare('COMMIT').run(),
    rollback: () => getConnection().prepare('ROLLBACK').run(),
  },
  hashPassword: (password) => bcrypt.hash(password, 12),
  comparePassword: (password, passwordHash) => bcrypt.compare(password, passwordHash),
  generateToken,
  readAutoLoginToken: () => process.env.DVA_AUTO_LOGIN_TOKEN,
  isAuthRequired: () => appConfigDb.getAuthRequired(),
});

/** Auth router assembled for the server entrypoint. */
export const authRoutes = createAuthRouter(authService, authenticateToken);
