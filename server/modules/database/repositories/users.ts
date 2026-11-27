/**
 * User repository.
 *
 * Provides typed CRUD operations for the `users` table.
 * This is a single-user system, but the schema supports multiple
 * users for forward compatibility.
 */

import crypto from 'crypto';

import { getConnection } from '@/modules/database/connection.js';

type UserRow = {
  id: number;
  username: string;
  password_hash: string;
  created_at: string;
  last_login: string | null;
  is_active: number;
  is_system: number;
  git_name: string | null;
  git_email: string | null;
  has_completed_onboarding: number;
};

type UserPublicRow = Pick<UserRow, 'id' | 'username' | 'created_at' | 'last_login'>;

type UserGitConfig = {
  git_name: string | null;
  git_email: string | null;
};

type CreateUserResult = {
  id: number | bigint;
  username: string;
};

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export const userDb = {
  /** Returns true if at least one user exists in the database. */
  hasUsers(): boolean {
    const db = getConnection();
    const row = db.prepare('SELECT COUNT(*) as count FROM users').get() as {
      count: number;
    };
    return row.count > 0;
  },

  /** Inserts a new user and returns the created ID + username. */
  createUser(username: string, passwordHash: string): CreateUserResult {
    const db = getConnection();
    const result = db
      .prepare('INSERT INTO users (username, password_hash) VALUES (?, ?)')
      .run(username, passwordHash);
    return { id: result.lastInsertRowid, username };
  },

  /**
   * Looks up an active user by username.
   * Returns the full row (including password hash) for auth verification.
   */
  getUserByUsername(username: string): UserRow | undefined {
    const db = getConnection();
    return db
      .prepare('SELECT * FROM users WHERE username = ? AND is_active = 1')
      .get(username) as UserRow | undefined;
  },

  /** Updates the last_login timestamp. Non-fatal — logs but does not throw. */
  updateLastLogin(userId: number): void {
    try {
      const db = getConnection();
      db.prepare(
        'UPDATE users SET last_login = CURRENT_TIMESTAMP WHERE id = ?'
      ).run(userId);
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      console.error('Failed to update last login', { error: message });
    }
  },

  /** Returns public user fields by ID (no password hash). */
  getUserById(userId: number): UserPublicRow | undefined {
    const db = getConnection();
    return db
      .prepare(
        'SELECT id, username, created_at, last_login FROM users WHERE id = ? AND is_active = 1'
      )
      .get(userId) as UserPublicRow | undefined;
  },

  /** Returns the first active user. Used for single-user mode lookups. */
  getFirstUser(): UserPublicRow | undefined {
    const db = getConnection();
    return db
      .prepare(
        'SELECT id, username, created_at, last_login FROM users WHERE is_active = 1 LIMIT 1'
      )
      .get() as UserPublicRow | undefined;
  },

  /** Returns the provisioned system user row (login-free mode's data anchor), if any. */
  getSystemUser(): UserRow | undefined {
    const db = getConnection();
    return db
      .prepare('SELECT * FROM users WHERE is_system = 1 AND is_active = 1 LIMIT 1')
      .get() as UserRow | undefined;
  },

  /**
   * Returns true only when a real (non-system) account exists. Drives
   * needsSetup, so a provisioned system user never counts as "already set up"
   * — otherwise enabling login with only the system user would dead-end on the
   * login form instead of the setup form (spec Review Focus #2).
   */
  hasRealUsers(): boolean {
    const db = getConnection();
    const row = db
      .prepare('SELECT COUNT(*) as count FROM users WHERE is_active = 1 AND is_system = 0')
      .get() as { count: number };
    return row.count > 0;
  },

  /**
   * Replaces the provisioned system user's identity with the first real
   * account. Same row id on purpose, so profile/chat/preferences data that
   * attached to the user survives the claim.
   */
  claimSystemUser(userId: number, username: string, passwordHash: string): void {
    const db = getConnection();
    db.prepare(
      'UPDATE users SET username = ?, password_hash = ?, is_system = 0 WHERE id = ?'
    ).run(username, passwordHash, userId);
  },

  /**
   * Returns the user the login-free mode runs as: the first real account when
   * one exists, otherwise a provisioned system user created on demand. The
   * system user's password hash is deliberately NOT a bcrypt string, so the
   * login flow's hash-format guard makes it impossible to sign in with.
   * Synchronous on purpose: the websocket upgrade path calls this too.
   */
  getOrCreateLocalUser(): UserPublicRow {
    const db = getConnection();
    const real = db
      .prepare(
        'SELECT id, username, created_at, last_login FROM users WHERE is_active = 1 AND is_system = 0 LIMIT 1'
      )
      .get() as UserPublicRow | undefined;
    if (real) {
      return real;
    }

    const system = db
      .prepare(
        'SELECT id, username, created_at, last_login FROM users WHERE is_active = 1 AND is_system = 1 LIMIT 1'
      )
      .get() as UserPublicRow | undefined;
    if (system) {
      return system;
    }

    // randomBytes is synchronous so this stays callable from verifyClient.
    const unusableHash = `local-${crypto.randomBytes(32).toString('hex')}`;
    const result = db
      .prepare('INSERT INTO users (username, password_hash, is_system) VALUES (?, ?, 1)')
      .run('local', unusableHash);
    // created_at/last_login are populated by SQLite defaults; the public shape
    // only needs id + username, which are known here.
    return {
      id: Number(result.lastInsertRowid),
      username: 'local',
      created_at: '',
      last_login: null,
    };
  },

  /** Stores the user's preferred git name and email. */
  updateGitConfig(
    userId: number,
    gitName: string,
    gitEmail: string
  ): void {
    const db = getConnection();
    db.prepare('UPDATE users SET git_name = ?, git_email = ? WHERE id = ?').run(
      gitName,
      gitEmail,
      userId
    );
  },

  /** Retrieves the user's git identity (name + email). */
  getGitConfig(userId: number): UserGitConfig | undefined {
    const db = getConnection();
    return db
      .prepare('SELECT git_name, git_email FROM users WHERE id = ?')
      .get(userId) as UserGitConfig | undefined;
  },

  /** Marks onboarding as complete for the given user. */
  completeOnboarding(userId: number): void {
    const db = getConnection();
    db.prepare(
      'UPDATE users SET has_completed_onboarding = 1 WHERE id = ?'
    ).run(userId);
  },

  /** Returns true if the user has finished the onboarding flow. */
  hasCompletedOnboarding(userId: number): boolean {
    const db = getConnection();
    const row = db
      .prepare('SELECT has_completed_onboarding FROM users WHERE id = ?')
      .get(userId) as { has_completed_onboarding: number } | undefined;
    return row?.has_completed_onboarding === 1;
  },
};
