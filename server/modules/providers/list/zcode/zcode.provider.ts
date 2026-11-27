import { ZcodeProviderAuth } from '@/modules/providers/list/zcode/zcode-auth.provider.js';
import { ZcodeProviderMcp } from '@/modules/providers/list/zcode/zcode-mcp.provider.js';
import { ZcodeProviderModels } from '@/modules/providers/list/zcode/zcode-models.provider.js';
import { zcodeRuntime } from '@/modules/providers/list/zcode/zcode-runtime.provider.js';
import { ZcodeSessionSynchronizer } from '@/modules/providers/list/zcode/zcode-session-synchronizer.provider.js';
import { ZcodeProviderSessions } from '@/modules/providers/list/zcode/zcode-sessions.provider.js';
import { ZcodeProviderSkills } from '@/modules/providers/list/zcode/zcode-skills.provider.js';
import { AbstractProvider } from '@/modules/providers/shared/base/abstract.provider.js';
import type {
  IProviderAuth,
  IProviderModels,
  IProviderRuntime,
  IProviderSessionSynchronizer,
  IProviderSkills,
  IProviderSessions,
} from '@/shared/interfaces.js';

/**
 * ZCode provider assembly: wires the seven facets the registry, the generic
 * REST routes and the chat websocket reach for. No fork facet — ZCode has no
 * SDK-level transcript branching in v1 (message editing is likewise absent,
 * see the capability matrix).
 */
export class ZcodeProvider extends AbstractProvider {
  readonly runtime: IProviderRuntime = zcodeRuntime;
  readonly models: IProviderModels = new ZcodeProviderModels();
  readonly mcp = new ZcodeProviderMcp();
  readonly auth: IProviderAuth = new ZcodeProviderAuth();
  readonly skills: IProviderSkills = new ZcodeProviderSkills();
  readonly sessions: IProviderSessions = new ZcodeProviderSessions();
  readonly sessionSynchronizer: IProviderSessionSynchronizer = new ZcodeSessionSynchronizer();

  constructor() {
    super('zcode');
  }
}
