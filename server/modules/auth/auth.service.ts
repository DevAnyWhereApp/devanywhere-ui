import { timingSafeEqual } from 'node:crypto';

import { AppError } from '@/shared/utils.js';

type AuthUser = {
  id: number | bigint;
  username: string;
};

type AuthLoginUser = AuthUser & { password_hash: string };

type AuthDependencies = {
  users: {
    hasUsers(): boolean;
    createUser(username: string, passwordHash: string): AuthUser;
    getUserByUsername(username: string): AuthLoginUser | undefined;
    getFirstUser(): AuthUser | undefined;
    updateLastLogin(userId: number): void;
    getSystemUser(): AuthLoginUser | undefined;
    hasRealUsers(): boolean;
    claimSystemUser(userId: number, username: string, passwordHash: string): void;
    getOrCreateLocalUser(): { id: number | bigint; username: string };
  };
  transaction: {
    begin(): void;
    commit(): void;
    rollback(): void;
  };
  hashPassword(password: string): Promise<string>;
  comparePassword(password: string, passwordHash: string): Promise<boolean>;
  generateToken(user: AuthUser): string;
  // Reads the DVA auto-login ticket from the process environment per request so
  // the desktop launcher can rotate it without rebuilding this service.
  readAutoLoginToken(): string | undefined;
  /** Whether real-account sign-in is required (auth_required app config). */
  isAuthRequired(): boolean;
};

function numericUserId(userId: number | bigint): number {
  return Number(userId);
}

function isUniqueConstraintError(error: unknown): boolean {
  return typeof error === 'object'
    && error !== null
    && 'code' in error
    && error.code === 'SQLITE_CONSTRAINT_UNIQUE';
}

/**
 * Creates the Auth application service around explicit persistence, crypto,
 * transaction, and token dependencies.
 */
export function createAuthService(dependencies: AuthDependencies) {
  return {
    getStatus() {
      if (!dependencies.isAuthRequired()) {
        const user = dependencies.users.getOrCreateLocalUser();
        return {
          authRequired: false,
          needsSetup: false,
          isAuthenticated: true,
          user: { id: user.id, username: user.username },
        };
      }
      return {
        authRequired: true,
        needsSetup: !dependencies.users.hasRealUsers(),
        isAuthenticated: false,
      };
    },

    async register(usernameInput: unknown, passwordInput: unknown) {
      const username = typeof usernameInput === 'string' ? usernameInput : '';
      const password = typeof passwordInput === 'string' ? passwordInput : '';

      if (!username || !password) {
        throw new AppError('Username and password are required', {
          code: 'AUTH_CREDENTIALS_REQUIRED',
          statusCode: 400,
        });
      }
      if (username.length < 3 || password.length < 6) {
        throw new AppError(
          'Username must be at least 3 characters, password at least 6 characters',
          { code: 'AUTH_CREDENTIALS_TOO_SHORT', statusCode: 400 },
        );
      }

      dependencies.transaction.begin();
      try {
        if (dependencies.users.hasUsers()) {
          const systemUser = dependencies.users.getSystemUser();
          if (!systemUser) {
            throw new AppError('User already exists. This is a single-user system.', {
              code: 'AUTH_USER_ALREADY_CONFIGURED',
              statusCode: 403,
            });
          }
          // Claim flow: the only existing row is the provisioned system user,
          // so the first real account takes it over in place (same id → the
          // data attached during login-free mode survives).
          const passwordHash = await dependencies.hashPassword(password);
          dependencies.users.claimSystemUser(
            numericUserId(systemUser.id),
            username,
            passwordHash,
          );
          const claimedUser = { id: systemUser.id, username };
          const claimedToken = dependencies.generateToken(claimedUser);
          dependencies.transaction.commit();
          dependencies.users.updateLastLogin(numericUserId(systemUser.id));
          return { success: true, user: { id: systemUser.id, username }, token: claimedToken };
        }

        const passwordHash = await dependencies.hashPassword(password);
        const user = dependencies.users.createUser(username, passwordHash);
        const token = dependencies.generateToken(user);
        dependencies.transaction.commit();
        dependencies.users.updateLastLogin(numericUserId(user.id));

        return {
          success: true,
          user: { id: user.id, username: user.username },
          token,
        };
      } catch (error) {
        dependencies.transaction.rollback();
        if (isUniqueConstraintError(error)) {
          throw new AppError('Username already exists', {
            code: 'AUTH_USERNAME_CONFLICT',
            statusCode: 409,
          });
        }
        throw error;
      }
    },

    async login(usernameInput: unknown, passwordInput: unknown) {
      const username = typeof usernameInput === 'string' ? usernameInput : '';
      const password = typeof passwordInput === 'string' ? passwordInput : '';
      if (!username || !password) {
        throw new AppError('Username and password are required', {
          code: 'AUTH_CREDENTIALS_REQUIRED',
          statusCode: 400,
        });
      }

      const user = dependencies.users.getUserByUsername(username);
      // The provisioned system user's hash is deliberately not bcrypt; feeding
      // it to compare would throw on some bcrypt builds. Format-guard first.
      const validPassword = user && user.password_hash.startsWith('$2')
        ? await dependencies.comparePassword(password, user.password_hash)
        : false;
      if (!user || !validPassword) {
        throw new AppError('Invalid username or password', {
          code: 'AUTH_INVALID_CREDENTIALS',
          statusCode: 401,
        });
      }

      dependencies.users.updateLastLogin(numericUserId(user.id));
      return {
        success: true,
        user: { id: user.id, username: user.username },
        token: dependencies.generateToken(user),
      };
    },

    getCurrentUser(user: unknown) {
      return { user };
    },

    /**
     * DevAnyWhere 免登：票据与 env DVA_AUTO_LOGIN_TOKEN 匹配则为首个用户铸 JWT。
     * env 未设置时恒 403（安全缺省）；比较走 timingSafeEqual 防时序侧信道。
     */
    loginWithTicket(ticket: string) {
      const expected = dependencies.readAutoLoginToken() ?? '';
      const ticketBuffer = Buffer.from(ticket);
      const expectedBuffer = Buffer.from(expected);
      if (
        !expected
        || ticketBuffer.length !== expectedBuffer.length
        || !timingSafeEqual(ticketBuffer, expectedBuffer)
      ) {
        throw new AppError('Forbidden', {
          code: 'AUTH_AUTO_LOGIN_FORBIDDEN',
          statusCode: 403,
        });
      }

      const user = dependencies.users.getFirstUser();
      if (!user) {
        throw new AppError('no_user', {
          code: 'AUTH_AUTO_LOGIN_NO_USER',
          statusCode: 409,
        });
      }

      return { token: dependencies.generateToken(user) };
    },

    refreshSession(user: unknown) {
      if (
        typeof user !== 'object'
        || user === null
        || !('id' in user)
        || !('username' in user)
        || (typeof user.id !== 'number' && typeof user.id !== 'bigint')
        || typeof user.username !== 'string'
      ) {
        throw new AppError('Authenticated user is required', {
          code: 'AUTH_USER_REQUIRED',
          statusCode: 401,
        });
      }

      return { token: dependencies.generateToken(user as AuthUser) };
    },

    logout() {
      return { success: true, message: 'Logged out successfully' };
    },
  };
}
