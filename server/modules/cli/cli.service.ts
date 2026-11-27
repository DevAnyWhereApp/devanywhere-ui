import path from 'node:path';

import type {
  CliApplication,
  CliEnvironment,
  CliFileSystem,
  CliOutput,
  CliPackageMetadata,
  ComponentUpdateCapability,
  ComponentUpdateOwner,
} from '@/shared/types.js';
import { terminalTextStyles } from '@/shared/utils.js';

import brand from '../../../shared/brand.js';
// The version comparison is shared with the installer so "newer than" means one
// thing in the update report and in the activation rule; two implementations
// would eventually disagree about a version pair and one of them would be wrong.
import { isNewerVersion } from '../../../shared/componentInstaller.js';

type CliServiceDependencies = {
  applicationRoot: string;
  defaultDatabasePath: string;
  homeDirectory: string;
  packageMetadata: CliPackageMetadata;
  environment: CliEnvironment;
  fileSystem: CliFileSystem;
  output: CliOutput;
  componentUpdate: ComponentUpdateCapability;
  startServer(): Promise<void>;
};

type ParsedCliArguments = {
  command: string;
  options: {
    serverPort?: string;
    databasePath?: string;
    checkRequested: boolean;
    jsonOutputRequested: boolean;
    updateCheckDisabled: boolean;
  };
};

function parseCliArguments(argumentsList: string[]): ParsedCliArguments {
  const parsedArguments: ParsedCliArguments = {
    command: 'start',
    options: {
      checkRequested: false,
      jsonOutputRequested: false,
      updateCheckDisabled: false,
    },
  };

  for (let argumentIndex = 0; argumentIndex < argumentsList.length; argumentIndex += 1) {
    const argument = argumentsList[argumentIndex];
    if (argument === '--port' || argument === '-p') {
      parsedArguments.options.serverPort = argumentsList[++argumentIndex];
    } else if (argument.startsWith('--port=')) {
      parsedArguments.options.serverPort = argument.slice('--port='.length);
    } else if (argument === '--database-path') {
      parsedArguments.options.databasePath = argumentsList[++argumentIndex];
    } else if (argument.startsWith('--database-path=')) {
      parsedArguments.options.databasePath = argument.slice('--database-path='.length);
    } else if (argument === '--check') {
      parsedArguments.options.checkRequested = true;
    } else if (argument === '--json') {
      parsedArguments.options.jsonOutputRequested = true;
    } else if (argument === '--no-update-check') {
      parsedArguments.options.updateCheckDisabled = true;
    } else if (argument === '--help' || argument === '-h') {
      parsedArguments.command = 'help';
    } else if (argument === '--version' || argument === '-v') {
      parsedArguments.command = 'version';
    } else if (!argument.startsWith('-')) {
      parsedArguments.command = argument;
    }
  }

  return parsedArguments;
}

/**
 * Machine-readable update fact produced by `update --check --json` (issue #14).
 * Module-private: only this service renders it, and tests assert on the parsed
 * JSON output rather than importing the type.
 *
 * `available: null` is load-bearing: an unreachable manifest means availability
 * is *unknown*, and collapsing that into `false` would print a false "up to
 * date" — the exact failure mode this fact exists to prevent.
 */
type UpdateCheckFact = {
  current: string;
  available: boolean | null;
  latest: string | null;
  context: 'standalone' | 'host';
  actionRequired: 'self' | 'host';
  reason: string;
};

/**
 * Builds the update fact from already-observed inputs. Pure so the context
 * rules (host context owns the update regardless of manifest reachability;
 * unreachable manifest is honest "unknown") are testable without any I/O.
 */
function buildUpdateCheckFact(
  currentVersion: string,
  latestVersion: string | null,
  isHostContext: boolean,
): UpdateCheckFact {
  const context: UpdateCheckFact['context'] = isHostContext ? 'host' : 'standalone';
  // The host performs updates in its context even when this component happens
  // to reach the manifest — the declaration must not depend on network luck.
  const actionRequired: UpdateCheckFact['actionRequired'] = isHostContext ? 'host' : 'self';
  if (latestVersion === null) {
    return {
      current: currentVersion,
      available: null,
      latest: null,
      context,
      actionRequired,
      reason: isHostContext
        ? 'component manifest unreachable, availability unknown; the host owns updates in this context'
        : 'component manifest unreachable, availability unknown',
    };
  }
  const available = isNewerVersion(latestVersion, currentVersion);
  return {
    current: currentVersion,
    available,
    latest: latestVersion,
    context,
    actionRequired,
    reason: available
      ? `component manifest lists newer version ${latestVersion} (installed: ${currentVersion})`
      : `installed version ${currentVersion} matches the component manifest`,
  };
}

function showStatus(dependencies: CliServiceDependencies): void {
  const { environment, fileSystem, output } = dependencies;
  const databasePath = environment.DATABASE_PATH || dependencies.defaultDatabasePath;
  const databaseExists = fileSystem.pathExists(databasePath);
  const claudeProjectsPath = path.join(dependencies.homeDirectory, '.claude', 'projects');
  const environmentFilePath = path.join(dependencies.applicationRoot, '.env');

  output.log(`\n${terminalTextStyles.bright(`${brand.productName} - Status`)}\n`);
  output.log(terminalTextStyles.dim('═'.repeat(60)));
  output.log(`\n${terminalTextStyles.info('[INFO]')} Version: ${terminalTextStyles.bright(dependencies.packageMetadata.version)}`);
  output.log(`\n${terminalTextStyles.info('[INFO]')} Installation Directory:`);
  output.log(`       ${terminalTextStyles.dim(dependencies.applicationRoot)}`);
  output.log(`\n${terminalTextStyles.info('[INFO]')} Database Location:`);
  output.log(`       ${terminalTextStyles.dim(databasePath)}`);
  output.log(`       Status: ${databaseExists
    ? terminalTextStyles.ok('[OK] Exists')
    : terminalTextStyles.warn('[WARN] Not created yet (will be created on first run)')}`);

  if (databaseExists) {
    const databaseStats = fileSystem.getFileStats(databasePath);
    output.log(`       Size: ${terminalTextStyles.dim(`${(databaseStats.size / 1024).toFixed(2)} KB`)}`);
    output.log(`       Modified: ${terminalTextStyles.dim(databaseStats.modifiedAt.toLocaleString())}`);
  }

  output.log(`\n${terminalTextStyles.info('[INFO]')} Configuration:`);
  output.log(`       SERVER_PORT: ${terminalTextStyles.bright(environment.SERVER_PORT || environment.PORT || '3001')} ${terminalTextStyles.dim(environment.SERVER_PORT || environment.PORT ? '' : '(default)')}`);
  output.log(`       DATABASE_PATH: ${terminalTextStyles.dim(environment.DATABASE_PATH || '(using default location)')}`);
  output.log(`       CLAUDE_CLI_PATH: ${terminalTextStyles.dim(environment.CLAUDE_CLI_PATH || 'claude (default)')}`);
  output.log(`       CONTEXT_WINDOW: ${terminalTextStyles.dim(environment.CONTEXT_WINDOW || '160000 (default)')}`);
  output.log(`\n${terminalTextStyles.info('[INFO]')} Claude Projects Folder:`);
  output.log(`       ${terminalTextStyles.dim(claudeProjectsPath)}`);
  output.log(`       Status: ${fileSystem.pathExists(claudeProjectsPath)
    ? terminalTextStyles.ok('[OK] Exists')
    : terminalTextStyles.warn('[WARN] Not found')}`);
  output.log(`\n${terminalTextStyles.info('[INFO]')} Configuration File:`);
  output.log(`       ${terminalTextStyles.dim(environmentFilePath)}`);
  output.log(`       Status: ${fileSystem.pathExists(environmentFilePath)
    ? terminalTextStyles.ok('[OK] Exists')
    : terminalTextStyles.warn('[WARN] Not found (using defaults)')}`);
  output.log(`\n${terminalTextStyles.dim('═'.repeat(60))}`);
  output.log(`\n${terminalTextStyles.tip('[TIP]')} Hints:`);
  output.log(`      ${terminalTextStyles.dim('>')} Use ${terminalTextStyles.bright(`${brand.cliBin} --port 8080`)} to run on a custom port`);
  output.log(`      ${terminalTextStyles.dim('>')} Use ${terminalTextStyles.bright(`${brand.cliBin} --database-path /path/to/db`)} for custom database`);
  output.log(`      ${terminalTextStyles.dim('>')} Run ${terminalTextStyles.bright(`${brand.cliBin} help`)} for all options`);
  output.log(`      ${terminalTextStyles.dim('>')} Access the UI at http://localhost:${environment.SERVER_PORT || environment.PORT || '3001'}\n`);
}

function showHelp(dependencies: CliServiceDependencies): void {
  const issuesUrl = `https://github.com/DevAnyWhereApp/devanywhere-ui/issues`;
  dependencies.output.log(`
╔═══════════════════════════════════════════════════════════════╗
║             DevAnyWhere - Command Line Tool             ║
╚═══════════════════════════════════════════════════════════════╝

Usage:
  ${brand.cliBin} [command] [options]

Commands:
  start            Start the DevAnyWhere server (default)
  status           Show configuration and data locations
  update           Update to the latest version
  help             Show this help information
  version          Show version information

Options:
  -p, --port <port>           Set server port (default: 3001)
  --database-path <path>      Set custom database location
  -h, --help                  Show this help information
  -v, --version               Show version information

Examples:
  $ ${brand.cliBin}                        # Start with defaults
  $ ${brand.cliBin} --port 8080            # Start on port 8080
  $ ${brand.cliBin} status                 # Show configuration

Environment Variables:
  SERVER_PORT         Set server port (default: 3001)
  PORT                Set server port (default: 3001) (LEGACY)
  DATABASE_PATH       Set custom database location
  CLAUDE_CLI_PATH     Set custom Claude CLI path
  CONTEXT_WINDOW      Fallback context window size (default: 160000)

Documentation:
  ${dependencies.packageMetadata.homepage || `https://${brand.domain}`}

Report Issues:
  ${dependencies.packageMetadata.bugsUrl || issuesUrl}
`);
}

/**
 * Creates the top-level CLI command service used by the CLI composition root
 * and unit tests. Every filesystem, subprocess, environment, output, and
 * cross-module startup dependency is explicit and required.
 */
export function createCliService(dependencies: CliServiceDependencies): CliApplication {
  /**
   * Reports the fact that updates are not this build's to perform.
   *
   * Three install shapes exist and only one of them may install anything: a
   * standalone install replaces itself from the download channel, the desktop
   * host owns its own component's activation, and a working copy is updated from
   * git. Telling a user to run a package-manager command from a directory that has
   * no package manager — or from a network where that registry does not resolve —
   * is the failure mode this replaces.
   */
  const reportForeignOwner = (owner: ComponentUpdateOwner): void => {
    if (owner === 'host') {
      dependencies.output.log(`${terminalTextStyles.warn('[WARN]')} This install is managed by ${brand.productName} Desktop, which performs component updates itself.`);
      return;
    }
    dependencies.output.log(`${terminalTextStyles.warn('[WARN]')} This is a development checkout (DEVANYWHERE_INSTALL_MODE=dev); updates arrive with git, not from the download channel.`);
  };

  /**
   * One update attempt, shared by the explicit `update` command and the silent
   * startup check: same resolution, same download, same verification, same
   * install. The explicit command only differs in what it reports and in ignoring
   * the rate limit.
   *
   * `unchanged` covers every ordinary non-event (nothing published, nothing due,
   * nothing readable); `failed` means an install was attempted and did not
   * complete, which is the one outcome worth a non-zero exit code.
   */
  const runUpdate = async (trigger: 'manual' | 'background'): Promise<'unchanged' | 'updated' | 'failed'> => {
    const { componentUpdate, output } = dependencies;
    const manual = trigger === 'manual';

    if (componentUpdate.owner !== 'self') {
      if (manual) reportForeignOwner(componentUpdate.owner);
      return 'unchanged';
    }

    if (manual) output.log(`${terminalTextStyles.info('[INFO]')} Checking for updates...`);

    const outcome = await componentUpdate.runUpdate({
      force: manual,
      // Progress is for the operator who asked; the startup check stays quiet so
      // it cannot turn a slow network into a noisy launch.
      onLog: manual ? (line) => output.log(`       ${terminalTextStyles.dim(line)}`) : undefined,
    });

    switch (outcome.status) {
      case 'not-due':
        return 'unchanged';
      case 'unknown':
        if (manual) {
          output.log(`${terminalTextStyles.warn('[WARN]')} Could not read the component manifest, so the latest version is unknown.`);
          output.log(`       ${terminalTextStyles.dim('Check your network connection, then try again.')}`);
        }
        return 'unchanged';
      case 'current':
        if (manual) {
          output.log(`${terminalTextStyles.ok('[OK]')} Already on the latest version (${outcome.version})`);
        }
        return 'unchanged';
      case 'updated':
        output.log(`${terminalTextStyles.ok('[OK]')} Updated ${outcome.previous} → ${terminalTextStyles.bright(outcome.version)}.`);
        output.log(`       ${terminalTextStyles.dim(`It takes effect the next time ${brand.cliBin} starts.`)}`);
        return 'updated';
      case 'failed':
        output.error(`${terminalTextStyles.error('[ERROR]')} Update failed: ${outcome.message}`);
        return 'failed';
    }
  };

  const resolveUpdateFact = async (): Promise<UpdateCheckFact> => {
    // Host detection reads the injected environment (not process.env) so tests
    // can drive both contexts without touching global state.
    const isHostContext = dependencies.environment.DVA_COMPONENT_HOST === '1';
    // A check never installs: the host asks this question on a schedule, and an
    // answer that mutates the machine would be a side effect nobody asked for.
    const availability = await dependencies.componentUpdate.check();
    const latestVersion = availability.status === 'unknown' ? null : availability.version;
    return buildUpdateCheckFact(dependencies.packageMetadata.version, latestVersion, isHostContext);
  };

  return {
    async run(argumentsList) {
      // A newer version that is already installed wins over this one: the launcher
      // hands its arguments to that copy and exits with its code, so exactly one
      // version is ever running. Silent on purpose — stdout may be a
      // machine-readable fact, and this path must not add a line to it.
      if (dependencies.componentUpdate.owner === 'self') {
        const activated = dependencies.componentUpdate.resolveActivated();
        if (activated) {
          return dependencies.componentUpdate.handOver(activated, argumentsList);
        }
      }

      const parsedArguments = parseCliArguments(argumentsList);
      if (parsedArguments.options.serverPort) {
        dependencies.environment.SERVER_PORT = parsedArguments.options.serverPort;
      } else if (!dependencies.environment.SERVER_PORT && dependencies.environment.PORT) {
        dependencies.environment.SERVER_PORT = dependencies.environment.PORT;
      }
      if (parsedArguments.options.databasePath) {
        dependencies.environment.DATABASE_PATH = parsedArguments.options.databasePath;
      }

      switch (parsedArguments.command) {
        case 'start': {
          // The silent startup check reads the component manifest and, when a newer
          // version is published, installs it for the next launch. Hosts embedding
          // this component (DVA_COMPONENT_HOST=1) and users who opt out must be
          // able to skip it; the default behavior is unchanged.
          const updateCheckDisabled =
            dependencies.environment.DVA_NO_UPDATE_CHECK === '1' || parsedArguments.options.updateCheckDisabled;
          if (!updateCheckDisabled) {
            void runUpdate('background');
          }
          await dependencies.startServer();
          return 0;
        }
        case 'status':
        case 'info':
          showStatus(dependencies);
          return 0;
        case 'help':
          showHelp(dependencies);
          return 0;
        case 'version':
          dependencies.output.log(dependencies.packageMetadata.version);
          return 0;
        case 'update': {
          if (parsedArguments.options.checkRequested && parsedArguments.options.jsonOutputRequested) {
            // Machine-readable fact for the host (issue #14): exactly one JSON
            // line on stdout — no banners, no styles, no other output.
            dependencies.output.log(JSON.stringify(await resolveUpdateFact()));
            return 0;
          }
          const report = await runUpdate('manual');
          return report === 'failed' ? 1 : 0;
        }
        default:
          dependencies.output.error(`\n❌ Unknown command: ${parsedArguments.command}`);
          dependencies.output.log(`   Run "${brand.cliBin} help" for usage information.\n`);
          return 1;
      }
    },
  };
}
