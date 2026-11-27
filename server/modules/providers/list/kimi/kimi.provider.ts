import { KimiForkProvider } from '@/modules/providers/list/kimi/kimi-fork.provider.js';
import { KimiProviderAuth } from '@/modules/providers/list/kimi/kimi-auth.provider.js';
import { KimiProviderMcp } from '@/modules/providers/list/kimi/kimi-mcp.provider.js';
import { KimiProviderModels } from '@/modules/providers/list/kimi/kimi-models.provider.js';
import { KimiProviderSkills } from '@/modules/providers/list/kimi/kimi-skills.provider.js';
import { KimiSessionSynchronizer } from '@/modules/providers/list/kimi/kimi-session-synchronizer.provider.js';
import { KimiSessionsProvider } from '@/modules/providers/list/kimi/kimi-sessions.provider.js';
import { createKimiRuntime } from '@/modules/providers/list/kimi/kimi-runtime.provider.js';
import { AbstractProvider } from '@/modules/providers/shared/base/abstract.provider.js';
import { resolveKimiRuntime } from '@/shared/kimi-cli-path.js';
import type {
  IProviderAuth,
  IProviderFork,
  IProviderModels,
  IProviderRuntime,
  IProviderSessionSynchronizer,
  IProviderSkills,
  IProviderSessions,
} from '@/shared/interfaces.js';
import type { LLMProvider } from '@/shared/types.js';

/**
 * The Kimi Code (MoonshotAI) provider, fifth in the registry.
 *
 * The runtime facet drives `kimi acp` over the Task 2 stdio client
 * (`kimi-runtime.provider.ts`), with the Task 4 source registry supplying the
 * real `KIMI_MODEL_*` env injection; the models facet combines the
 * model_sources registry with the user's native kimi config.toml catalog
 * (`kimi-models.provider.ts`); the sessions facet reads the wire transcripts
 * under `$KIMI_CODE_HOME/sessions/` and the synchronizer merges the
 * `session_index.jsonl` workspace sessions into the DB. The mcp facet is
 * read-only (kimi acp loads mcp.json natively — spike evidence in
 * `kimi-mcp.provider.ts`); the fork facet branches past sessions through the
 * kimi CLI's own `fork` command (`kimi-fork.provider.ts`); the skills facet
 * stays an empty placeholder until the runtime passes skill directories.
 */
export class KimiProvider extends AbstractProvider {
  readonly runtime: IProviderRuntime = createKimiRuntime({ resolveKimiRuntime });
  readonly models: IProviderModels = new KimiProviderModels();
  readonly mcp = new KimiProviderMcp();
  readonly auth: IProviderAuth = new KimiProviderAuth();
  readonly skills: IProviderSkills = new KimiProviderSkills();
  readonly fork: IProviderFork = new KimiForkProvider({ resolveKimiRuntime });

  /**
   * Session facet. Reads the wire transcript under each
   * `sessions/wd_<workspace>/session_<id>/` directory
   * (`kimi-sessions.provider.ts`); user and assistant turns surface as text,
   * `think` parts as thinking rows.
   */
  readonly sessions: IProviderSessions = new KimiSessionsProvider();

  /**
   * Session synchronizer facet. Merges every
   * `sessions/wd_<workspace>/session_<id>/` workspace session listed in
   * `$KIMI_CODE_HOME/session_index.jsonl` into the DB
   * (`kimi-session-synchronizer.provider.ts`).
   */
  readonly sessionSynchronizer: IProviderSessionSynchronizer = new KimiSessionSynchronizer();

  constructor() {
    super('kimi');
  }
}
