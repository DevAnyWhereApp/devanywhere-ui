#!/usr/bin/env node
// Load environment variables before other imports execute.
import './load-env.js';
import fs, { promises as fsPromises } from 'fs';
import path from 'path';
import http from 'http';
import { randomUUID } from 'crypto';

import express, { type NextFunction, type Request, type Response } from 'express';
import cors from 'cors';

import { AppError, findApplicationRoot, getConfigDir, getModuleDirectory, IS_PLATFORM, readApplicationVersion, resolveInstallMode, terminalTextStyles } from '@/shared/utils.js';
import {
    EXIT_ADOPT_EXISTING,
    claimInstance,
    describeWinner,
    releaseInstance,
    resolveSupervisor,
} from '@/shared/instanceRegistry.js';
import {
    closeSessionsWatcher,
    initializeSessionsWatcher,
    providerRuntimeService,
} from '@/modules/providers/index.js';
import { createWebSocketServer } from '@/modules/websocket/index.js';

import { getConnectableHost, isLoopbackHost } from '../shared/networkHosts.js';
import brand from '../shared/brand.js';

import { createGitModule } from './modules/git/index.js';
import {
    authenticateToken,
    authenticateWebSocket,
    authRoutes,
    validateApiKey,
} from './modules/auth/index.js';
import { githubIssuesRoutes } from './modules/github-issues/index.js';import { commandsRoutes } from './modules/commands/index.js';
import { settingsRoutes } from './modules/settings/index.js';
import { p2pNetRoutes } from './modules/p2p-net/index.js';
import { createSystemModule } from './modules/system/index.js';
import { createShellDiscoveryRouter } from './modules/websocket/index.js';
import projectModuleRoutes from './modules/projects/projects.routes.js';
import { userRoutes } from './modules/user/index.js';
import {
    getPluginPort,
    pluginsRoutes,
    seedBundledPlugins,
    startEnabledPluginServers,
    stopAllPlugins,
} from './modules/plugins/index.js';
import providerRoutes from './modules/providers/provider.routes.js';

import {
    closeScheduledMessageDispatcher,
    initializeScheduledMessageDispatcher,
    scheduledMessagesRoutes,
} from './modules/scheduled-messages/index.js';
import { assetsRoutes } from './modules/assets/index.js';
import { dvaRoutes } from './modules/dva/index.js';
import { fileTreeRoutes } from './modules/file-tree/index.js';
import { worktreesRoutes } from './modules/worktrees/index.js';
import { appConfigDb, initializeDatabase, sessionsDb } from './modules/database/index.js';
import { ensureStateRoot } from './modules/state/index.js';
import { configureWebPush } from './modules/notifications/index.js';

const __dirname = getModuleDirectory(import.meta.url);
// The server source runs from /server, while the compiled output runs from /dist-server/server.
// Resolving the app root once keeps every repo-level lookup below aligned across both layouts.
const APP_ROOT = findApplicationRoot(__dirname);
// The install mode is declared by the embedding host via DEVANYWHERE_INSTALL_MODE
// (npm package | host-installed component | dev checkout); anything unknown or
// undeclared reports 'npm', the historical default.
const installMode = resolveInstallMode();
// Version of the code that is actually running, captured once at process
// startup. This intentionally does NOT re-read package.json per request: after
// an update replaces the files on disk, package.json reflects the NEW version
// while this long-lived process still runs the OLD code. The frontend bundle is
// rebuilt on update, so a mismatch between this value and the frontend's
// build-time version means the server was updated but not restarted.
const RUNNING_VERSION = readApplicationVersion(APP_ROOT);
// Minted once per boot and echoed by /health: the registry's liveness probe
// matches pid AND this id, so pid reuse alone cannot fake aliveness
// (docs/instance-registry.md).
const INSTANCE_ID = randomUUID();
const systemRoutes = createSystemModule();

const app = express();
const server = http.createServer(app);
const queryClaude = providerRuntimeService.getRunner('claude');
const queryCursor = providerRuntimeService.getRunner('cursor');
const gitRoutes = createGitModule({
    queryClaude,
    queryCursor,
});

// Single WebSocket server that handles chat, shell, and plugin proxy paths.
createWebSocketServer(server, {
    verifyClient: {
        isPlatform: IS_PLATFORM,
        isAuthRequired: () => appConfigDb.getAuthRequired(),
        authenticateWebSocket,
    },
    chat: {
        runtime: providerRuntimeService,
    },
    shell: {
        resolveProviderSessionId: (sessionId, provider) => {
            const dbSession = sessionsDb.getSessionById(sessionId);
            if (dbSession) {
                return dbSession.provider_session_id ?? null;
            }

            return null;
        },
    },
    getPluginPort,
});

app.use(cors({ exposedHeaders: ['X-Refreshed-Token', 'X-Auth-Error'] }));
app.use(express.json({
    limit: '50mb',
    type: (req) => {
        // Skip multipart/form-data requests (for file uploads like images)
        const contentType = req.headers['content-type'] || '';
        if (contentType.includes('multipart/form-data')) {
            return false;
        }
        return contentType.includes('json');
    }
}));
app.use(express.urlencoded({ limit: '50mb', extended: true }));

// Public health check endpoint (no authentication required)
app.get('/health', (req, res) => {
    res.json({
        status: 'ok',
        timestamp: new Date().toISOString(),
        installMode,
        version: RUNNING_VERSION,
        instanceId: INSTANCE_ID
    });
});

// Optional API key validation (if configured)
app.use('/api', validateApiKey);

// Authentication routes (public)
app.use('/api/auth', authRoutes);

// File Tree API Routes (protected)
app.use('/api/file-tree', authenticateToken, fileTreeRoutes);

// DVA API Routes (protected): macOS TCC 预热等 DevAnyWhere 私有能力
app.use('/api/dva', authenticateToken, dvaRoutes);

// Projects API Routes (protected)
app.use('/api/projects', authenticateToken, projectModuleRoutes);

// Chat attachment upload/serving (config-dir assets store, protected)
app.use('/api/assets', authenticateToken, assetsRoutes);

// Git API Routes (protected)
app.use('/api/git', authenticateToken, gitRoutes);

// Git worktree management (protected)
app.use('/api/worktrees', authenticateToken, worktreesRoutes);

// GitHub Issues spike (protected) — read-only kanban feasibility probe
app.use('/api/github-issues', authenticateToken, githubIssuesRoutes);

// Commands API Routes (protected)
app.use('/api/commands', authenticateToken, commandsRoutes);

// Settings API Routes (protected)
app.use('/api/settings', authenticateToken, settingsRoutes);

// p2p-net engine loopback proxy (protected): the settings panel's daemon access
app.use('/api/p2p', authenticateToken, p2pNetRoutes);

app.use('/api/system', authenticateToken, systemRoutes);

// Shell discovery for the Terminal tab's picker (protected)
app.use('/api/shells', authenticateToken, createShellDiscoveryRouter());

// User API Routes (protected)
app.use('/api/user', authenticateToken, userRoutes);

// Plugins API Routes (protected)
app.use('/api/plugins', authenticateToken, pluginsRoutes);

// Unified provider MCP routes (protected)
app.use('/api/providers', authenticateToken, providerRoutes);
app.use('/api/scheduled-messages', authenticateToken, scheduledMessagesRoutes);

// Serve public files (like api-docs.html)
app.use(express.static(path.join(APP_ROOT, 'public')));

// Static files served after API routes
// Add cache control: HTML files should not be cached, but assets can be cached
app.use(express.static(path.join(APP_ROOT, 'dist'), {
    setHeaders: (res, filePath) => {
        if (filePath.endsWith('.html')) {
            // Prevent HTML caching to avoid service worker issues after builds
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            res.setHeader('Pragma', 'no-cache');
            res.setHeader('Expires', '0');
        } else if (filePath.match(/\.(js|css|woff2?|ttf|eot|svg|png|jpg|jpeg|gif|ico)$/)) {
            // Cache static assets for 1 year (they have hashed names)
            res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        }
    }
}));

// API Routes (protected)
// /api/config endpoint removed - no longer needed
// Frontend now uses window.location for WebSocket URLs

// Chat uploads live under /api/assets (server/modules/assets), which stores
// images and general files in the config-dir assets folder (getConfigDir).

// Serve React app for all other routes (excluding static files)
app.get('*', (req, res) => {
    // Skip requests for static assets (files with extensions)
    if (path.extname(req.path)) {
        return res.status(404).send('Not found');
    }

    // Only serve index.html for HTML routes, not for static assets
    // Static assets should already be handled by express.static middleware above
    const indexPath = path.join(APP_ROOT, 'dist', 'index.html');

    // Check if dist/index.html exists (production build available)
    if (fs.existsSync(indexPath)) {
        // Set no-cache headers for HTML to prevent service worker issues
        res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        res.setHeader('Pragma', 'no-cache');
        res.setHeader('Expires', '0');
        res.sendFile(indexPath);
    } else {
        // In development, redirect to Vite dev server only if dist doesn't exist
        const redirectHost = getConnectableHost(req.hostname);
        res.redirect(`${req.protocol}://${redirectHost}:${VITE_PORT}`);
    }
});

// global error middleware must be last
app.use((err: unknown, req: Request, res: Response, next: NextFunction) => {
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
      },
    });
  }

  console.error(err);

  return res.status(500).json({
    success: false,
    error: {
      code: 'INTERNAL_ERROR',
      message: 'Internal server error',
    },
  });
});

const SERVER_PORT = Number.parseInt(process.env.SERVER_PORT || '3001', 10);
// Owner ruling 2026-11-05: an unset HOST binds loopback only. LAN exposure is an
// explicit opt-in — HOST=0.0.0.0 standalone, or the desktop shell's "allow LAN
// access" setting, which injects 0.0.0.0 itself
// (electron/localServer.js getServerBindHost()). See docs/env-contract.md.
const HOST = process.env.HOST || '127.0.0.1';
const DISPLAY_HOST = getConnectableHost(HOST);
const VITE_PORT = process.env.VITE_PORT || 5173;
const LOCAL_SERVER_MARKER_PATH = path.join(getConfigDir(), 'local-server.json');

function getErrorCode(error: unknown): string | undefined {
    if (typeof error !== 'object' || error === null || !('code' in error)) {
        return undefined;
    }
    return String(error.code);
}

function getErrorMessage(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}

async function writeLocalServerMarker() {
    const marker = {
        pid: process.pid,
        host: HOST,
        port: Number.parseInt(String(SERVER_PORT), 10),
        url: `http://${DISPLAY_HOST}:${SERVER_PORT}`,
        installMode,
        appRoot: APP_ROOT,
        // The version this process is, so a shell can prove a marker is its own
        // before adopting the server behind it (docs/version-lifecycle.md).
        version: RUNNING_VERSION,
        updatedAt: new Date().toISOString(),
    };

    await fsPromises.mkdir(path.dirname(LOCAL_SERVER_MARKER_PATH), { recursive: true });
    await fsPromises.writeFile(LOCAL_SERVER_MARKER_PATH, JSON.stringify(marker, null, 2), 'utf8');
}

async function removeLocalServerMarker() {
    try {
        const raw = await fsPromises.readFile(LOCAL_SERVER_MARKER_PATH, 'utf8');
        const marker = JSON.parse(raw);
        if (marker.pid && marker.pid !== process.pid) return;
    } catch (error) {
        if (getErrorCode(error) === 'ENOENT') return;
    }

    try {
        await fsPromises.unlink(LOCAL_SERVER_MARKER_PATH);
    } catch (error) {
        if (getErrorCode(error) !== 'ENOENT') {
            console.warn('[WARN] Could not remove local server marker:', getErrorMessage(error));
        }
    }
}

// Initialize database and start server
async function startServer() {
    try {
        // Machine-level single-instance claim, BEFORE any state is touched: a
        // boot that will not serve must not write a state badge, an auth.db, or
        // a marker anywhere (docs/instance-registry.md). A deferring boot exits
        // with EXIT_ADOPT_EXISTING so its supervisor adopts the winner instead
        // of respawning a twin.
        const claim = await claimInstance({
            host: HOST,
            port: SERVER_PORT,
            installMode,
            supervisor: resolveSupervisor(),
            configDir: getConfigDir(),
            version: RUNNING_VERSION,
            instanceId: INSTANCE_ID,
        });
        if (claim.outcome === 'defer') {
            if (claim.winner) {
                console.log(`${terminalTextStyles.info('[ADOPT]')} ${describeWinner(claim.winner)} — a live DevAnyWhere server already owns this machine; exiting so the supervisor can adopt it (code ${EXIT_ADOPT_EXISTING}).`);
            } else {
                console.log(`${terminalTextStyles.info('[ADOPT]')} the instance registry is locked by a claim in progress; exiting so the supervisor retries against the settled state (code ${EXIT_ADOPT_EXISTING}).`);
            }
            process.exit(EXIT_ADOPT_EXISTING);
        }
        const claimedEntry = claim.entry;

        // Stamp or enforce the state root's schema version before anything opens
        // the state the badge guards — see docs/version-lifecycle.md. A root from
        // an older generation is reset (this stack never migrates), and a root
        // written by a newer schema stops the process instead of being touched.
        const stateRoot = getConfigDir();
        // `writtenBy` is diagnosis only — nothing in the decision path reads it
        // back — so an unreadable package file records the unknown honestly rather
        // than borrowing a plausible version number.
        const stateDecision = ensureStateRoot({ root: stateRoot, writtenBy: RUNNING_VERSION ?? 'unknown' });
        if (stateDecision.status === 'refused-newer') {
            console.error(`${terminalTextStyles.error('[ERROR]')} The local state at ${stateDecision.root} was written by schema v${stateDecision.schemaVersion}, and this build only understands v${stateDecision.supportedSchemaVersion}.`);
            console.error(`        Update DevAnyWhere, or reset the local state to start over.`);
            process.exit(1);
        }
        if (stateDecision.status === 'refused-unknown') {
            console.error(`${terminalTextStyles.error('[ERROR]')} Refusing to use ${stateDecision.root}: it is not empty and carries none of the markers of a DevAnyWhere state directory (${stateDecision.entries.slice(0, 5).join(', ')}).`);
            console.error(`        Point DEVANYWHERE_HOME at a DevAnyWhere directory, or at an empty one.`);
            process.exit(1);
        }
        if (stateDecision.status === 'initialised') {
            console.log(`${terminalTextStyles.info('[INFO]')} Local state initialised at ${stateRoot} (schema v${stateDecision.schemaVersion}).`);
        }
        if (stateDecision.status === 'reset') {
            console.log(`${terminalTextStyles.info('[INFO]')} Cleared local state at ${stateRoot}: it predates schema v${stateDecision.schemaVersion}, and this stack starts fresh rather than migrating.`);
        }

        // Initialize authentication database
        await initializeDatabase();

        // Configure Web Push (VAPID keys)
        configureWebPush();

        // Check if running in production mode (dist folder exists)
        const distIndexPath = path.join(APP_ROOT, 'dist', 'index.html');
        const isProduction = fs.existsSync(distIndexPath);

        // Log Claude implementation mode
        console.log(`${terminalTextStyles.info('[INFO]')} Using Claude Agents SDK for Claude integration`);
        console.log('');

        if (isProduction) {
            console.log(`${terminalTextStyles.info('[INFO]')} To run in production mode, go to http://${DISPLAY_HOST}:${SERVER_PORT}`);
        }

        console.log(`${terminalTextStyles.info('[INFO]')} To run in development mode with hot-module replacement, go to http://${DISPLAY_HOST}:${VITE_PORT}`);
   
        server.on('error', async (error) => {
            // Most commonly EADDRINUSE: our own port is taken (a crashed-twin's
            // socket in TIME_WAIT is excluded by listen's default, so a live
            // holder means something real). Give the claim back so the next
            // boot is not deferred by a corpse, then fail loudly.
            try {
                await releaseInstance(INSTANCE_ID);
            } catch {
                // the exit code below is the decision.
            }
            console.error(`${terminalTextStyles.error('[ERROR]')} Server could not listen on ${HOST}:${SERVER_PORT}:`, error);
            process.exit(1);
        });

            // Every termination signal names itself on stderr (the manager pipes it
        // into host.log), and the graceful path is hard-bounded: a cleanup step
        // that never settles must not turn a polite SIGTERM into the
        // supervisor's SIGKILL with no trace left behind.
        const SHUTDOWN_GRACE_MS = 5_000;
        const shutdownAfterSignal = (signal: string) => {
            // The fingerprint must be a SYNCHRONOUS write: stderr is a pipe
            // under process managers and CI, where async console.error writes
            // are truncated when the graceful path exits quickly — the line
            // this exists to leave behind would be exactly the one lost.
            fs.writeSync(2, `[Shutdown] received ${signal}; shutting down
`);
            void shutdownRuntimeServices();
            setTimeout(() => {
                fs.writeSync(2, `[Shutdown] graceful shutdown did not finish within ${SHUTDOWN_GRACE_MS} ms; exiting now
`);
                process.exit(0);
            }, SHUTDOWN_GRACE_MS).unref();
        };
        process.on('SIGTERM', () => shutdownAfterSignal('SIGTERM'));
        process.on('SIGINT', () => shutdownAfterSignal('SIGINT'));
        process.on('SIGHUP', () => shutdownAfterSignal('SIGHUP'));
    server.listen(SERVER_PORT, HOST, async () => {
            const appInstallPath = APP_ROOT;
            await writeLocalServerMarker().catch((error) => {
                console.warn('[WARN] Could not write local server marker:', error.message);
            });

            console.log('');
            console.log(terminalTextStyles.dim('═'.repeat(63)));
            console.log(`  ${terminalTextStyles.bright(`${brand.productName} Server - Ready`)}`);
            console.log(terminalTextStyles.dim('═'.repeat(63)));
            console.log('');
            console.log(`${terminalTextStyles.info('[INFO]')} Server URL:  ${terminalTextStyles.bright('http://' + DISPLAY_HOST + ':' + SERVER_PORT)}`);
            if (!appConfigDb.getAuthRequired()) {
                console.log(`${terminalTextStyles.info('[INFO]')} Login is disabled (trust model) — anyone who can reach this port can use the workspace.`);
            }
            if (!isLoopbackHost(HOST)) {
                console.warn(`${terminalTextStyles.warn('[WARN]')} Bound to ${HOST} (non-loopback) — the workspace is reachable from your network. Loopback (127.0.0.1) is the default; leave HOST unset unless LAN access is intended.`);
            }
            console.log(`${terminalTextStyles.info('[INFO]')} Installed at: ${terminalTextStyles.dim(appInstallPath)}`);
            console.log(`${terminalTextStyles.tip('[TIP]')}  Run "${brand.cliBin} status" for full configuration details`);
            console.log('');

            // Start watching the projects folder for changes
            await initializeSessionsWatcher();
            // Sends anything that came due while the server was not running,
            // then keeps polling.
            initializeScheduledMessageDispatcher(providerRuntimeService);

            // Install pre-bundled plugin payloads before starting plugin server
            // processes, so a first-boot install serves on the same boot that
            // ships it. Seeding never throws; failures are logged per plugin.
            seedBundledPlugins(path.join(APP_ROOT, 'bundled-plugins'));

            // Start server-side plugin processes for enabled plugins
            startEnabledPluginServers().catch(err => {
                console.error('[Plugins] Error during startup:', err.message);
            });
        });

        await closeSessionsWatcher();
        closeScheduledMessageDispatcher();
        // Clean up plugin processes on shutdown
        const shutdownRuntimeServices = async () => {
            // Step markers: a cleanup step whose promise never settles would
            // otherwise leave the process hanging silently after a termination
            // signal — the supervisor then escalates to SIGKILL and the death
            // is untraceable. The bounded force-exit below guarantees the
            // process leaves anyway; these lines name the step that stuck.
            console.error('[Shutdown] step: releasing the machine claim');
            try {
                await releaseInstance(claimedEntry.instanceId);
            } catch (err) {
                console.error('[Instance Registry] Error releasing the machine claim during shutdown:', getErrorMessage(err));
            }
            console.error('[Shutdown] step: stopping plugins');
            try {
                await stopAllPlugins();
            } catch (err) {
                console.error('[Plugins] Error stopping plugins during shutdown:', getErrorMessage(err));
            }
            console.error('[Shutdown] step: shutting down provider runtimes');
            try {
                await providerRuntimeService.shutdown();
            } catch (err) {
                console.error('[Providers] Error shutting down provider runtimes during shutdown:', getErrorMessage(err));
            }
            console.error('[Shutdown] step: removing the local-server marker');
            try {
                await removeLocalServerMarker();
            } catch (err) {
                console.error('[Local Server] Error removing server marker during shutdown:', getErrorMessage(err));
            }
            process.exit(0);
        };
// Signal handlers are registered BEFORE the port opens: health/liveness
        // probes signal the moment the port responds, and a handler registered
        // after listen leaves a window where SIGTERM hits the default action —
        // a silent death with no fingerprint (measured: two CI runs lost the
        // signal in exactly this window).

    } catch (error) {
        // A failed boot must not hold the machine claim, or the next boot would
        // defer to a corpse. Best-effort: ignore errors here (the exit is the
        // decision, not the cleanup).
        try {
            await releaseInstance(INSTANCE_ID);
        } catch {
            // nothing more to say — the original error below is the fact.
        }
        console.error('[ERROR] Failed to start server:', error);
        process.exit(1);
    }
}

startServer();
