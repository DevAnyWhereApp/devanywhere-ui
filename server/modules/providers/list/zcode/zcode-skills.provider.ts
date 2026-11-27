import os from 'node:os';
import path from 'node:path';

import { SkillsProvider } from '@/modules/providers/shared/skills/skills.provider.js';
import type { ProviderSkillSource } from '@/shared/types.js';

/**
 * Skills facet for the ZCode provider: scans `~/.zcode/skills` (user scope) and
 * `<workspacePath>/.zcode/skills` (project scope) for SKILL.md files, invoked
 * as `/skill-name` commands. Consumed by `zcode.provider.ts` (Task 6 assembly).
 */
export class ZcodeProviderSkills extends SkillsProvider {
  constructor() {
    super('zcode');
  }

  protected async getSkillSources(workspacePath: string): Promise<ProviderSkillSource[]> {
    return [
      {
        scope: 'user',
        rootDir: path.join(os.homedir(), '.zcode', 'skills'),
        commandPrefix: '/',
      },
      {
        scope: 'project',
        rootDir: path.join(workspacePath, '.zcode', 'skills'),
        commandPrefix: '/',
      },
    ];
  }

  protected async getGlobalSkillSource(): Promise<ProviderSkillSource> {
    return {
      scope: 'user',
      rootDir: path.join(os.homedir(), '.zcode', 'skills'),
      commandPrefix: '/',
    };
  }
}
