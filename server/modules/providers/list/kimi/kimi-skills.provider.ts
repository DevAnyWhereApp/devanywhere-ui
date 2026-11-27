import type { IProviderSkills } from '@/shared/interfaces.js';
import type {
  LLMProvider,
  ProviderSkill,
  ProviderSkillCreateInput,
  ProviderSkillListOptions,
  ProviderSkillRemoveInput,
} from '@/shared/types.js';
import { AppError } from '@/shared/utils.js';

const kimiSkillsPendingError = (): AppError => new AppError(
  'The Kimi provider skills facet is not implemented yet.',
  { code: 'KIMI_FACET_PENDING', statusCode: 501 },
);

/**
 * Kimi skills facet — v1 placeholder that reports an empty catalog.
 *
 * Kimi keeps user skills under `$KIMI_CODE_HOME/skills/` (measured home
 * layout), and its CLI accepts skill directories via `--skills-dir` /
 * `extra_skill_dirs`; a session only gains those skills when the runtime
 * launches it with the flags, which the v1 chat runtime does not do. Listing
 * skills the agent would never actually receive would be a lie, so v1
 * returns an empty list; the frontend hides the category (Task 7). The
 * per-provider skills enumeration that would make the runtime pass skill
 * flags is a later task.
 *
 * Consumers: `providerRegistry` (the skills facet of `KimiProvider`), reached
 * through the skills services that iterate every provider.
 */
export class KimiProviderSkills implements IProviderSkills {
  async listSkills(_options?: ProviderSkillListOptions): Promise<ProviderSkill[]> {
    return [];
  }

  async addSkills(_input: ProviderSkillCreateInput): Promise<ProviderSkill[]> {
    throw kimiSkillsPendingError();
  }

  async removeSkill(_input: ProviderSkillRemoveInput): Promise<{
    removed: boolean;
    provider: LLMProvider;
    directoryName: string;
  }> {
    throw kimiSkillsPendingError();
  }
}
